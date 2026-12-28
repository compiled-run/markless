import type { PrerenderDataDefinition, PrerenderDataSurface } from './evaluator.ts';

/** The projections of one component a chunk stands in, innermost first. */
export function projectionsAround(
	surface: PrerenderDataSurface,
	definition: PrerenderDataDefinition,
	chunkId: string,
): Array<{ readonly componentEdgeId: string; readonly projectionChunkId: string; readonly symbolPrefix: string }> {
	const around: ReturnType<typeof projectionsAround> = [];
	const chunks = surface.renderData.chunks.filter((chunk) => chunk.componentName === definition.name);
	for (let inside: string | undefined = chunkId; inside; ) {
		let holder: string | undefined;
		for (const chunk of chunks)
			for (const slot of chunk.slots) {
				if (!nestedChunksOf(slot).includes(inside)) continue;
				holder = chunk.id;
				const edge =
					slot.kind === 'child-component' &&
					definition.edges?.find((candidate) => candidate.id === slot.componentEdgeId);
				if (edge)
					around.push({ componentEdgeId: edge.id, projectionChunkId: inside, symbolPrefix: edge.symbolPrefix });
			}
		inside = holder;
	}
	return around;
}

type ChunkSlot = PrerenderDataSurface['renderData']['chunks'][number]['slots'][number];

function nestedChunksOf(slot: ChunkSlot): ReadonlyArray<string | undefined> {
	if (slot.kind === 'branch') return slot.armTemplateIds;
	if (slot.kind === 'repeat') return [slot.rowTemplateId, slot.emptyTemplateId];
	if (slot.kind === 'async') return Object.values(slot.armTemplateIds);
	if (slot.kind === 'dynamic-host') return [slot.childChunkId];
	return slot.kind === 'child-component' ? [slot.projectionChunkId] : [];
}
