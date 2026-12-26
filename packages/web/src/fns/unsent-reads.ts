import type { RuntimeGraph } from '@markless/runtime';
import { asyncPlanes } from '../reconcile-plane-slot.ts';
import type { ResumeAsyncBoundaryRecord, ResumeRuntimeInput } from '../resume-types.ts';

type DeriveAsyncKeys = NonNullable<typeof asyncPlanes.deriveAsyncKeys>;
type Chain = NonNullable<typeof asyncPlanes.chain>;
type Batch = Parameters<DeriveAsyncKeys>;

const batches = new WeakMap<RuntimeGraph, Batch[]>();
const settled = (graph: RuntimeGraph, boundary: ResumeAsyncBoundaryRecord) =>
	boundary.asyncReads.every((read) => {
		const status = graph.read(read.graphNodeId, ['status']);
		return status !== 'pending' && status !== 'idle';
	});

/**
 * Derives each value the page did not send as the content a @try shows once its load ends first reads it. Its code is
 * loaded before that content renders, so the first render already has it. Only then: a read while the page starts would
 * take a saved storage() value in before anything follows it.
 */
async function deriveUnsentAtRead(graph: RuntimeGraph): Promise<() => void> {
	const { deriveSyncComputedNow, indexRecordsByNode } = await import('../resume-sync-computed.ts');
	const pulls = await Promise.all(
		(batches.get(graph) ?? []).flatMap(([input, records, all]) => {
			const byNode = indexRecordsByNode(all);
			return records
				.filter((computed) => computed.deriveSymbolId && !computed.deriveOnRead && !graph.holds?.(computed.graphNodeId))
				.map(async (computed) => {
					const symbol = await input.loadSymbol(computed.deriveSymbolId);
					return () =>
						graph.holds?.(computed.graphNodeId) ||
						graph.pullBeforeRead?.(computed.graphNodeId, () => void deriveSyncComputedNow({ ...input, computed, byNode }, symbol));
				});
		}),
	);
	return () => {
		for (const pull of pulls) pull();
	};
}

let keys: DeriveAsyncKeys | undefined;
const noteRecords: DeriveAsyncKeys = (...batch) => {
	const { graph } = batch[0];
	batches.set(graph, [...(batches.get(graph) ?? []), batch]);
	return keys!(...batch);
};

let chain: Chain | undefined;
const boundariesByInput = new WeakMap<object, ResumeAsyncBoundaryRecord[]>();
const loadBeforeSettle: Chain = (input, boundary, releases) => {
	chain?.(input, boundary, releases);
	const known = boundariesByInput.get(input);
	if (known) return void known.push(boundary);
	const boundaries = [boundary];
	boundariesByInput.set(input, boundaries);
	const { graph, loadSymbol } = input;
	// The wiring's own loader: each settle asks it for the code that renders its content, once the load has ended.
	(input as { loadSymbol: ResumeRuntimeInput['loadSymbol'] }).loadSymbol = async (symbolId) => {
		if (!boundaries.some((each) => each.updateSymbolId === symbolId && settled(graph, each))) return loadSymbol(symbolId);
		const [symbol, derive] = await Promise.all([loadSymbol(symbolId), deriveUnsentAtRead(graph)]);
		derive();
		return symbol;
	};
};

export function installMarklessUnsentReads(): void {
	if (asyncPlanes.deriveAsyncKeys !== noteRecords) {
		keys = asyncPlanes.deriveAsyncKeys;
		asyncPlanes.deriveAsyncKeys = noteRecords;
	}
	if (asyncPlanes.chain !== loadBeforeSettle) {
		chain = asyncPlanes.chain;
		asyncPlanes.chain = loadBeforeSettle;
	}
}
