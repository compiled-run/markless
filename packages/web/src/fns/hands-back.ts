import { marklessWatchedGraph, type WritingGraph } from './number-field.ts';

type ReadingGraph = WritingGraph & { read(graphNodeId: string, path?: ReadonlyArray<string>): unknown };

/**
 * The context of a callback prop that writes a state also handed to its component. The component may keep a copy of that
 * state, and has changed it by now: a write that leaves the state as it was still counts as a change, so the copy is made again.
 */
export function marklessHandsBack<Context extends { readonly graph?: object }>(
	context: Context,
	states: ReadonlyArray<string>,
	computeds: ReadonlyArray<string> = [],
): Context {
	const graph = context.graph as ReadingGraph | undefined;
	if (!graph) return context;
	const watched = marklessWatchedGraph(graph, (write, { graphNodeId, path = [] }) => {
		if (!states.includes(graphNodeId)) return write();
		const before = graph.read(graphNodeId, path);
		const result = write();
		if (Object.is(before, graph.read(graphNodeId, path))) graph.changed!({ graphNodeId, path });
		// A computed over it can come out the same whatever was written.
		for (const computed of computeds) graph.changed!({ graphNodeId: computed, path: [] });
		return result;
	});
	return { ...context, graph: watched };
}
