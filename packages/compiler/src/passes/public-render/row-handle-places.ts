import type {
	CompilerDiagnostic,
	SemanticGraphArtifact,
	SemanticMarkupChunk,
	SemanticMarkupSlot,
} from '../../artifacts.ts';
import { rowHandleInsideBlockDiagnostic } from '../semantic-graph/diagnostics.ts';

/** `el` bound in a @for row on an element that is not in the row's own markup, where the row's record has no place for it. */
export function collectRowHandlePlaceDiagnostics(
	graph: SemanticGraphArtifact,
): ReadonlyArray<CompilerDiagnostic> {
	const { chunks } = graph.markup;
	return graph.elementHandleBindings.flatMap((binding) => {
		if (!binding.rowOwner) return [];
		const holder = chunks.find((chunk) =>
			chunk.hosts.some((host) => host.hostNodeId === binding.hostNodeId),
		);
		if (!holder || holder.kind === 'repeat-row') return [];
		const block = chunks
			.flatMap((chunk) => chunk.slots)
			.find((slot) => chunksOf(slot).includes(holder.id));
		return [rowHandleInsideBlockDiagnostic(binding, blockLabel(block, holder, graph))];
	});
}

function chunksOf(slot: SemanticMarkupSlot): ReadonlyArray<string | undefined> {
	if (slot.kind === 'branch') return slot.armTemplateIds;
	if (slot.kind === 'async') return Object.values(slot.armTemplateIds);
	if (slot.kind === 'child-component') return [slot.projectionChunkId];
	if (slot.kind === 'dynamic-host') return [slot.childChunkId];
	return [];
}

function blockLabel(
	slot: SemanticMarkupSlot | undefined,
	holder: SemanticMarkupChunk,
	graph: SemanticGraphArtifact,
): string {
	if (slot?.kind === 'branch')
		return graph.branchSites.find((site) => site.id === slot.branchSiteId)?.kind === 'switch' ? '@switch' : '@if';
	if (slot?.kind === 'async' || holder.kind === 'async-arm') return '@try';
	if (slot?.kind === 'child-component') return `<${slot.childComponentName}>`;
	return 'block';
}
