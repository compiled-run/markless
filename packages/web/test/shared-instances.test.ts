import { createRuntimeGraph, type RuntimeGraph } from '@markless/runtime';
import type { ProtocolStatePayload } from '@markless/serializer/protocol';
import { expect, test } from 'vitest';
import { bindSharedCells, reconcileSharedCells, sameValue } from '../src/fns/shared-instances.ts';

// Two containers on one document bound to one shared() instance, without a DOM: the graph is the container.

const id = 'shared:lib/pick.tsrx#pick';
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

test('a decoded set of objects equals the set it was served from', () => {
	expect(sameValue(new Set([{ id: 1 }, 'a']), new Set(['a', { id: 1 }]))).toBe(true);
	expect(sameValue(new Set([{ id: 1 }]), new Set([{ id: 2 }]))).toBe(false);
	expect(sameValue(new Set([{ id: 1 }, { id: 1 }]), new Set([{ id: 1 }, { id: 2 }]))).toBe(false);
	const x = { n: 1 };
	const y = { n: 2 };
	expect(
		sameValue(new Set([{ a: x, b: 0 }, { a: x, b: 1 }]), new Set([{ a: y, b: 1 }, { a: x, b: 0 }])),
	).toBe(false);
	const cyclic = () => {
		const set = new Set<unknown>();
		set.add({ set });
		return set;
	};
	expect(sameValue(cyclic(), cyclic())).toBe(true);
	const cyclicMap = () => {
		const map = new Map<string, unknown>();
		map.set('self', map);
		return new Set([map]);
	};
	expect(sameValue(cyclicMap(), cyclicMap())).toBe(true);
});

test('sets whose cycles differ in length compare without overflowing', () => {
	const self = new Set<unknown>();
	self.add(self);
	const one = new Set<unknown>();
	const two = new Set<unknown>([one]);
	one.add(two);
	expect(() => sameValue(self, one)).not.toThrow();
	expect(sameValue(new Map([[{ k: 1 }, 1]]), new Map([[{ k: 1 }, 2]]))).toBe(false);
});

test('records with an object length field compare by structure, and shared children compare once', () => {
	expect(sameValue({ length: { n: 1 } }, { length: { n: 1 } })).toBe(true);
	const deep = (depth: number): unknown[] => {
		let node: unknown[] = [];
		for (let level = 0; level < depth; level += 1) node = [node, node];
		return node;
	};
	const started = performance.now();
	expect(sameValue(deep(35), deep(35))).toBe(true);
	expect(performance.now() - started).toBeLessThan(1000);
});
