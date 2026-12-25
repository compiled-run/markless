import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
import { applyTerminalAttachStreamEvent, combineTerminalSessionState, EMPTY_TERMINAL_BUFFER_STATE, INITIAL_TERMINAL_OUTPUT_CURSOR, nextTerminalAttachSeedState } from '@t3tools/client-runtime/state/terminal';
import { TerminalWriteInput } from '@t3tools/contracts';
import * as Schema from 'effect/Schema';
import { clampHeight } from '../lib/drawer-height.ts';
import { createTerminalInputWriter } from '../lib/terminal-input.ts';
import { isChangesKey, isFindKey, shellKeys, terminalCommand } from '../lib/terminal-keys.ts';
import { neighbour, NO_TERMINALS, parseTerminals, tallestDrawer, type ThreadTerminals, withActive, withHeight, withOpen, withoutTerminal, withServerList, withTerminal } from '../lib/terminal-layout.ts';
import { writeOutput } from '../lib/terminal-output.ts';
import { quotedLines, quoteLabel, quoteRecord, withQuotes } from '../lib/terminal-quotes.ts';

type Step = (before: ThreadTerminals) => ThreadTerminals;
const after = (...steps: Step[]) => steps.reduce((now, step) => step(now), NO_TERMINALS);
const add = (id: string, as: 'new' | 'beside' | 'stacked' = 'new'): Step => (now) => withTerminal(now, id, as);
const close = (id: string): Step => (now) => withoutTerminal(now, id);
const server = (ids: string[], snapshotId?: string): Step => (now) => withServerList(now, ids, snapshotId);

// The cases of T3 Code's terminalUiStateStore.test.ts and cycleThreadTerminal.test.ts (MIT) come first.
describe('which terminals the drawer holds', () => {
	test('closing the last one resets the drawer', () => {
		assert.deepEqual(after(add('only'), close('only')).layout, NO_TERMINALS.layout);
	});
	test('closing the active half of a split leaves the other active', () => {
		const { layout } = after(add('terminal-2', 'beside'), add('terminal-3', 'beside'), close('terminal-3'));
		assert.equal(layout.activeId, 'terminal-2');
		assert.deepEqual(layout.groups, [{ id: 'group-terminal-2', ids: ['terminal-2'], direction: 'beside' }]);
	});
	test('an old list from the server does not bring back a closed terminal', () => {
		const now = after(add('term-2'), close('term-1'), server(['term-1', 'term-2']));
		assert.deepEqual(now.layout.ids, ['term-2']);
		assert.deepEqual(add('term-1')(now).layout.ids, ['term-2', 'term-1']);
	});
	test('terminals the server stops naming go; ones it has not named yet stay', () => {
		const now = after(add('term-1'), add('term-2'), add('term-3'), server(['term-1', 'term-2']));
		assert.deepEqual(now.layout.ids, ['term-1', 'term-2', 'term-3']);
		assert.deepEqual(server(['term-1'])(now).layout.ids, ['term-1', 'term-3']);
	});
	test('a stacked split survives a server restart', () => {
		const before = after(add('term-1'), add('split', 'stacked'));
		const restarted = [server(['term-1', 'split'], 'manager-1'), server([], 'manager-2')].reduce((now, step) => step(now), before);
		assert.deepEqual(restarted.layout, before.layout);
		const attached = [server(['term-1'], 'manager-2'), server(['term-1', 'split'], 'manager-2')].reduce((now, step) => step(now), restarted);
		assert.deepEqual(attached.layout, before.layout);
		assert.deepEqual(server(['term-1'], 'manager-2')(attached).layout.ids, ['term-1']);
	});
	test('a terminal opened again right after its close stays', () => {
		const { layout } = after(add('term-1'), server(['term-1'], 'manager-1'), close('term-1'), add('term-1'), server([], 'manager-1'));
		assert.deepEqual([layout.isOpen, layout.ids], [true, ['term-1']]);
	});
	test('next and previous follow the order on screen and wrap', () => {
		let now = after(add('a'), add('b'), (state) => withActive(state, 'a'), add('c', 'beside'), add('z'), server(['z', 'c', 'b', 'a']), (state) => withActive(state, 'a'));
		for (const expected of ['c', 'b', 'z', 'a']) {
			assert.equal(neighbour(now.layout, 1), expected);
			now = withActive(now, expected);
		}
		assert.equal(neighbour(now.layout, -1), 'z');
		assert.equal(neighbour(withOpen(now, false).layout, 1), '');
	});
	test('a group takes four terminals', () => {
		const full = after(add('a'), add('b', 'beside'), add('c', 'beside'), add('d', 'beside'));
		assert.equal(add('e', 'beside')(full), full);
		assert.equal(add('e')(full).layout.groups.length, 2);
	});
	test('a saved layout comes back, and what cannot be read is empty', () => {
		const now = withHeight(after(add('a'), add('b', 'stacked')), 333);
		assert.deepEqual(parseTerminals(JSON.stringify({ thread: { layout: now.layout } })).thread?.layout, now.layout);
		assert.deepEqual(parseTerminals('{nonsense'), {});
		assert.deepEqual(parseTerminals(null), {});
	});
});

