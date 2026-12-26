import { afterEach, expect, test, vi } from 'vitest';
import { createRuntimeGraph } from '@markless/runtime';
import { installUpdateMoments } from '../src/fns/update-moments.ts';

type Node = { id: string; parent?: Node; contains(other: unknown): boolean };
function node(id: string, parent?: Node): Node {
	const made: Node = {
		id,
		parent,
		contains(other) {
			for (let at = other as Node | undefined; at; at = at.parent) if (at === made) return true;
			return false;
		},
	};
	return made;
}

afterEach(() => vi.unstubAllGlobals());

function page(handlers: Record<string, (...args: unknown[]) => unknown>, hosts: Record<string, [string, string]>) {
	const outer = node('outer');
	const inner = node('inner', outer);
	const label = node('label', inner);
	const elements = new Map<string, Node>([outer, inner, label].map((each) => [each.id, each]));
	const shown = { grid: false, label: 'one' };
	const graph = createRuntimeGraph({
		cells: [
			{ graphNodeId: 'state:grid', value: false },
			{ graphNodeId: 'state:label', value: 'one' },
		],
	});
	graph.subscribe({ id: 'grid', graphNodeId: 'state:grid', run: (value) => ({ type: 'setAttr', locator: 'outer', name: 'class', value }) });
	graph.subscribe({ id: 'label', graphNodeId: 'state:label', run: (value) => ({ type: 'setText', locator: 'label', value }) });
	graph.subscribeJournal(async (entries) => {
		for (const entry of entries)
			if (entry.type === 'setAttr') shown.grid = entry.value as boolean;
			else if (entry.type === 'setText') shown.label = entry.value as string;
	});
	installUpdateMoments({
		graph,
		view: {
			events: Object.entries(hosts).map(([symbolId, [eventName, hostNodeId]]) => ({ hostNodeId, eventName, symbolIds: [symbolId] })),
			domUpdates: [
				{ hostNodeId: 'outer', graphNodeId: 'state:grid', path: [] },
				{ hostNodeId: 'label', graphNodeId: 'state:label', path: [] },
			],
		} as never,
		root: outer as never,
		loadSymbol: (symbolId: string) => (context: { args: unknown[] }) => handlers[symbolId]!(...context.args),
		runtime: { getElement: (id: string) => elements.get(id) as never },
	});
	return { graph, shown };
}

test('before sees the old page once per batch, after sees the new page and the snapshot', async () => {
	const seen: unknown[] = [];
	const { graph, shown } = page(
		{
			before: () => (seen.push(['before', { ...shown }]), 'snap'),
			after: (_element, snapshot) => seen.push(['after', { ...shown }, snapshot]),
		},
		{ before: ['beforeupdate', 'outer'], after: ['afterupdate', 'outer'] },
	);
	graph.write({ graphNodeId: 'state:grid', value: true });
	graph.write({ graphNodeId: 'state:label', value: 'two' });
	await graph.flush();
	await Promise.resolve();
	expect(seen).toEqual([
		['before', { grid: false, label: 'one' }],
		['after', { grid: true, label: 'two' }, 'snap'],
	]);
});

test('a moment that throws still lets the page change and reports the error', async () => {
	const reported: unknown[] = [];
	vi.stubGlobal('reportError', (error: unknown) => reported.push(error));
	const seen: unknown[] = [];
	const { graph, shown } = page(
		{
			before: () => {
				throw new Error('library broke');
			},
			after: (_element, snapshot) => seen.push([shown.grid, snapshot]),
		},
		{ before: ['beforeupdate', 'outer'], after: ['afterupdate', 'outer'] },
	);
	graph.write({ graphNodeId: 'state:grid', value: true });
	await graph.flush();
	await Promise.resolve();
	expect(seen).toEqual([[true, undefined]]);
	expect(reported).toHaveLength(1);
});

