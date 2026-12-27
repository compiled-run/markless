import type { ProtocolViewPayload } from '@markless/serializer';
import type { PrerenderRenderData } from '../prerender/evaluator.ts';

type EdgeRecord = { readonly hostNodeId: string; readonly componentEdgeId?: string; readonly forwarded?: true };

/**
 * A list's owner files the records for the element a row's component spreads its props onto by the edge it placed
 * that component through. The owner's view with the records of this row's edges marked to be filed for the row.
 */
export function marklessRowSpreads(
	view: ProtocolViewPayload,
	chunks: ReadonlyArray<PrerenderRenderData['chunks'][number]>,
	fromChunkId: string | undefined,
	rowEdgeId: string | undefined,
): ProtocolViewPayload {
	const edges = new Set<unknown>([rowEdgeId]);
	const visit = (chunkId: string | undefined): void => {
		for (const slot of chunks.find((chunk) => chunk.id === chunkId)?.slots ?? []) {
			if (slot.kind !== 'child-component') continue;
			edges.add(slot.componentEdgeId);
			if (slot.projectionChunkId) visit(slot.projectionChunkId);
		}
	};
	visit(fromChunkId);
	const own = <R extends EdgeRecord>(records: ReadonlyArray<R>): R[] =>
		records.flatMap(({ componentEdgeId, ...record }) =>
			componentEdgeId === undefined
				? [record as R]
				: edges.has(componentEdgeId)
					? [{ ...record, forwarded: true } as R]
					: [],
		);
	return {
		...view,
		locators: own(view.locators),
		events: own(view.events),
		domUpdates: own(view.domUpdates),
		behaviors: own(view.behaviors),
		elementHandles: own(view.elementHandles),
	};
}
