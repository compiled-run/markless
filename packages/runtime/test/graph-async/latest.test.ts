import { expect, test } from 'vitest';
import { createRuntimeGraph as createGraph } from '../../src/index.ts';
import { createAsyncComputedPlane } from '../../src/graph-async.ts';
import { createHeldInputsPlane } from '../../src/graph-held.ts';

const createRuntimeGraph: typeof createGraph = (input) =>
	createGraph({ async: createAsyncComputedPlane, held: createHeldInputsPlane, ...input });

// Spec D8 (12-arm-rendering): "the prior value is always addressable". When a
// settled async computed re-runs (a mutation bumps its dependency), reads
// through the computed keep answering with the PRIOR settled value until the
// new snapshot commits — an event handler clicked mid-refresh must never read
// undefined (T116 repro: a handler POSTed /api/issues/undefined/reopen).
// Solid 2's `latest` semantics at the graph level.

function deferredRuns() {
	const resolvers: Array<(value: unknown) => void> = [];
	return {
		resolvers,
		run: () =>
			new Promise((resolve) => {
				resolvers.push(resolve);
			}),
	};
}

function graphWithAsyncComputed(run: () => unknown) {
	return createRuntimeGraph({
		cells: [{ graphNodeId: 'state:refreshTick', value: 0 }],
		asyncComputed: [
			{
				graphNodeId: 'computed:issueModel',
				dependencies: [{ graphNodeId: 'state:refreshTick', path: [] }],
				key: (read) => read('state:refreshTick'),
				run,
			},
		],
	} as never);
}

test('re-running async computed keeps the prior settled value readable while pending', async () => {
	const runs = deferredRuns();
	const graph = graphWithAsyncComputed(runs.run);

	graph.read('computed:issueModel', ['status']);
	runs.resolvers[0]!({ issue: { number: 41, title: 'First' } });
	await graph.flush();
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(graph.read('computed:issueModel', ['issue', 'number'])).toBe(41);

	// The mutation re-run: pending again, but event-time reads must see the
	// prior settled value, not undefined.
	graph.write({ graphNodeId: 'state:refreshTick', value: 1 });
	await graph.flush();
	expect(graph.read('computed:issueModel', ['status'])).toBe('pending');
	expect(graph.read('computed:issueModel', ['issue', 'number'])).toBe(41);
	expect(graph.read('computed:issueModel', ['issue', 'title'])).toBe('First');

	// The new snapshot commits and replaces the prior value.
	runs.resolvers[1]!({ issue: { number: 41, title: 'Second' } });
	await new Promise((resolve) => setTimeout(resolve, 0));
	await graph.flush();
	expect(graph.read('computed:issueModel', ['status'])).toBe('fulfilled');
	expect(graph.read('computed:issueModel', ['issue', 'title'])).toBe('Second');
});

test('prior value survives consecutive re-runs that never settle in between', async () => {
	const runs = deferredRuns();
	const graph = graphWithAsyncComputed(runs.run);

	graph.read('computed:issueModel', ['status']);
	runs.resolvers[0]!({ label: 'settled once' });
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(graph.read('computed:issueModel', ['label'])).toBe('settled once');

	// Two refreshes race: the first never settles before the second starts.
	graph.write({ graphNodeId: 'state:refreshTick', value: 1 });
	await graph.flush();
	graph.write({ graphNodeId: 'state:refreshTick', value: 2 });
	await graph.flush();
	expect(graph.read('computed:issueModel', ['status'])).toBe('pending');
	expect(graph.read('computed:issueModel', ['label'])).toBe('settled once');
});

test('first run has no prior value: pending reads stay undefined', async () => {
	const runs = deferredRuns();
	const graph = graphWithAsyncComputed(runs.run);

	graph.read('computed:issueModel', ['status']);
	expect(graph.read('computed:issueModel', ['status'])).toBe('pending');
	expect(graph.read('computed:issueModel', ['label'])).toBeUndefined();
});

test('debug-enabled graph exposes async snapshots without demanding its runner', async () => {
	(globalThis as any).__MARKLESS_DEBUG_ENABLED__ = true;
	let runs = 0,
		subscriptions = 0;
	const graph = graphWithAsyncComputed(() => {
		runs++;
		return 'unexpected';
	});
	graph.subscribe({
		id: 'async:observer',
		graphNodeId: 'computed:issueModel',
		run: () => void subscriptions++,
	});

	expect('peekAsyncSnapshot' in graph).toBe(true);
	expect(graph.peekAsyncSnapshot?.('computed:issueModel')).toEqual({ status: 'idle', version: 0 });
	await graph.flush();
	expect({ runs, subscriptions }).toEqual({ runs: 0, subscriptions: 0 });
	delete (globalThis as any).__MARKLESS_DEBUG_ENABLED__;
});

test('debug-disabled graph omits the async snapshot member', () => {
	for (const debugEnabled of [undefined, false]) {
		if (debugEnabled === undefined) delete (globalThis as any).__MARKLESS_DEBUG_ENABLED__;
		else (globalThis as any).__MARKLESS_DEBUG_ENABLED__ = debugEnabled;

		const graph = graphWithAsyncComputed(() => 'unexpected');
		expect('peekAsyncSnapshot' in graph).toBe(false);
	}
	delete (globalThis as any).__MARKLESS_DEBUG_ENABLED__;
});

test('an answer that arrives after a newer run started is dropped, even when it lands last', async () => {
	const runs = deferredRuns();
	const graph = graphWithAsyncComputed(runs.run);
	const settle = async () => {
		await new Promise((resolve) => setTimeout(resolve, 0));
		await graph.flush();
	};

	graph.read('computed:issueModel', ['status']);
	runs.resolvers[0]!({ label: 'first' });
	await settle();

	graph.write({ graphNodeId: 'state:refreshTick', value: 1 });
	await graph.flush();
	graph.write({ graphNodeId: 'state:refreshTick', value: 2 });
	await graph.flush();

	runs.resolvers[2]!({ label: 'newest' });
	await settle();
	expect(graph.read('computed:issueModel', ['label'])).toBe('newest');

	runs.resolvers[1]!({ label: 'older' });
	await settle();
	expect(graph.read('computed:issueModel', ['status'])).toBe('fulfilled');
	expect(graph.read('computed:issueModel', ['label'])).toBe('newest');
});
