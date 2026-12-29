import type { ProtocolViewPayload } from '@markless/serializer';
import type { SemanticComponentEdge, SemanticMarkupChunk, SemanticMarkupSlot } from '../../artifacts.ts';
import type { DrawnRowArms } from '@markless/web/fns/row-arm-mint';
import { LISTLESS } from '../row-chunk-plan.ts';

/**
 * Where a chunk a row draws by itself stands: the instance path, within its row, of the innermost component it is
 * written into ('' for none), then every placement it is written into, innermost first.
 */
export type RowSurroundings = readonly [writtenInto: string, ...edgeIds: string[]];

/** The surroundings of every chunk of one component that a row, or a block in it, is drawn from by itself. */
export function rowSurroundings(input: {
	readonly chunks: ReadonlyArray<SemanticMarkupChunk>;
	readonly keyedRepeats: ProtocolViewPayload['keyedRepeats'];
	readonly edges: ReadonlyArray<SemanticComponentEdge>;
	/** Whether what is written into the placement can belong to a widget it starts. */
	readonly startsWidget: (edge: SemanticComponentEdge) => boolean;
	readonly givesOwnId: (edge: SemanticComponentEdge) => boolean;
	readonly instanceSegment: (edge: SemanticComponentEdge) => string;
}): Readonly<Record<string, RowSurroundings>> | undefined {
	const holderOf = new Map<string, { readonly chunkId: string; readonly edge?: SemanticComponentEdge }>();
	for (const chunk of input.chunks) {
		// A listless copy holds what its original does, and nothing holds the copy.
		if (chunk.id !== authored(chunk.id)) continue;
		for (const slot of chunk.slots) {
			const edge =
				slot.kind === 'child-component'
					? input.edges.find((candidate) => candidate.id === slot.componentEdgeId)
					: undefined;
			for (const nested of nestedChunkIds(slot)) holderOf.set(nested, { chunkId: chunk.id, ...(edge && { edge }) });
		}
	}
	const givesOwnIds = input.edges.some(input.givesOwnId);
	const found: Record<string, RowSurroundings> = {};
	const note = (drawnId: string, rowChunkId?: string) => {
		const around: SemanticComponentEdge[] = [];
		let inRow: SemanticComponentEdge | undefined;
		let passedRow = rowChunkId === undefined;
		for (let id = authored(drawnId); holderOf.has(id); ) {
			passedRow ||= id === rowChunkId;
			const holder = holderOf.get(id)!;
			if (holder.edge) {
				around.push(holder.edge);
				if (!passedRow) inRow ??= holder.edge;
			}
			id = holder.chunkId;
		}
		// Without a widget or an id of its own around it, a part reads all it needs from the page.
		if (around.length === 0 || !(givesOwnIds || around.some(input.startsWidget))) return;
		found[drawnId] = [inRow ? input.instanceSegment(inRow) : '', ...around.map(({ id }) => id)];
	};
	for (const repeat of input.keyedRepeats ?? []) {
		const rowChunkId = repeat.rowComponent?.rowChunkId;
		if (!rowChunkId && givesOwnIds) {
			// A row that is one component is drawn from its placement, and needs to know no more than whose ids are around it.
			const holder = input.chunks.find((chunk) =>
				chunk.slots.some((slot) => slot.kind === 'child-component' && slot.componentEdgeId === repeat.rowComponent?.componentEdgeId),
			);
			if (holder) note(holder.id);
		}
		if (!rowChunkId || !input.chunks.some((chunk) => chunk.id === authored(rowChunkId))) continue;
		note(rowChunkId);
		for (const branch of (repeat.rowTemplate?.branchSlots ?? []) as ReadonlyArray<DrawnRowArms>)
			for (const arm of branch.drawnArms ?? []) note(arm, authored(rowChunkId));
	}
	return Object.keys(found).length > 0 ? found : undefined;
}

const authored = (chunkId: string): string =>
	chunkId.endsWith(LISTLESS) ? chunkId.slice(0, -LISTLESS.length) : chunkId;

export function nestedChunkIds(slot: SemanticMarkupSlot): ReadonlyArray<string> {
	const ids: ReadonlyArray<string | undefined> =
		slot.kind === 'branch'
			? slot.armTemplateIds
			: slot.kind === 'repeat'
				? [slot.rowTemplateId, slot.emptyTemplateId]
				: slot.kind === 'async'
					? Object.values(slot.armTemplateIds)
					: slot.kind === 'dynamic-host'
						? [slot.childChunkId]
						: slot.kind === 'child-component'
							? [slot.projectionChunkId]
							: [];
	return ids.filter((id) => id !== undefined);
}
