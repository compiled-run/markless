import { marklessWatchedGraph, type WritingGraph } from './number-field.ts';

type ReadingGraph = WritingGraph & {
	read(graphNodeId: string, path?: ReadonlyArray<string>): unknown;
	subscribe(subscription: { id: string; graphNodeId: string; path: ReadonlyArray<string>; run: () => void }): () => void;
	settleWriteObservers?(): Promise<void> | undefined;
};

/**
 * The context of a callback prop that writes a state also handed to its component. The component may keep a copy of that
 * state, and has changed it by now: a write that leaves the state as it was still counts as a change, so the copy is made again.
 */
export function marklessHandsBack<Context extends { readonly graph?: object }>(
	context: Context,
	states: ReadonlyArray<string>,
	computeds: ReadonlyArray<ReadonlyArray<string>> = [],
): Context {
	const graph = context.graph as ReadingGraph | undefined;
	if (!graph) return context;
	let waiting = false;
	// A computed over the state can come out the same whatever was written, and then tells the component nothing.
	const tellUnchanged = async () => {
		waiting = true;
		const same = new Set(computeds);
		const stops = computeds.map((computed) => {
			const [graphNodeId = '', ...path] = computed;
			return graph.subscribe({ id: 'hands-back', graphNodeId, path, run: () => void same.delete(computed) });
		});
		await graph.settleWriteObservers?.();
		for (let flush; (flush = graph.pendingFlush?.()); ) await flush;
		for (const stop of stops) stop();
		waiting = false;
		for (const [graphNodeId = '', ...path] of same) graph.changed!({ graphNodeId, path });
	};
	const watched = marklessWatchedGraph(graph, (write, { graphNodeId, path = [] }) => {
		if (!states.includes(graphNodeId)) return write();
		const before = graph.read(graphNodeId, path);
		const result = write();
		if (Object.is(before, graph.read(graphNodeId, path))) graph.changed!({ graphNodeId, path });
		if (computeds.length > 0 && !waiting) void tellUnchanged();
		return result;
	});
	return { ...context, graph: watched };
}
