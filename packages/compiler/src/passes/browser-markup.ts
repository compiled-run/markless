import type { SemanticMarkupChunk } from '../artifacts.ts';
import { escapeHtml } from '../ast/tsrx.ts';

export function servedChunk<Chunk extends SemanticMarkupChunk>(
	chunk: Chunk,
): Omit<Chunk, 'noscriptContents' | 'loneTextPaths'> {
	if (!chunk.noscriptContents && !chunk.loneTextPaths) return chunk;
	const { noscriptContents: _noscriptContents, loneTextPaths: _loneTextPaths, ...served } = chunk;
	return served;
}

// The browser parses markup in a detached <template>, where scripting is off and a <noscript>'s content would become elements the served page never had.
export function browserChunk<Chunk extends SemanticMarkupChunk>(
	chunk: Chunk,
): Omit<Chunk, 'noscriptContents' | 'loneTextPaths'> {
	if (!chunk.noscriptContents) return servedChunk(chunk);
	const statics = [...chunk.statics];
	for (const { staticIndex, start, end } of chunk.noscriptContents.toReversed()) {
		const text = statics[staticIndex]!;
		statics[staticIndex] =
			text.slice(0, start) + escapeHtml(text.slice(start, end)) + text.slice(end);
	}
	return { ...servedChunk(chunk), statics };
}
