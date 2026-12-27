import type { ProtocolViewPayload } from '@markless/serializer';
import type { RepeatRowComponentInput } from '../prerender/row-component-render.ts';
import { ownerProjectionView, projectionHostIds } from './row-owner-view.ts';
import { marklessSsrRowQualifiedView } from './row-qualified-view.ts';

type EdgeRecord = { readonly hostNodeId: string; readonly componentEdgeId?: string; readonly forwarded?: true };

/**
 * The owner's records for the elements a row projects, and for those its components spread their props onto. The owner
 * files the latter by the edge it placed the component through.
 */
export const marklessRowSpreads: NonNullable<RepeatRowComponentInput['projectedView']> = (
	view,
	chunks,
	chunkId,
	structure,
	idPrefix,
	{ rowChunkId, componentEdgeId },
) => {
	const edges = new Set<unknown>([componentEdgeId]),
		hosts = projectionHostIds(chunks, chunkId, rowChunkId);
	const visit = (from: string | undefined): void => {
		for (const slot of chunks.find((chunk) => chunk.id === from)?.slots ?? []) {
			if (slot.kind !== 'child-component') continue;
			edges.add(slot.componentEdgeId);
			if (slot.projectionChunkId) visit(slot.projectionChunkId);
		}
	};
	visit(chunkId);
	const own = <R extends EdgeRecord>(records: ReadonlyArray<R>): R[] =>
		records.flatMap(({ componentEdgeId: edgeId, ...record }) => {
			if (edgeId === undefined) return [record as R];
			if (!edges.has(edgeId)) return [];
			hosts.add(record.hostNodeId);
			return [{ ...record, forwarded: true } as R];
		});
	const filed: ProtocolViewPayload = {
		...view,
		locators: own(view.locators),
		events: own(view.events),
		domUpdates: own(view.domUpdates),
		behaviors: own(view.behaviors),
		elementHandles: own(view.elementHandles),
	};
	return hosts.size ? marklessSsrRowQualifiedView(structure, ownerProjectionView(filed, hosts), idPrefix) : undefined;
};
