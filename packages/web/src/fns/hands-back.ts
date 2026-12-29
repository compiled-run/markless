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
	let telling = false;
	let running = true;
	// A write made after the callback returned may answer older text than the component holds by then.
	queueMicrotask(() => (running = false));
	const watched = marklessWatchedGraph(graph, (write, { graphNodeId, path = [] }) => {
		if (!running || !states.includes(graphNodeId)) return write();
		const before = graph.read(graphNodeId, path);
		const result = write();
		if (Object.is(before, graph.read(graphNodeId, path))) graph.changed!({ graphNodeId, path });
		if (computeds.length > 0 && !telling) {
			telling = true;
			void marklessTellUnchanged(graph, computeds);
		}
		return result;
	});
	return { ...context, graph: watched };
}

type ToldGraph = Pick<ReadingGraph, 'subscribe' | 'settleWriteObservers'> & {
	pendingFlush?(): Promise<unknown> | undefined;
	changed?(change: { graphNodeId: string; path: ReadonlyArray<string> }): unknown;
};

/** A computed over what was written can come out the same whatever that was, and then tells nothing that follows it. */
export async function marklessTellUnchanged(graph: ToldGraph, computeds: ReadonlyArray<ReadonlyArray<string>>): Promise<void> {
	const same = new Set(computeds);
	const stops = computeds.map((computed) => {
		const [graphNodeId = '', ...path] = computed;
		return graph.subscribe({ id: 'hands-back', graphNodeId, path, run: () => void same.delete(computed) });
	});
	try {
		await graph.settleWriteObservers?.();
		for (let flush; (flush = graph.pendingFlush?.()); ) await flush;
	} catch {
		// The callback's dispatcher waits for the same pass and reports it.
		return;
	} finally {
		for (const stop of stops) stop();
	}
	for (const [graphNodeId = '', ...path] of same) graph.changed!({ graphNodeId, path });
}
