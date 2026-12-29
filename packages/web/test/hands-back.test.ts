import { createRuntimeGraph } from '@markless/runtime';
import { createDerivedReconcilePlane } from '@markless/runtime/graph-reconcile';
import { expect, test } from 'vitest';
import { marklessHandsBack } from '../src/fns/hands-back.ts';

type Write = { readonly graphNodeId: string; readonly path?: ReadonlyArray<string>; readonly value?: unknown };

function page(values: Record<string, unknown>) {
	const announced: Array<readonly [string, ReadonlyArray<string>]> = [];
	const graph = {
		read: (id: string) => values[id],
		write: ({ graphNodeId, value }: Write) => void (values[graphNodeId] = value),
		changed: ({ graphNodeId, path = [] }: Write) => void announced.push([graphNodeId, path]),
	};
	return { announced, write: (value: Write) => marklessHandsBack({ graph }, ['state:v']).graph.write(value) };
}

test('a write that leaves a handed state as it was still counts as a change', () => {
	const { announced, write } = page({ 'state:v': 'abcde' });
	write({ graphNodeId: 'state:v', path: [], value: 'abcde' });
	expect(announced).toEqual([['state:v', []]]);
});

test('a write that changes the state announces itself, and another state is none of its business', () => {
	const { announced, write } = page({ 'state:v': 'abcde', 'state:n': 1 });
	write({ graphNodeId: 'state:v', value: 'abc' });
	write({ graphNodeId: 'state:n', value: 1 });
	expect(announced).toEqual([]);
});

test('a write made after the callback returned announces nothing', async () => {
	const values = { 'state:v': 'abcde' };
	const announced: unknown[] = [];
	const graph = {
		read: (id: keyof typeof values) => values[id],
		write: ({ value }: Write) => void (values['state:v'] = value as string),
		changed: (change: unknown) => void announced.push(change),
	};
	const context = marklessHandsBack({ graph }, ['state:v'], [['computed:clean']]);
	await Promise.resolve();
	context.graph.write({ graphNodeId: 'state:v', value: 'abcde' });
	await new Promise((resolve) => setTimeout(resolve));
	expect(announced).toEqual([]);
});

test('an update that fails is left to the dispatcher, and the next run is still told', async () => {
	const announced: unknown[] = [];
	const heard = new Set<object>();
	let pass: Promise<void> | undefined = Promise.reject(new Error('a commit failed'));
	pass.catch(() => {});
	const graph = {
		read: () => 'abc',
		write: () => {},
		changed: ({ graphNodeId }: Write) => void announced.push(graphNodeId),
		pendingFlush: () => pass,
		subscribe: (subscription: object) => (heard.add(subscription), () => heard.delete(subscription)),
	};
	const write = () => marklessHandsBack({ graph }, ['state:v'], [['computed:clean']]).graph.write({ graphNodeId: 'state:v', value: 'abc' });
	write();
	await new Promise((resolve) => setTimeout(resolve));
	expect(announced).toEqual(['state:v']);
	expect(heard.size).toBe(0);
	pass = undefined;
	write();
	await new Promise((resolve) => setTimeout(resolve));
	expect(announced).toEqual(['state:v', 'state:v', 'computed:clean']);
});

// Raw text in the state, and a computed without its digits handed to the component, which reads one part of it.
function computedPage() {
	const told: unknown[] = [];
	const read: unknown[] = [];
	let runs = 0;
	const graph = createRuntimeGraph({
		cells: [{ graphNodeId: 'state:v', value: 'ab' }],
		computed: [
			{
				graphNodeId: 'computed:clean',
				dependencies: [{ graphNodeId: 'state:v', path: [] }],
				compute: (get) => ({ text: String(get('state:v')).replace(/\d/g, ''), run: ++runs }),
			},
		],
		reconcile: createDerivedReconcilePlane,
	});
	const announced: unknown[] = [];
	const counted = { ...graph, changed: (change: Parameters<typeof graph.changed>[0]) => (announced.push(change.graphNodeId), graph.changed(change)) };
	const reader = (path: string, into: unknown[]) =>
		graph.subscribe({ id: path, graphNodeId: 'computed:clean', path: [path], run: (value) => void into.push(value) });
	reader('text', told);
	reader('run', read);
	graph.read('computed:clean');
	const write = async (...values: string[]) => {
		const context = marklessHandsBack({ graph: counted }, ['state:v'], [['computed:clean', 'text']]);
		for (const value of values) context.graph.write({ graphNodeId: 'state:v', path: [], value });
		await new Promise((resolve) => setTimeout(resolve));
	};
	return { told, read, announced, write };
}

test.each([
	['a write it leaves out', ['ab1'], 'ab', ['computed:clean']],
	['a write that leaves the state as it was', ['ab'], 'ab', ['state:v', 'computed:clean']],
	['two writes it leaves out', ['ab1', 'ab12'], 'ab', ['computed:clean']],
	['a write that changes it, which it tells itself', ['abc'], 'abc', []],
])('a part of a computed is told once, and the computed works once, after %s', async (_, values, shown, changes) => {
	const { told, read, announced, write } = computedPage();
	await write(...values);
	expect(told).toEqual([shown]);
	expect(read).toEqual([2]);
	expect(announced).toEqual(changes);
});
