import type { ProtocolViewPayload } from '@markless/serializer';
import type { RepeatRowComponentInput } from '../prerender/row-component-render.ts';

type ProjectedView = NonNullable<RepeatRowComponentInput['projectedView']>;
type EdgeRecord = { readonly hostNodeId: string; readonly componentEdgeId?: string; readonly forwarded?: true };

/**
 * A list's owner files the records for the element a row's component spreads its props onto by the edge it placed that
 * component through. This row's are marked as such, and their elements join the ones the row projects.
 */
export function marklessRowSpreads(
	view: ProtocolViewPayload,
	chunks: Parameters<ProjectedView>[1],
	chunkId: string | undefined,
	structure: Parameters<ProjectedView>[3],
	idPrefix: string,
	{ componentEdgeId, rowChunkId, projectedView }: RepeatRowComponentInput,
): ReturnType<ProjectedView> {
	const edges = new Set<unknown>([componentEdgeId]),
		spreadOnto: string[] = [],
		chunkOf = (id: string | undefined) => chunks.find((chunk) => chunk.id === id);
	const visit = (from: string | undefined): void => {
		for (const slot of chunkOf(from)?.slots ?? []) {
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
			spreadOnto.push(record.hostNodeId);
			return [{ ...record, forwarded: true } as R];
		});
	const filed = {
		...view,
		locators: own(view.locators),
		events: own(view.events),
		domUpdates: own(view.domUpdates),
		behaviors: own(view.behaviors),
		elementHandles: own(view.elementHandles),
	};
	const row = chunkOf(chunkId);
	// The row's own elements are wired as row events, so only a projected chunk's count.
	const hosts = [
		...((chunkId !== rowChunkId && row?.hosts) || []),
		...spreadOnto.map((hostNodeId) => ({ hostNodeId, tagName: '', coordinate: { kind: 'child-index' as const, path: [] } })),
	];
	const reached = { ...chunks[0]!, id: 'spread', hosts, slots: row?.slots ?? [] };
	return projectedView?.(filed, [...chunks, reached], reached.id, structure, idPrefix);
}
