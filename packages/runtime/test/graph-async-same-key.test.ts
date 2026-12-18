import { expect, test } from 'vitest';
import { createRuntimeGraph as createGraph } from '../src/index.ts';
import { createAsyncComputedPlane } from '../src/graph-async.ts';
import { createHeldInputsPlane } from '../src/graph-held.ts';
import { createDerivedReconcilePlane } from '../src/graph-reconcile.ts';

// A resumed page carries the server's answer for an async value but no cell for a sync computed only that value reads,
// so the browser's first derive of that computed is a write; an answer already held for the same key is not fetched again.

const createRuntimeGraph: typeof createGraph = (input) =>
	createGraph({
		async: createAsyncComputedPlane,
		held: createHeldInputsPlane,
		reconcile: createDerivedReconcilePlane,
		...input,
	});

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function resumedList(key: unknown = '') {
	const runs: unknown[] = [];
	const graph = createRuntimeGraph({
		cells: [{ graphNodeId: 'state:url', value: '/jobs' }],
		computed: [{ graphNodeId: 'computed:listAddress', dependencies: [{ graphNodeId: 'state:url', path: [] }] }],
		asyncComputed: [
			{
				graphNodeId: 'computed:list',
				dependencies: [{ graphNodeId: 'computed:listAddress', path: [] }],
				key: (read) => read('computed:listAddress'),
				initialSnapshot: { status: 'fulfilled', version: 1, key, value: ['job-1'] },
				run: ({ key }: { key: unknown }) => {
					runs.push(key);
					return Promise.resolve([`fetched for ${String(key)}`]);
				},
			},
		],
	} as never);
	return { graph, runs };
}

test('the first derive of a computed the served answer was keyed on fetches nothing', async () => {
	const { graph, runs } = resumedList('');
	graph.read('computed:list', ['value']);
	graph.write({ graphNodeId: 'computed:listAddress', path: [], value: '' });
	await graph.flush();
	await tick();
	expect(runs).toEqual([]);
	expect(graph.read('computed:list', ['value'])).toEqual(['job-1']);
	expect(graph.read('computed:list', ['status'])).toBe('fulfilled');
});

test('a derive that moves the key fetches once for the new key', async () => {
	const { graph, runs } = resumedList('');
	graph.read('computed:list', ['value']);
	graph.write({ graphNodeId: 'computed:listAddress', path: [], value: '' });
	await graph.flush();
	graph.write({ graphNodeId: 'computed:listAddress', path: [], value: 'state=open' });
	await graph.flush();
	await tick();
	expect(runs).toEqual(['state=open']);
	expect(graph.read('computed:list', ['value'])).toEqual(['fetched for state=open']);
});

test('a key holding an object is fetched again when written, since it may have changed in place', async () => {
	const filters = { state: 'open' };
	const { graph, runs } = resumedList([filters]);
	graph.write({ graphNodeId: 'computed:listAddress', path: [], value: filters });
	await graph.flush();
	await tick();
	expect(runs).toHaveLength(1);
});
