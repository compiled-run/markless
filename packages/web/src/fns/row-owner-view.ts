import type { ProtocolViewPayload } from '@markless/serializer';
import type { PrerenderRenderData } from '../prerender/evaluator.ts';

// The owner's own elements a row projects, down through the parts it projects into; the row's own are wired as row events.
export function projectionHostIds(
	chunks: ReadonlyArray<PrerenderRenderData['chunks'][number]>,
	fromChunkId: string | undefined,
	rowChunkId: string | undefined,
): Set<string> {
	const hosts = new Set<string>();
	const visit = (chunkId: string | undefined): void => {
		const chunk = chunks.find((candidate) => candidate.id === chunkId);
		if (!chunk) return;
		if (chunkId !== rowChunkId) for (const host of chunk.hosts) hosts.add(host.hostNodeId);
		for (const slot of chunk.slots)
			if (slot.kind === 'child-component' && slot.projectionChunkId) visit(slot.projectionChunkId);
	};
	visit(fromChunkId);
	return hosts;
}

// The owner's records for those elements; composition files one copy per row that rendered them.
export function ownerProjectionView(
	view: ProtocolViewPayload,
	hosts: ReadonlySet<string>,
): ProtocolViewPayload {
	const own = <R extends { readonly hostNodeId: string }>(records: ReadonlyArray<R>): R[] =>
		records.flatMap((record) => (hosts.has(record.hostNodeId) ? [{ ...record }] : []));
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