describe('the height of the drawer', () => {
	test('three quarters of the window at most', () => assert.equal(tallestDrawer({ window: 1000, column: 0, header: 0, composer: 0 }), 750));
	test('the message box stays below the header', () => assert.equal(tallestDrawer({ window: 1000, column: 800, header: 52, composer: 148 }), 600));
	test('never under 180 while there is room', () => assert.equal(clampHeight(20, 600), 180));
	test('no more than there is room for', () => assert.equal(clampHeight(900, 600), 600));
});

// The cases of T3 Code's keybindings.test.ts (MIT) that concern terminals.
describe('keys', () => {
	const press = (key: string, held: Partial<Record<'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey', boolean>> = {}) => ({ type: 'keydown', key, code: '', metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...held });
	test('the drawer toggles from anywhere, the rest only inside a terminal', () => {
		assert.equal(terminalCommand(press('j', { metaKey: true }), false, true), 'toggle');
		assert.equal(terminalCommand(press('d', { metaKey: true }), false, true), null);
		assert.equal(terminalCommand(press('d', { metaKey: true }), true, true), 'beside');
		assert.equal(terminalCommand(press('D', { metaKey: true, shiftKey: true }), true, true), 'stacked');
		assert.equal(terminalCommand(press('n', { metaKey: true }), true, true), 'new');
		assert.equal(terminalCommand(press('w', { metaKey: true }), true, true), 'close');
		assert.equal(terminalCommand(press('[', { metaKey: true, shiftKey: true }), true, true), 'previous');
		assert.equal(terminalCommand(press(']', { ctrlKey: true, altKey: true }), true, false), 'next');
	});
	test('Control+D ends a shell on a Mac and splits elsewhere', () => {
		assert.equal(terminalCommand(press('d', { ctrlKey: true }), true, true), null);
		assert.equal(isChangesKey(press('d', { ctrlKey: true }), true), false);
		assert.equal(terminalCommand(press('d', { ctrlKey: true }), true, false), 'beside');
	});
	test('find is Command+F on a Mac and Control+Shift+F elsewhere', () => {
		assert.equal(isFindKey(press('f', { metaKey: true }), true), true);
		assert.equal(isFindKey(press('f', { ctrlKey: true }), false), false);
		assert.equal(isFindKey(press('F', { ctrlKey: true, shiftKey: true }), false), true);
	});
	test('Option moves by word, Command to the ends of the line; Control+Arrow stays the terminal\'s own', () => {
		assert.equal(shellKeys(press('ArrowLeft', { altKey: true }), false, true), '\u001bb');
		assert.equal(shellKeys(press('ArrowRight', { altKey: true }), false, true), '\u001bf');
		assert.equal(shellKeys(press('ArrowLeft', { metaKey: true }), false, true), '\u0001');
		assert.equal(shellKeys(press('ArrowLeft', { ctrlKey: true }), false, false), null);
		assert.equal(shellKeys(press('ArrowLeft', { altKey: true }), true, true), null);
	});
	test('clearing and deleting to the start of the line', () => {
		assert.equal(shellKeys(press('k', { metaKey: true }), false, true), '\u000c');
		assert.equal(shellKeys(press('l', { ctrlKey: true }), false, true), '\u000c');
		assert.equal(shellKeys(press('Backspace', { metaKey: true }), false, true), '\u0015');
	});
});

