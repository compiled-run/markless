import { expect, test } from 'vitest';
import { createRuntimeGraph, type RuntimeGraph } from '@markless/runtime';
import { marklessReadsAfterWrite } from '../src/fns/read-after-write.ts';

const graphOf = (cells: Record<string, number>) =>
	createRuntimeGraph({
		cells: Object.entries(cells).map(([graphNodeId, value]) => ({ graphNodeId, value })),
	} as never);
const from = (context: Record<string, unknown>, id: string) =>
	(context.graph as RuntimeGraph).read(id) as number;

function page() {
	const runs: string[] = [];
	const graph = graphOf({ count: 1, doubled: 2, next: 3 });
	const { graph: handler } = marklessReadsAfterWrite({ graph }, [
		['doubled', (context) => (runs.push('doubled'), from(context, 'count') * 2), [['count', []]]],
		['next', (context) => (runs.push('next'), from(context, 'doubled') + 1), [['doubled', []]]],
	]);
	return { graph, runs, handler };
}

test('a read after a write derives what it needs, once, and a read before it derives nothing', () => {
	const { graph, handler, runs } = page();
	expect(handler.read('next')).toBe(3);
	expect(runs).toEqual([]);
	handler.write({ graphNodeId: 'count', value: 5 });
	expect(handler.read('next')).toBe(11);
	expect(handler.read('doubled')).toBe(10);
	expect(runs).toEqual(['next', 'doubled']);
	expect(graph.read('next')).toBe(11);
});

test('each write in a run counts', () => {
	const { handler } = page();
	const seen: unknown[] = [];
	for (let turn = 0; turn < 3; turn++) {
		handler.update({ graphNodeId: 'count', update: (value) => (value as number) + 1 });
		seen.push(handler.read('doubled'));
	}
	expect(seen).toEqual([4, 6, 8]);
});

test('a write a called callback makes counts once it returns, and the derive reads its own prop slot', async () => {
	const graph = graphOf({ count: 1, doubled: 2 });
	const context = marklessReadsAfterWrite(
		{
			graph,
			capture: {
				read: (slot: string) => (slot === 'by@d' ? 10 : undefined),
				invoke: () => void graph.write({ graphNodeId: 'count', value: 4 }),
			},
		},
		[
			[
				'doubled',
				(derive) =>
					from(derive, 'count') * (derive.capture as { read(slot: string): number }).read('by'),
				[['count', []]],
				'@d',
			],
		],
	);
	await context.capture.invoke('onAdd', []);
	expect(context.graph.read('doubled')).toBe(40);
});

test('a callback read as a value answers in place, and what it wrote counts at once', async () => {
	const graph = graphOf({ count: 1, doubled: 2 });
	const write = (value: number) => {
		graph.write({ graphNodeId: 'count', value });
		return value;
	};
	const context = marklessReadsAfterWrite(
		{
			graph: { ...graph, read: (id: string) => (id === 'prop:props' ? write : graph.read(id)) } as RuntimeGraph,
			capture: { read: () => write, invoke: (_: string, [value]: ReadonlyArray<unknown>) => write(value as number) },
		},
		[['doubled', (derive) => from(derive, 'count') * 2, [['count', []]]]],
	);
	for (const [value, call] of [
		[3, context.graph.read('prop:props') as typeof write],
		[4, context.capture.read() as typeof write],
		[5, (given: number) => context.capture.invoke('onAdd', [given]) as number],
	] as const) {
		expect(call(value)).toBe(value);
		expect(context.graph.read('doubled')).toBe(value * 2);
	}
});

test('a store that derives every read is left alone', () => {
	const context = { graph: { read: () => 1 } as unknown as RuntimeGraph };
	expect(marklessReadsAfterWrite(context, [])).toBe(context);
});
