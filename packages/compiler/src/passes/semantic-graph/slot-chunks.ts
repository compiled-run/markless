import type { SemanticMarkupSlot } from '../../artifacts.ts';

// The chunks a slot renders in the same component: arms, rows, projected children, an element's own content.
export function slotChunkIds(slot: SemanticMarkupSlot): ReadonlyArray<string> {
	if (slot.kind === 'child-component') return slot.projectionChunkId ? [slot.projectionChunkId] : [];
	if (slot.kind === 'branch') return slot.armTemplateIds;
	if (slot.kind === 'repeat') return [slot.rowTemplateId, ...(slot.emptyTemplateId ? [slot.emptyTemplateId] : [])];
	if (slot.kind === 'async') return Object.values(slot.armTemplateIds).flatMap((arm) => (arm ? [arm] : []));
	return slot.kind === 'dynamic-host' ? [slot.childChunkId] : [];
}