// T3 Code's ThreadTerminalDrawer.test.tsx (MIT).
test('output and selection stay until a new subscription has its snapshot', () => {
	const calls: string[] = [];
	const screen = {
		resetAndWrite: (data: string) => void calls.push(`reset ${data}`),
		write: (data: string) => void calls.push(`write ${data}`),
		getSelection: () => 'selected',
		getSelectionCellCount: () => 8,
		clearSelection: () => void calls.push('clear'),
	};
	const snapshot = { threadId: 'thread', terminalId: 'term-1', cwd: '/repo', worktreePath: null, status: 'running' as const, pid: 123, history: 'host output', exitCode: null, exitSignal: null, label: 'Terminal 1', updatedAt: '2026-09-05T00:00:00.000Z' };
	const attached = applyTerminalAttachStreamEvent(nextTerminalAttachSeedState(), { type: 'snapshot', snapshot });
	const cursor = writeOutput(screen, attached, INITIAL_TERMINAL_OUTPUT_CURSOR);
	assert.deepEqual(calls.splice(0), ['reset host output']);

	const pending = combineTerminalSessionState({ ...snapshot, hasRunningSubprocess: false }, EMPTY_TERMINAL_BUFFER_STATE);
	assert.equal(pending.status, 'running');
	assert.equal(writeOutput(screen, pending, cursor), cursor);
	assert.deepEqual(calls, []);

	const observed = applyTerminalAttachStreamEvent(nextTerminalAttachSeedState(), { type: 'snapshot', snapshot: { ...snapshot, history: 'host output\nobserved output' } });
	const observedCursor = writeOutput(screen, observed, cursor);
	assert.deepEqual(calls.splice(0), ['reset host output\nobserved output']);

	writeOutput(screen, applyTerminalAttachStreamEvent(observed, { type: 'cleared', threadId: 'thread', terminalId: 'term-1' }), observedCursor);
	assert.deepEqual(calls, ['write \u001b[H\u001b[2J\u001b[3J']);
});

describe('lines added to the chat', () => {
	const quote = { id: 'q1', terminalId: 'term-1', terminalLabel: 'Terminal 1', lineStart: 3, lineEnd: 5, text: 'a\nb\nc' };
	test('one line and several are named differently', () => {
		assert.equal(quoteLabel(quote), 'Terminal 1 lines 3-5');
		assert.equal(quoteLabel({ ...quote, lineEnd: 3 }), 'Terminal 1 line 3');
	});
	test('blank rows at the ends of a selection are not counted', () => assert.deepEqual(quotedLines(10, '\nfirst\n\nlast\n'), { lineStart: 12, lineEnd: 14 }));
	test('the message refers to the record it carries', () => {
		const record = quoteRecord(quote);
		assert.equal(record.text, 'a\nb\nc');
		assert.ok(withQuotes('Why?', [quote]).includes(record.contextId));
		assert.ok(withQuotes('Why?', [quote]).endsWith('\n\nWhy?'));
	});
});

type Framing = Pick<TerminalWriteInput, 'bracketedPaste' | 'plainWrite'>;
/** A `send` whose calls stay pending until the test settles them. */
function heldSend() {
	const sent: { readonly chunk: string; readonly framing: Framing | undefined; readonly settle: (ok: boolean) => void }[] = [];
	const waiters: { readonly count: number; readonly resolve: () => void }[] = [];
	return {
		sent,
		chunks: () => sent.map(({ chunk }) => chunk),
		sends: (count: number) =>
			new Promise<void>((resolve) => {
				if (sent.length >= count) resolve();
				else waiters.push({ count, resolve });
			}),
		send: (chunk: string, framing?: Framing) =>
			new Promise<boolean>((settle) => {
				sent.push({ chunk, framing, settle });
				for (const waiter of waiters) if (sent.length >= waiter.count) waiter.resolve();
			}),
	};
}