test('nested elements both measure the old page before the change and the new page after it', async () => {
	const seen: unknown[] = [];
	const { graph } = page(
		{
			outerBefore: () => seen.push('outer before'),
			innerBefore: () => seen.push('inner before'),
			outerAfter: () => seen.push('outer after'),
			innerAfter: () => seen.push('inner after'),
		},
		{
			outerBefore: ['beforeupdate', 'outer'],
			innerBefore: ['beforeupdate', 'inner'],
			outerAfter: ['afterupdate', 'outer'],
			innerAfter: ['afterupdate', 'inner'],
		},
	);
	graph.write({ graphNodeId: 'state:label', value: 'two' });
	await graph.flush();
	await Promise.resolve();
	expect(seen.slice(0, 2).sort()).toEqual(['inner before', 'outer before']);
	expect(seen.slice(2).sort()).toEqual(['inner after', 'outer after']);
});

test('an element whose subtree the batch does not touch is not called', async () => {
	const seen: string[] = [];
	const { graph } = page(
		{ innerBefore: () => seen.push('inner'), outerBefore: () => seen.push('outer') },
		{ innerBefore: ['beforeupdate', 'inner'], outerBefore: ['beforeupdate', 'outer'] },
	);
	graph.write({ graphNodeId: 'state:grid', value: true });
	await graph.flush();
	expect(seen).toEqual(['outer']);
});

test('an after alone is called once the change landed', async () => {
	const seen: unknown[] = [];
	const { graph, shown } = page({ after: (_element, snapshot) => seen.push([shown.label, snapshot]) }, { after: ['afterupdate', 'inner'] });
	graph.write({ graphNodeId: 'state:label', value: 'two' });
	await graph.flush();
	await Promise.resolve();
	expect(seen).toEqual([['two', undefined]]);
});

test('rows under a moment wait for the pass instead of landing at the write', () => {
	const list = node('list');
	const graph = createRuntimeGraph({ cells: [{ graphNodeId: 'state:cards', value: ['a'] }] });
	const atWrite: string[] = [];
	graph.subscribeWrite!({ graphNodeId: 'state:cards', run: () => void atWrite.push('minted') });
	graph.write({ graphNodeId: 'state:cards', value: ['b'] });
	expect(atWrite).toEqual(['minted']);
	installUpdateMoments({
		graph,
		view: {
			events: [{ hostNodeId: 'list', eventName: 'beforeupdate', symbolIds: ['before'] }],
			domUpdates: [],
			keyedRepeats: [{ parentHostNodeId: 'list', collectionGraphNodeId: 'state:cards', collectionPath: [] }],
		} as never,
		root: list as never,
		loadSymbol: () => () => undefined,
		runtime: { getElement: (id: string) => (id === 'list' ? list : undefined) as never },
	});
	graph.write({ graphNodeId: 'state:cards', value: ['c'] });
	expect(atWrite).toEqual(['minted']);
});

test('an after moment that writes what its element shows is reported once, its write lands, and nothing loops', async () => {
	const reported: unknown[] = [];
	vi.stubGlobal('reportError', (error: unknown) => reported.push(error));
	const seen: string[] = [];
	let graph!: ReturnType<typeof page>['graph'];
	let shown!: ReturnType<typeof page>['shown'];
	({ graph, shown } = page(
		{
			after: () => {
				seen.push('after');
				graph.write({ graphNodeId: 'state:label', value: `${seen.length}` });
			},
		},
		{ after: ['afterupdate', 'inner'] },
	));
	graph.write({ graphNodeId: 'state:label', value: 'two' });
	await graph.flush();
	for (let turn = 0; turn < 10; turn++) await new Promise((resolve) => setTimeout(resolve, 0));
	expect(seen).toEqual(['after']);
	expect(shown.label).toBe('1');
	expect(reported).toHaveLength(1);
	expect(String(reported[0])).toContain('onAfterUpdate wrote state');

	// The next change made outside the moment calls it as usual.
	graph.write({ graphNodeId: 'state:label', value: 'three' });
	await graph.flush();
	for (let turn = 0; turn < 10; turn++) await new Promise((resolve) => setTimeout(resolve, 0));
	expect(seen).toEqual(['after', 'after']);
	expect(reported).toHaveLength(2);
});
