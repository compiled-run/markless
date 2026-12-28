import { createRuntimeGraph as createGraph, type RuntimeGraph } from '@markless/runtime';
import { createSharedGraphPlane } from '@markless/runtime/graph-shared';
import type { ProtocolStatePayload } from '@markless/serializer/protocol';
import { expect, test } from 'vitest';
import { bindRunningGraph, bindSharedCells, reconcileSharedCells, sameValue } from '../src/fns/shared-instances.ts';

const createRuntimeGraph: typeof createGraph = (input) => createGraph({ shared: createSharedGraphPlane, ...input });

// Two containers on one document bound to one shared() instance, without a DOM: the graph is the container.

const id = 'shared:lib/pick.tsui#pick';
const cell = `${id}/state:p`;
const state = {
	version: 1,
	cells: [],
	computed: [],
	sharedDefinitions: [
		{ id, name: 'pick', exportedName: 'pick', version: 0, graphNodeIds: [cell], returnProperties: [] },
	],
} as unknown as ProtocolStatePayload;

function mount(document: object, value: unknown): RuntimeGraph {
	const root = { ownerDocument: document, isConnected: true, __mL: {} };
	const bound = bindSharedCells(root, state, [{ graphNodeId: cell, value }]);
	const graph = createRuntimeGraph({ cells: bound.cells, sharedDefinitions: state.sharedDefinitions });
	bound.connect(graph);
	reconcileSharedCells(graph);
	return graph;
}

const settle = async (...graphs: RuntimeGraph[]) => {
	for (let pass = 0; pass < 4; pass++) for (const graph of graphs) await graph.flush();
};

test('a write in one container reaches the other', async () => {
	const document = {};
	const first = mount(document, { value: 'cli' });
	const second = mount(document, { value: 'cli' });
	first.write({ graphNodeId: cell, path: ['value'], value: 'manual' });
	await settle(first, second);
	expect(second.read(cell, ['value'])).toBe('manual');
});

test('two containers that write in one task end on the later write', async () => {
	const document = {};
	const first = mount(document, { value: 'cli' });
	const second = mount(document, { value: 'cli' });
	first.write({ graphNodeId: cell, path: ['value'], value: 'manual' });
	second.write({ graphNodeId: cell, path: ['value'], value: 'auto' });
	await settle(first, second);
	expect([first.read(cell, ['value']), second.read(cell, ['value'])]).toEqual(['auto', 'auto']);
});

test('a cyclic value binds, publishes and compares without overflowing', async () => {
	const document = {};
	const cyclic = (name: string) => {
		const value: Record<string, unknown> = { name };
		value.self = value;
		return value;
	};
	const first = mount(document, cyclic('a'));
	const second = mount(document, cyclic('a'));
	first.write({ graphNodeId: cell, path: ['name'], value: 'b' });
	await settle(first, second);
	const shown = second.read(cell, []) as { name: string; self: unknown };
	expect(shown.name).toBe('b');
	expect(shown.self).toBe(shown);
});

test('a write the binding was not told about yet is kept when the running graph binds', async () => {
	const served = {
		...state,
		cells: [
			{ graphNodeId: cell, name: 'p', valueKind: 'scalar', value: { version: 1, root: 7, records: [] } },
		],
	} as unknown as ProtocolStatePayload;
	const root = { ownerDocument: {}, isConnected: true, __mL: {} };
	const graph = createRuntimeGraph({
		cells: [{ graphNodeId: cell, value: 7 }],
		sharedDefinitions: state.sharedDefinitions,
	});
	graph.write({ graphNodeId: cell, path: [], value: 8 });
	await bindRunningGraph(root, served, graph, new Set());
	expect(graph.read(cell, [])).toBe(8);
	const other = mount(root.ownerDocument, 7);
	expect(other.read(cell, [])).toBe(8);
});

test('a live value that start-up already read still reaches what subscribed after that read', async () => {
	const document = {};
	const first = mount(document, 0);
	first.write({ graphNodeId: cell, path: [], value: 3 });
	await settle(first);
	const bound = bindSharedCells({ ownerDocument: document, isConnected: true, __mL: {} }, state, [
		{ graphNodeId: cell, value: 0 },
	]);
	const second = createRuntimeGraph({ cells: bound.cells, sharedDefinitions: state.sharedDefinitions });
	bound.connect(second);
	expect(second.read(cell, [])).toBe(3);
	await settle(second);
	const seen: unknown[] = [];
	second.subscribe({ id: 'late', graphNodeId: cell, path: [], run: (value) => void seen.push(value) });
	reconcileSharedCells(second);
	await settle(second);
	expect(seen).toEqual([3]);
	expect(first.read(cell, [])).toBe(3);
});

test('a container mounted after a write starts from the live value', async () => {
	const document = {};
	const first = mount(document, { value: 'cli' });
	first.write({ graphNodeId: cell, path: ['value'], value: 'manual' });
	await settle(first);
	expect(mount(document, { value: 'cli' }).read(cell, ['value'])).toBe('manual');
});

test('a date, map or set cell reaches the other container', async () => {
	const document = {};
	const first = mount(document, { at: new Date(0), tags: new Set(['a']), seen: new Map([['a', 1]]) });
	const second = mount(document, { at: new Date(0), tags: new Set(['a']), seen: new Map([['a', 1]]) });
	first.write({ graphNodeId: cell, path: ['at'], value: new Date(5) });
	await settle(first, second);
	expect((second.read(cell, ['at']) as Date).getTime()).toBe(5);
	second.write({ graphNodeId: cell, path: ['tags'], value: new Set(['a', 'b']) });
	await settle(first, second);
	expect([...(first.read(cell, ['tags']) as Set<string>)]).toEqual(['a', 'b']);
});

test('arrays of different lengths are different values, holes included', () => {
	expect(sameValue(Object.assign([1], { length: 3 }), [1])).toBe(false);
	expect(sameValue(new Map([['a', 1]]), new Map([['a', 2]]))).toBe(false);
	expect(sameValue(new Date(1), new Date(1))).toBe(true);
});

test('a page served a computed joins an instance made by a page that was not', async () => {
	const document = {};
	const label = `${id}/computed:label`;
	const first = mount(document, { value: 'cli' });
	first.write({ graphNodeId: cell, path: ['value'], value: 'manual' });
	await settle(first);
	const served = {
		...state,
		computed: [{ graphNodeId: label, name: 'label', async: false, value: null }],
		sharedDefinitions: [{ ...state.sharedDefinitions![0]!, graphNodeIds: [cell, label] }],
	} as unknown as ProtocolStatePayload;
	const root = { ownerDocument: document, isConnected: true, __mL: {} };
	const bound = bindSharedCells(root, served, [
		{ graphNodeId: cell, value: { value: 'cli' } },
		{ graphNodeId: label, value: null },
	]);
	const second = createRuntimeGraph({ cells: bound.cells, sharedDefinitions: served.sharedDefinitions });
	bound.connect(second);
	reconcileSharedCells(second);
	await settle(second);
	expect(second.read(cell, ['value'])).toBe('manual');
});