// T3 Code's terminalInputWriter.test.ts (MIT).
describe('typed and pasted text', () => {
	const isWrite = Schema.is(TerminalWriteInput);
	test('a paste over the limit goes as writes the server accepts', async () => {
		const line = '  {"file":"src/日本語.ts","message":"Review 🧑🏽‍💻 café changes"},\n';
		const data = `\x1b[200~${line.repeat(Math.ceil(100_000 / line.length)).slice(0, 99_999)}\n\x1b[201~`;
		const sent: string[] = [];
		await createTerminalInputWriter()(data, async (chunk) => {
			sent.push(chunk);
			return true;
		});
		assert.equal(sent.length, 2);
		assert.ok(sent.every((chunk) => isWrite({ threadId: 't', terminalId: 'default', data: chunk })));
		assert.equal(sent.join(''), data);
	});
	test('a split write goes one part per round trip, and later input waits', async () => {
		const write = createTerminalInputWriter();
		const { sent, chunks, sends, send } = heldSend();
		const large = `\x1b[200~${'p'.repeat(70_000)}\x1b[201~`;
		const [first, second] = [large.slice(0, 65_536), large.slice(65_536)];
		void write('a', send);
		const pasted = write(large, send);
		void write('b', send);
		void write('c', send);
		assert.deepEqual(chunks(), ['a']);
		for (const [index, expected] of [['a', first], ['a', first, second], ['a', first, second, 'b'], ['a', first, second, 'b', 'c']].entries()) {
			sent[index]!.settle(true);
			await sends(index + 2);
			assert.deepEqual(chunks(), expected);
		}
		await pasted;
	});
	test('small writes go at once; a paste waits for all of them', async () => {
		const write = createTerminalInputWriter();
		const { sent, chunks, sends, send } = heldSend();
		const inputs = Array.from({ length: 32 }, (_, index) => `key-${index}`);
		const small = inputs.map((data) => write(data, send));
		assert.deepEqual(chunks(), inputs);
		const large = 'p'.repeat(70_000);
		const pasted = write(large, send);
		const last = write('after', send);
		for (let index = inputs.length - 1; index > 0; index--) sent[index]!.settle(true);
		await Promise.all(small.slice(1));
		assert.equal(sent.length, 32);
		for (const [index, expected] of [large.slice(0, 65_536), large.slice(65_536), 'after'].entries()) {
			sent[index === 0 ? 0 : 31 + index]!.settle(true);
			await sends(33 + index);
			assert.equal(sent[32 + index]!.chunk, expected);
		}
		sent[34]!.settle(true);
		await Promise.all([pasted, last]);
	});
	for (const control of ['\x03', '\x1b[99;5u']) {
		test(`${JSON.stringify(control)} passes a split write and cancels the rest of it`, async () => {
			const write = createTerminalInputWriter();
			const { sent, chunks, sends, send } = heldSend();
			const large = 'p'.repeat(140_000);
			const pasted = write(large, send);
			const enter = write('\r', send);
			const interrupt = write(control, send);
			void write('next', send);
			assert.deepEqual(chunks(), [large.slice(0, 65_536), control]);
			sent[1]!.settle(true);
			await interrupt;
			sent[0]!.settle(true);
			await sends(3);
			assert.deepEqual([sent[2]!.chunk, sent[2]!.framing], ['', { plainWrite: 'abort' }]);
			sent[2]!.settle(true);
			await Promise.all([pasted, enter]);
			await sends(4);
			assert.deepEqual(chunks().slice(3), ['next']);
		});
	}
	test('a failed part drops the rest and keeps later input', async () => {
		const write = createTerminalInputWriter();
		const { sent, chunks, sends, send } = heldSend();
		const pasted = write('q'.repeat(140_000), send);
		void write('next', send);
		sent[0]!.settle(false);
		await sends(2);
		sent[1]!.settle(true);
		await pasted;
		await sends(3);
		assert.deepEqual(chunks(), ['q'.repeat(65_536), '', 'next']);
		assert.deepEqual(sent.map(({ framing }) => framing), [{ plainWrite: 'start' }, { plainWrite: 'abort' }, undefined]);
	});
	test('an interrupted paste is reported only once a part of it was sent', async () => {
		const write = createTerminalInputWriter();
		const { sent, send } = heldSend();
		const interrupted = mock.fn();
		const recover = mock.fn(async (_isBracketed: boolean) => true);
		void write('first', send);
		const unstarted = write('p'.repeat(70_000), async () => 'not-dispatched', recover, interrupted);
		sent[0]!.settle(true);
		await unstarted;
		assert.deepEqual([interrupted.mock.callCount(), recover.mock.callCount()], [0, 0]);
		let part = 0;
		await write('q'.repeat(70_000), async () => (part++ === 0 ? true : 'not-dispatched'), recover, interrupted);
		assert.equal(interrupted.mock.callCount(), 1);
		assert.deepEqual(recover.mock.calls.map((call) => call.arguments), [[false]]);
	});
});
