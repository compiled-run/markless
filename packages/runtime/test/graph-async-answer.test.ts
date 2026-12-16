import { expect, test } from 'vitest';
import { createRuntimeGraph as createGraph } from '../src/index.ts';
import { createAsyncComputedPlane } from '../src/graph-async.ts';

const createRuntimeGraph: typeof createGraph = (input) =>
	createGraph({ async: createAsyncComputedPlane, ...input });

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function scriptedRuns() {
	const settles: Array<{ resolve: (value: unknown) => void; reject: (error: unknown) => void }> = [];
	return {
		settles,
		run: () => new Promise((resolve, reject) => settles.push({ resolve, reject })),
	};
}

function balanceGraph(run: () => unknown) {
	return createRuntimeGraph({
		cells: [{ graphNodeId: 'state:account', value: 7 }],
		asyncComputed: [
			{
				graphNodeId: 'computed:balance',
				dependencies: [{ graphNodeId: 'state:account', path: [] }],
				key: (read) => read('state:account'),
				run,
			},
		],
	} as never);
}

const anyKey = () => true;

test('an answer received for a settled value lands quietly with no run of its recipe', async () => {
	const runs = scriptedRuns();
	const graph = balanceGraph(runs.run);
	graph.read('computed:balance', ['status']);
	runs.settles[0]!.resolve(10);
	await tick();

	expect(graph.asyncPlane!()!.answer!('computed:balance', 12, (key) => key === 7)).toBe(true);
	await tick();
	expect(runs.settles).toHaveLength(1);
	expect(graph.read('computed:balance', []) as object).toMatchObject({ status: 'fulfilled', value: 12, quiet: true });
});

test('an answer for another key is refused, and the value keeps its own', async () => {
	const runs = scriptedRuns();
	const graph = balanceGraph(runs.run);
	graph.read('computed:balance', ['status']);
	runs.settles[0]!.resolve(10);
	await tick();

	expect(graph.asyncPlane!()!.answer!('computed:balance', 99, (key) => key === 8)).toBe(false);
	await tick();
	expect(graph.read('computed:balance', []) as object).toMatchObject({ status: 'fulfilled', value: 10 });
});

test('an answer received while the value loads replaces that load, whose own answer never lands', async () => {
	const runs = scriptedRuns();
	const graph = balanceGraph(runs.run);
	graph.read('computed:balance', ['status']);
	runs.settles[0]!.resolve(10);
	await tick();
	graph.asyncPlane!()!.rerun('computed:balance', true);
	expect(runs.settles).toHaveLength(2);

	graph.asyncPlane!()!.answer!('computed:balance', 12, anyKey);
	await tick();
	runs.settles[1]!.resolve(11);
	await tick();
	expect(runs.settles).toHaveLength(2);
	expect(graph.read('computed:balance', []) as object).toMatchObject({ status: 'fulfilled', value: 12, quiet: true });
});

test('an answer clears a failed load and shows the value again', async () => {
	const runs = scriptedRuns();
	const graph = balanceGraph(runs.run);
	graph.read('computed:balance', ['status']);
	runs.settles[0]!.reject(new Error('down'));
	await tick();

	expect(graph.asyncPlane!()!.answer!('computed:balance', 12, anyKey)).toBe(true);
	await tick();
	expect(graph.read('computed:balance', []) as object).toMatchObject({ status: 'fulfilled', value: 12 });
});

test('an answer for a value never asked for is refused', () => {
	const graph = balanceGraph(scriptedRuns().run);
	expect(graph.asyncPlane!()!.answer!('computed:balance', 12, anyKey)).toBe(false);
});
