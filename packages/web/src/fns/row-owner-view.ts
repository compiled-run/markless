import type { ProtocolViewPayload } from '@markless/serializer';
import type { PrerenderRenderData } from '../prerender/evaluator.ts';
import type { SsrDataStructure } from '../ssr-data/renderer.ts';
import { marklessSsrRowQualifiedView } from './row-qualified-view.ts';

/** The records a list's owner keeps for elements inside a row a component renders, filed for that row. */
export function marklessRowOwnerView(
	view: ProtocolViewPayload,
	chunks: ReadonlyArray<PrerenderRenderData['chunks'][number]>,
	chunkId: string | undefined,
	row: { readonly rowChunkId?: string; readonly componentEdgeId?: string },
	structure: SsrDataStructure,
	idPrefix: string,
): ProtocolViewPayload | undefined {
	const records = ownerProjectionView(view, projectedOwners(chunks, chunkId, row));
	return records.locators.length ? marklessSsrRowQualifiedView(structure, records, idPrefix) : undefined;
}

// The owner's own elements a row projects, down through the parts it projects into; the row's own are wired as row events.
// And the edges it places its components through: the owner also files records for what those spread their props onto.
function projectedOwners(
	chunks: ReadonlyArray<PrerenderRenderData['chunks'][number]>,
	fromChunkId: string | undefined,
	{ rowChunkId, componentEdgeId }: { readonly rowChunkId?: string; readonly componentEdgeId?: string },
): ProjectedOwners {
	const hosts = new Set<string>(),
		edges = new Set<unknown>([componentEdgeId]);
	const visit = (chunkId: string): void => {
		const chunk = chunks.find((candidate) => candidate.id === chunkId);
		if (!chunk) return;
		if (chunkId !== rowChunkId) for (const host of chunk.hosts) hosts.add(host.hostNodeId);
		for (const slot of chunk.slots) {
			if (slot.kind !== 'child-component') continue;
			edges.add(slot.componentEdgeId);
			if (slot.projectionChunkId) visit(slot.projectionChunkId);
		}
	};
	if (fromChunkId) visit(fromChunkId);
	return { hosts, edges };
}

type ProjectedOwners = { readonly hosts: ReadonlySet<string>; readonly edges: ReadonlySet<unknown> };

// The owner's records for those elements; composition files one copy per row that rendered them.
function ownerProjectionView(
	view: ProtocolViewPayload,
	{ hosts, edges }: ProjectedOwners,
): ProtocolViewPayload {
	const own = <R extends { readonly hostNodeId: string; readonly componentEdgeId?: string; readonly forwarded?: true }>(
		records: ReadonlyArray<R>,
	): R[] =>
		records.flatMap(({ componentEdgeId, ...record }) =>
			componentEdgeId === undefined
				? hosts.has(record.hostNodeId)
					? [record as R]
					: []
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
		asyncBoundaries: [],
		keyedRepeats: [],
		branches: [],
	};
}
