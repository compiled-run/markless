import { expect, test } from 'vitest';
import { createRuntimeGraph as createGraph } from '../src/index.ts';
import { createAsyncComputedPlane } from '../src/graph-async.ts';
import { createHeldInputsPlane } from '../src/graph-held.ts';

// A served async value whose key reads a sync computed the page carries no value for: the browser derives that
// computed on resume, and its first value is the input the server fetched with, not a change.

const createRuntimeGraph: typeof createGraph = (input) =>
	createGraph({ async: createAsyncComputedPlane, held: createHeldInputsPlane, ...input });

const tick = async () => {
	for (let turn = 0; turn < 4; turn++) await Promise.resolve();
};

function listGraph() {
	const runs: unknown[] = [];
	const graph = createRuntimeGraph({
		cells: [{ graphNodeId: 'prop:url', value: 'filter=busy&open=3' }],
		computed: [
			{ graphNodeId: 'computed:listAddress', dependencies: [{ graphNodeId: 'prop:url', path: [] }] },
			{
				graphNodeId: 'computed:rows',
				dependencies: [{ graphNodeId: 'computed:list', path: ['value'] }],
				compute: (read) => read('computed:list', ['value']),
			},
		],
		asyncComputed: [
			{
				graphNodeId: 'computed:list',
				dependencies: [{ graphNodeId: 'computed:listAddress', path: [] }],
				key: (read) => [read('computed:listAddress')],
				run: ({ key }) => {
					runs.push(key);
					return [`rows for ${String((key as unknown[])[0])}`];
				},
				initialSnapshot: { status: 'fulfilled', version: 1, key: null, value: ['rows for busy'] },
			},
		],
	} as never);
	return { graph, runs };
}

test('the first derive of a key input the page carried no value for does not load the served value again', async () => {
	const { graph, runs } = listGraph();
	expect(graph.read('computed:rows')).toEqual(['rows for busy']);

	graph.write({ graphNodeId: 'computed:listAddress', value: 'busy' });
	await tick();
	await graph.flush();

	expect(runs).toEqual([]);
	expect(graph.read('computed:rows')).toEqual(['rows for busy']);
});

test('a later change to that key input loads the value again', async () => {
	const { graph, runs } = listGraph();
	graph.read('computed:rows');
	graph.write({ graphNodeId: 'computed:listAddress', value: 'busy' });
	await tick();
	await graph.flush();

	graph.write({ graphNodeId: 'computed:listAddress', value: 'idle' });
	await tick();
	await graph.flush();

	expect(runs).toEqual([['idle']]);
	expect(graph.read('computed:rows')).toEqual(['rows for idle']);
});

test('a write of the same key input after the first derive loads nothing', async () => {
	const { graph, runs } = listGraph();
	graph.read('computed:rows');
	graph.write({ graphNodeId: 'computed:listAddress', value: 'busy' });
	await tick();
	graph.write({ graphNodeId: 'computed:listAddress', value: 'busy' });
	await tick();
	await graph.flush();

	expect(runs).toEqual([]);
});
