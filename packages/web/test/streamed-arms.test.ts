import { ASYNC_BOUNDARY_ARM, serializeGraphValue } from '@markless/serializer';
import { afterEach, expect, test, vi } from 'vitest';
import { marklessStreamedArms } from '../src/fns/streamed-arms.ts';

afterEach(() => void vi.unstubAllGlobals());

/** A page still streaming two @trys: `one` shows `user`, `two` joins `user` and `stats`. */
function streaming() {
	vi.stubGlobal('CSS', { escape: (text: string) => text });
	const nodes: Record<string, unknown> = {};
	const user = { graphNodeId: 'user', runnerSymbolId: 'run:user' };
	const boundary = (id: string, runnerGraphNodeId: string, asyncReads: object[]) => ({
		id,
		updateSymbolId: `update:${id}`,
		runnerGraphNodeId,
		asyncReads,
		initiallyServedArm: ASYNC_BOUNDARY_ARM.pending,
	});
	const view = {
		asyncBoundaries: [
			boundary('one', 'user', [user]),
			boundary('two', 'gate', [user, { graphNodeId: 'stats', runnerSymbolId: 'run:stats' }]),
			boundary('three', 'user', [{ ...user, runnerSymbolId: 'other:user' }]),
		],
		asyncRunners: { user: 'root:user' },
	};
	const root = {
		ownerDocument: {
			readyState: 'loading',
			addEventListener() {},
			querySelector: (selector: string) => nodes[selector] ?? null,
			querySelectorAll: () => [],
		},
		querySelector: (selector: string) =>
			selector.includes('markless/view') ? { textContent: JSON.stringify(view) } : null,
	} as unknown as Parameters<typeof marklessStreamedArms>[0];
	const { loadSymbol } = marklessStreamedArms(root, () => () => 'asked again');
	const land = (id: string, values: Record<string, string>) => {
		nodes[`template[m\\:arm="${id}"]`] = { innerHTML: '' };
		const computed = Object.entries(values).map(([graphNodeId, text]) => {
			const value = serializeGraphValue(text);
			if (!value.ok) throw new Error('not serializable');
			return { graphNodeId, async: true, snapshot: { status: 'fulfilled', value: value.payload } };
		});
		nodes[`script[type="markless/arm"][data-boundary="${id}"]`] = {
			textContent: JSON.stringify([ASYNC_BOUNDARY_ARM.try, { locators: [], events: [] }]),
			nextElementSibling: { textContent: JSON.stringify({ cells: [], computed }) },
		};
		expect(root.__mArmLive!(id)).toBe(true);
	};
	const run = (symbolId: string) => (loadSymbol(symbolId) as (context: unknown) => Promise<unknown>)({});
	return { run, land };
}

test('a value two @try blocks show is answered by the first of them to stream', async () => {
	const { run, land } = streaming();
	const answer = run('run:user');
	land('one', { user: 'Ada' });
	expect(await answer).toBe('Ada');
});

test('an arm that lands without the value leaves the answer to the next one', async () => {
	const { run, land } = streaming();
	const answer = run('run:user');
	land('one', {});
	land('two', { user: 'Ada', stats: '3' });
	expect(await answer).toBe('Ada');
	expect(await run('run:user')).toBe('asked again');
});

test('a value two components run under different names is answered by whichever arm streams first', async () => {
	const { run, land } = streaming();
	const answer = run('other:user');
	land('one', { user: 'Ada' });
	expect(await answer).toBe('Ada');
	expect(await run('run:user')).toBe('asked again');
});

test("a widget value only its parts show is answered under its root's name for it", async () => {
	const { run, land } = streaming();
	const answer = run('root:user');
	land('one', { user: 'Ada' });
	expect(await answer).toBe('Ada');
});
