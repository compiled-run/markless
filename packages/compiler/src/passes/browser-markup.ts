import type { SemanticMarkupChunk } from '../artifacts.ts';
import { escapeHtml } from '../ast/tsrx.ts';

export function servedChunk<Chunk extends SemanticMarkupChunk>(
	chunk: Chunk,
): Omit<Chunk, 'noscriptContents'> {
	const { noscriptContents: _noscriptContents, ...served } = withoutOwnIds(chunk);
	return served;
}

/** The browser reads an element's own id off its compiled reader or its widget's roster, never off the markup. */
function withoutOwnIds<Chunk extends SemanticMarkupChunk>(chunk: Chunk): Chunk {
	const slots = chunk.slots.map((slot) => {
		if (slot.kind !== 'attribute' || slot.residue.kind !== 'element-handle-id' || !slot.residue.ownId)
			return slot;
		const { ownId: _ownId, ...residue } = slot.residue;
		return { ...slot, residue };
	});
	return slots.some((slot, index) => slot !== chunk.slots[index]) ? { ...chunk, slots } : chunk;
}

// The browser parses markup in a detached <template>, where scripting is off and a <noscript>'s content would become elements the served page never had.
export function browserChunk<Chunk extends SemanticMarkupChunk>(
	chunk: Chunk,
): Omit<Chunk, 'noscriptContents'> {
	if (!chunk.noscriptContents) return servedChunk(chunk);
	const statics = [...chunk.statics];
	for (const { staticIndex, start, end } of chunk.noscriptContents.toReversed()) {
		const text = statics[staticIndex]!;
		statics[staticIndex] =
			text.slice(0, start) + escapeHtml(text.slice(start, end)) + text.slice(end);
	}
	return { ...servedChunk(chunk), statics };
}
