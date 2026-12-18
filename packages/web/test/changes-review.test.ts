import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createRuntimeGraph as createGraph } from '@markless/runtime';
import { createAsyncComputedPlane } from '../../runtime/src/graph-async.ts';
import { serializeGraphValue } from '../../serializer/src/value.ts';
import { followChanges } from '../src/fns/changes-connection.ts';
import {
	ANSWERS_NONE,
	ANSWERS_PARAM,
	CHANGES_LATE_PROPERTY,
	CHANGES_META_NAME,
	CHANGES_PATH,
	type ChangesHandoff,
} from '../src/fns/changes-protocol.ts';
import { runInlineChangesWake } from '../src/inline/changes-wake.ts';

// Review of signal-then-fetch, on the page's side: what the page shows after its own asks, its own saves and failures.

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

class FakeEventSource {
	static readonly CLOSED = 2;
	static opened: FakeEventSource[] = [];
	readyState = 1;
	onmessage: ((event: { data: string }) => void) | undefined;
	onerror: (() => void) | undefined;
	constructor(readonly url: string) {
		FakeEventSource.opened.push(this);
	}
	close() {
		this.readyState = FakeEventSource.CLOSED;
	}
	signal(version: string) {
		if (this.readyState !== FakeEventSource.CLOSED) this.onmessage?.({ data: JSON.stringify({ v: version }) });
	}
}

type Asked = { readonly at: number; readonly answer: (response: Response) => void };
let asks: Asked[] = [];
const installed: Array<{ __mChanges?: ChangesHandoff }> = [];
const saved = { ...globalThis } as Record<string, unknown>;

/** One page in its own browser: each has its own changes connection. */
function install(held: Record<string, string>) {
	delete (globalThis as { __mChangesLine?: unknown }).__mChangesLine;
	const root = { closest: () => root, isConnected: true } as unknown as HTMLElement & { __mChanges?: ChangesHandoff };
	const meta = { getAttribute: () => JSON.stringify({ v: 'v1', held }) };
	Object.assign(globalThis, {
		document: { currentScript: { closest: () => root }, querySelector: () => meta, hidden: false, addEventListener() {}, removeEventListener() {} },
		location: { pathname: '/me', search: '', href: 'http://app.test/me', origin: 'http://app.test' },
		EventSource: FakeEventSource,
		requestIdleCallback: (run: () => void) => setTimeout(run, 0),
		fetch: (url: string) => new Promise<Response>((answer) => asks.push({ at: performance.now(), answer, url } as Asked)),
	});
	installed.push(root);
	runInlineChangesWake(CHANGES_META_NAME, CHANGES_PATH, ANSWERS_PARAM, ANSWERS_NONE, CHANGES_LATE_PROPERTY, '/resume.js', async () => ({
		resumeContainerEvent: () => undefined,
	}));
	return root;
}

beforeEach(() => {
	asks = [];
	FakeEventSource.opened = [];
});

afterEach(() => {
	// A page from an earlier test may still have a retry or a spread ask waiting; it ends with its test.
	for (const root of installed.splice(0)) if (root.__mChanges) root.__mChanges.ended = true;
	for (const name of ['document', 'location', 'EventSource', 'requestIdleCallback', 'fetch'])
		if (name in saved) (globalThis as Record<string, unknown>)[name] = saved[name];
		else delete (globalThis as Record<string, unknown>)[name];
});

function balanceGraph() {
	const settles: Array<(value: unknown) => void> = [];
	const graph = createGraph({
		async: createAsyncComputedPlane,
		cells: [{ graphNodeId: 'state:account', value: 7 }],
		asyncComputed: [
			{
				graphNodeId: 'computed:balance',
				dependencies: [{ graphNodeId: 'state:account', path: [] }],
				key: (read: (id: string) => unknown) => read('state:account'),
				run: () => new Promise((resolve) => settles.push(resolve)),
			},
		],
	} as never);
	return { graph, settles };
}

const answers = (value: unknown) =>
	new Response(
		JSON.stringify({
			held: { 'computed:balance': `digest-${String(value)}` },
			values: [{ graphNodeId: 'computed:balance', value: (serializeGraphValue(value) as { payload: unknown }).payload }],
		}),
		{ status: 200, headers: { 'content-type': 'application/json' } },
	);

test('an answer to an ask sent before the page’s own save does not replace what the save reloaded', async () => {
	const { graph, settles } = balanceGraph();
	graph.read('computed:balance', ['status']);
	settles[0]!(10);
	await tick();
	const root = install({ 'computed:balance': 'digest-10' });
	await vi.waitFor(() => expect(FakeEventSource.opened).toHaveLength(1));
	const stop = followChanges(graph as never, () => ['computed:balance'], root.__mChanges!);
	// Another viewer's write: the page asks, and the server renders the balance at 11.
	FakeEventSource.opened[0]!.signal('v2');
	await vi.waitFor(() => expect(asks).toHaveLength(1));
	// Before that answer lands, this viewer saves; its own reload starts and the server now holds 12.
	graph.asyncPlane!()!.rerun('computed:balance', true);
	asks[0]!.answer(answers(11));
	await tick(5);
	settles.at(-1)!(12);
	await tick(50);
	stop();
	// The save signals every page but this one, so nothing corrects an older answer that won.
	expect(graph.read('computed:balance', []) as object).toMatchObject({ status: 'fulfilled', value: 12 });
});

