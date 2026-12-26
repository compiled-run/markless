import { createContext, runInContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { nativeScriptOf, nativeScriptText } from '../src/passes/native-script.ts';

/** A phone engine with the socket service, and a handler's output buffer the test opens and reads, as an entry does. */
function engine(origin?: string) {
	const context = createContext({});
	runInContext(
		nativeScriptText(nativeScriptOf([], ['socket'], undefined, undefined, false, origin)),
		context,
	);
	const host = runInContext('__marklessHost', context) as {
		out: { logs: unknown[][]; sockets?: unknown[] } | null;
		screen: number;
		socketEntry: (events: unknown[]) => void;
		leaveSockets: (screen: number) => void;
	};
	const run = <T>(code: string): T => runInContext(code, context) as T;
	// An entry begins by naming the app's origin, which a URL from the root resolves against.
	run(`__marklessHost.origin = ${JSON.stringify(origin ?? null)}`);
	/** Runs `code` as a handler entry: what it returns, and the socket ops it left. */
	const entry = <T>(code: string): { value: T; ops: unknown[]; logs: unknown[][] } => {
		host.out = { logs: [] };
		try {
			const value = run<T>(code);
			return { value, ops: host.out.sockets ?? [], logs: host.out.logs };
		} finally {
			host.out = null;
		}
	};
	const report = (events: unknown[]) => {
		host.out = { logs: [] };
		host.socketEntry(events);
		const out = host.out;
		host.out = null;
		return { ops: out.sockets ?? [], logs: out.logs };
	};
	return { host, run, entry, report };
}

describe("a phone script's WebSocket", () => {
	it('connects with the URL serialized and http schemes turned into ws ones, as the web does', () => {
		const { entry } = engine('https://shop.example');
		const made = entry<string[]>(`
			globalThis.a = new WebSocket('ws://Chat.Example:80/live?x=1', 'v1');
			globalThis.b = new WebSocket('https://chat.example/live', ['v1', 'v2']);
			globalThis.c = new WebSocket('/relative');
			[a.url, b.url, c.url, String(a.readyState), String(WebSocket.OPEN), String(a.CLOSED), a.binaryType]`);
		expect(made.value).toEqual([
			'ws://chat.example/live?x=1',
			'wss://chat.example/live',
			'wss://shop.example/relative',
			'0',
			'1',
			'3',
			'blob',
		]);
		expect(made.ops).toEqual([
			{ op: 'socket', id: 1, url: 'ws://chat.example/live?x=1', protocols: ['v1'] },
			{ op: 'socket', id: 2, url: 'wss://chat.example/live', protocols: ['v1', 'v2'] },
			{ op: 'socket', id: 3, url: 'wss://shop.example/relative', protocols: [] },
		]);
	});

	it.each([
		[
			'ftp://chat.example/',
			"The URL's scheme must be either 'http', 'https', 'ws', or 'wss'. 'ftp' is not allowed.",
		],
		[
			'ws://chat.example/#top',
			"The URL contains a fragment identifier ('top'). Fragment identifiers are not allowed in WebSocket URLs.",
		],
		['/no-origin', "The URL '/no-origin' is invalid."],
	])('refuses %s with a SyntaxError', (url, message) => {
		const { entry } = engine();
		expect(
			entry<string>(
				`try { new WebSocket(${JSON.stringify(url)}); 'made' } catch (e) { e.name + ': ' + e.message }`,
			).value,
		).toBe(`SyntaxError: Failed to construct 'WebSocket': ${message}`);
	});

	it('refuses a duplicated or malformed subprotocol', () => {
		const { entry } = engine();
		expect(
			entry<string[]>(`[['a', 'a'], ['a b']].map(function (offered) {
				try { new WebSocket('ws://x/', offered); return 'made'; } catch (e) { return e.name + ': ' + e.message; }
			})`).value,
		).toEqual([
			"SyntaxError: Failed to construct 'WebSocket': The subprotocol 'a' is duplicated.",
			"SyntaxError: Failed to construct 'WebSocket': The subprotocol 'a b' is invalid.",
		]);
	});

	it("runs the handler and the listeners in the order they were added, a `once` listener once, and one's throw stops no other", () => {
		const { entry, report } = engine();
		entry(`
			globalThis.heard = [];
			globalThis.s = new WebSocket('ws://x/');
			s.addEventListener('message', function (e) { heard.push('first ' + e.data); });
			s.onmessage = function (e) { heard.push('handler ' + e.data + ' ' + (this === s) + ' ' + (e.target === s)); };
			s.addEventListener('message', function () { throw new Error('boom'); });
			s.addEventListener('message', { handleEvent: function (e) { heard.push('object ' + e.data); } }, { once: true });
			s.onopen = function (e) { heard.push('open ' + s.protocol + ' ' + s.readyState + ' ' + e.isTrusted); };`);
		const { logs } = report([
			{ id: 1, type: 'open', protocol: 'v2', extensions: '' },
			{ id: 1, type: 'message', data: 'one' },
			{ id: 1, type: 'message', data: 'two' },
		]);
		expect(entry<string[]>('heard').value).toEqual([
			'open v2 1 true',
			'first one',
			'handler one true true',
			'object one',
			'first two',
			'handler two true true',
		]);
		expect(logs).toEqual([
			['error', 'Error: boom'],
			['error', 'Error: boom'],
		]);
	});

	it('gives a message its data and the origin of the socket URL', () => {
		const { entry, report } = engine();
		entry(
			`globalThis.s = new WebSocket('wss://chat.example:8443/live'); s.onmessage = function (e) { globalThis.got = [e.data, e.origin, e instanceof MessageEvent, e instanceof Event]; };`,
		);
		report([
			{ id: 1, type: 'open', protocol: '', extensions: '' },
			{ id: 1, type: 'message', data: 'hi' },
		]);
		expect(entry('got').value).toEqual(['hi', 'wss://chat.example:8443', true, true]);
	});

	it('refuses send while connecting and refuses binary, and sends text once open', () => {
		const { entry, report } = engine();
		expect(
			entry<string>(
				`globalThis.s = new WebSocket('ws://x/'); try { s.send('early'); 'sent' } catch (e) { e.name + ': ' + e.message }`,
			).value,
		).toBe(
			"InvalidStateError: Failed to execute 'send' on 'WebSocket': Still in CONNECTING state.",
		);
		report([{ id: 1, type: 'open', protocol: '', extensions: '' }]);
		const sent = entry<string>(
			`s.send('text'); s.send(42); try { s.send(new Uint8Array(1)); 'sent' } catch (e) { e.name }`,
		);
		expect(sent.value).toBe('TypeError');
		expect(sent.ops).toEqual([
			{ op: 'socketSend', id: 1, data: 'text' },
			{ op: 'socketSend', id: 1, data: '42' },
		]);
	});

	it('closes with a code and reason the web allows, once, and reports the close the host saw', () => {
		const { entry, report } = engine();
		entry(
			`globalThis.s = new WebSocket('ws://x/'); s.onclose = function (e) { globalThis.closed = [e.code, e.reason, e.wasClean, s.readyState]; };`,
		);
		report([{ id: 1, type: 'open', protocol: '', extensions: '' }]);
		expect(
			entry<string[]>(`[[1001], [1000, new Array(125).join('x')]].map(function (args) {
				try { s.close.apply(s, args); return 'closed'; } catch (e) { return e.name; }
			})`).value,
		).toEqual(['InvalidAccessError', 'SyntaxError']);
		const closing = entry<number>(
			`s.close(4000, 'done'); s.close(); s.send('late'); s.readyState`,
		);
		expect(closing.value).toBe(2);
		expect(closing.ops).toEqual([{ op: 'socketClose', id: 1, code: 4000, reason: 'done' }]);
		report([
			{ id: 1, type: 'message', data: 'after close' },
			{ id: 1, type: 'close', code: 4000, reason: 'done', wasClean: true },
		]);
		expect(entry('[closed, s.bufferedAmount]').value).toEqual([[4000, 'done', true, 3], 4]);
	});

	it('fails a socket closed while connecting: an error, then a close with 1006, whatever the host saw', () => {
		const { entry, report } = engine();
		entry(`globalThis.seen = []; globalThis.s = new WebSocket('ws://x/');
			s.onopen = function () { seen.push('open'); };
			s.onerror = function (e) { seen.push('error ' + e.type); };
			s.onclose = function (e) { seen.push('close ' + e.code + ' ' + e.wasClean); };`);
		expect(entry('s.close(); s.readyState').ops).toEqual([{ op: 'socketClose', id: 1 }]);
		report([
			{ id: 1, type: 'open', protocol: '', extensions: '' },
			{ id: 1, type: 'close', code: 1005, reason: '', wasClean: true },
		]);
		expect(entry('seen').value).toEqual(['error error', 'close 1006 false']);
	});

	it("closes a page's open sockets going away when it leaves, and none of their events reach the script after", () => {
		const { host, entry, report } = engine();
		host.screen = 1;
		entry(
			`globalThis.seen = []; globalThis.kept = new WebSocket('ws://x/'); kept.onmessage = function (e) { seen.push(e.data); };`,
		);
		host.screen = 2;
		entry(`globalThis.other = new WebSocket('ws://y/');`);
		host.out = { logs: [] };
		host.leaveSockets(1);
		expect(host.out.sockets).toEqual([{ op: 'socketClose', id: 1, code: 1001 }]);
		host.out = null;
		report([
			{ id: 1, type: 'open', protocol: '', extensions: '' },
			{ id: 1, type: 'message', data: 'late' },
		]);
		expect(entry('[seen, kept.readyState, other.readyState]').value).toEqual([[], 3, 0]);
	});
});