test('a page whose ask meets a passing server error (a proxy’s 502 during a deploy) still asks at the next signal', async () => {
	install({});
	await vi.waitFor(() => expect(FakeEventSource.opened).toHaveLength(1));
	const source = FakeEventSource.opened[0]!;
	source.signal('v2');
	await vi.waitFor(() => expect(asks).toHaveLength(1));
	asks[0]!.answer(new Response('Bad gateway', { status: 502 }));
	await tick(5);
	// The opener's own reconnect is the only way it would hear another signal.
	for (const opened of FakeEventSource.opened) opened.signal('v3');
	// Within the first back-off it would otherwise wait out: the signal asks at once.
	await vi.waitFor(() => expect(asks).toHaveLength(2), { timeout: 400, interval: 10 });
});

test('a page whose ask meets a passing server error asks again by itself after a while', async () => {
	install({});
	await vi.waitFor(() => expect(FakeEventSource.opened).toHaveLength(1));
	FakeEventSource.opened[0]!.signal('v2');
	await vi.waitFor(() => expect(asks).toHaveLength(1));
	asks[0]!.answer(new Response('Service unavailable', { status: 503 }));
	// No further signal: the page retries on its own, within its first back-off of one second or so.
	await vi.waitFor(() => expect(asks).toHaveLength(2), { timeout: 2_500, interval: 50 });
	expect((asks[1] as unknown as { url: string }).url).toContain(`${ANSWERS_PARAM}=v2.`);
});

test('a refusal still ends following: the page’s values are no longer this viewer’s', async () => {
	const root = install({});
	await vi.waitFor(() => expect(FakeEventSource.opened).toHaveLength(1));
	FakeEventSource.opened[0]!.signal('v2');
	await vi.waitFor(() => expect(asks).toHaveLength(1));
	asks[0]!.answer(new Response(null, { status: 403 }));
	await tick(5);
	expect(root.__mChanges!.ended).toBe(true);
	FakeEventSource.opened[0]!.signal('v3');
	await tick(20);
	expect(asks).toHaveLength(1);
});

test('a page asks for itself, so every cookie its own request carried goes with the ask', async () => {
	install({});
	await vi.waitFor(() => expect(FakeEventSource.opened).toHaveLength(1));
	FakeEventSource.opened[0]!.signal('v2');
	await vi.waitFor(() => expect(asks).toHaveLength(1));
	expect((asks[0] as unknown as { url: string }).url).toMatch(new RegExp(`^/me\\?${ANSWERS_PARAM}=v2\\.`));
});

test('signals heard while an ask waits or is in flight make one more ask, at the newest version', async () => {
	install({});
	await vi.waitFor(() => expect(FakeEventSource.opened).toHaveLength(1));
	const source = FakeEventSource.opened[0]!;
	source.signal('v2');
	await vi.waitFor(() => expect(asks).toHaveLength(1));
	source.signal('v3');
	source.signal('v4');
	await tick(5);
	expect(asks).toHaveLength(1);
	asks[0]!.answer(new Response(null, { status: 204 }));
	await vi.waitFor(() => expect(asks).toHaveLength(2));
	expect((asks[1] as unknown as { url: string }).url).toContain(`${ANSWERS_PARAM}=v4.`);
});

test('pages that reconnect to a restarted server do not all ask in the same instant', async () => {
	for (let page = 0; page < 20; page++) install({});
	await vi.waitFor(() => expect(FakeEventSource.opened).toHaveLength(20));
	// The server goes away: each browser's connection errors and reconnects, and the restarted server's version is newer.
	for (const source of FakeEventSource.opened) source.onerror?.();
	for (const source of FakeEventSource.opened) source.signal('after-restart');
	await vi.waitFor(() => expect(asks).toHaveLength(20), { timeout: 3_000, interval: 50 });
	const spread = Math.max(...asks.map((ask) => ask.at)) - Math.min(...asks.map((ask) => ask.at));
	expect(spread).toBeGreaterThan(100);
});

test('the asks one signal causes are spread over the time the server names', async () => {
	for (let page = 0; page < 20; page++) install({});
	await vi.waitFor(() => expect(FakeEventSource.opened).toHaveLength(20));
	for (const source of FakeEventSource.opened) source.onmessage?.({ data: JSON.stringify({ v: 'v2', w: 400 }) });
	await vi.waitFor(() => expect(asks).toHaveLength(20), { timeout: 1_000, interval: 20 });
	const spread = Math.max(...asks.map((ask) => ask.at)) - Math.min(...asks.map((ask) => ask.at));
	expect(spread).toBeGreaterThan(50);
	expect(spread).toBeLessThan(600);
});

test.each([
	['decades behind', '1999-01-01T00:00:00Z'],
	['decades ahead', '2099-01-01T00:00:00Z'],
])('a browser whose clock is %s still asks at a newer version and only then', async (_wrong, clock) => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(clock));
	try {
		install({});
		await vi.waitFor(() => expect(FakeEventSource.opened).toHaveLength(1));
		const source = FakeEventSource.opened[0]!;
		// Versions are the server's milliseconds; the page's own is older than both of these.
		const server = Date.parse('2026-12-17T12:00:00Z');
		source.signal(server.toString(36));
		await vi.waitFor(() => expect(asks).toHaveLength(1));
		asks[0]!.answer(new Response(null, { status: 204 }));
		await tick(5);
		source.signal((server - 1_000).toString(36));
		await tick(20);
		expect(asks).toHaveLength(1);
	} finally {
		vi.useRealTimers();
	}
});
