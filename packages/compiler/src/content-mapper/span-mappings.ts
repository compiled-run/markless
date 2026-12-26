import { isIdentifierChar, isIdentifierName } from '@markless/yuku/yuku/utils';
import type { MarklessCodeMapping, MarklessMappingData } from '../type-service.ts';
import { SpanFeature, SpanKind, type SpanMapping } from './protocol.ts';

type Span = {
	generatedStart: number;
	generatedEnd: number;
	originalStart: number;
	originalEnd: number;
	readonly kind: SpanKind;
	readonly features: number;
};

function featuresOf(data: MarklessMappingData): number {
	let features = 0;
	if (data.semantic)
		features |=
			SpanFeature.Hover |
			SpanFeature.SignatureHelp |
			SpanFeature.InlayHints |
			SpanFeature.SemanticTokens;
	if (data.completion) features |= SpanFeature.Completion | SpanFeature.AutoInsert;
	if (data.navigation)
		features |=
			SpanFeature.Definition |
			SpanFeature.TypeDefinition |
			SpanFeature.Implementation |
			SpanFeature.References |
			SpanFeature.DocumentHighlights |
			SpanFeature.Rename |
			SpanFeature.CallHierarchy |
			SpanFeature.CodeActions |
			SpanFeature.LinkedEditing;
	if (data.structure)
		features |=
			SpanFeature.FoldingRanges |
			SpanFeature.SelectionRanges |
			SpanFeature.DocumentSymbols |
			SpanFeature.CodeLens;
	if (data.format) features |= SpanFeature.Formatting;
	return features;
}

/**
 * The compiler's mappings as the ordered spans TypeScript takes, which may not overlap in the
 * generated text. Where two do, identical text wins, then the shorter one.
 */
export function toSpanMappings(
	mappings: readonly MarklessCodeMapping[],
	generated: string,
	original: string,
): SpanMapping[] {
	const candidates: Span[] = [];
	for (const mapping of mappings) {
		const features = featuresOf(mapping.data);
		for (const [index, originalStart] of mapping.sourceOffsets.entries()) {
			const generatedStart = mapping.generatedOffsets[index]!;
			const originalEnd = originalStart + mapping.lengths[index]!;
			const generatedEnd = generatedStart + mapping.generatedLengths[index]!;
			if (originalEnd <= originalStart || generatedEnd <= generatedStart) continue;
			const originalText = original.slice(originalStart, originalEnd);
			const generatedText = generated.slice(generatedStart, generatedEnd);
			const kind =
				originalText === generatedText
					? SpanKind.Verbatim
					: isIdentifierName(generatedText) && isAuthoredName(originalText)
						? SpanKind.Alias
						: SpanKind.Atom;
			// The compiler anchors new imports to the file's first character, part of a word TypeScript would take for a name.
			if (kind !== SpanKind.Verbatim && cutsWord(original, originalStart, originalEnd))
				continue;
			candidates.push({
				generatedStart,
				generatedEnd,
				originalStart,
				originalEnd,
				kind,
				features,
			});
		}
	}
	candidates.sort(
		(left, right) =>
			Number(left.kind !== SpanKind.Verbatim) - Number(right.kind !== SpanKind.Verbatim) ||
			left.generatedEnd - left.generatedStart - (right.generatedEnd - right.generatedStart) ||
			left.generatedStart - right.generatedStart ||
			left.originalStart - right.originalStart,
	);
	return extendOverWhitespace(
		joinVerbatim(withoutOverlaps(candidates), generated, original),
		generated,
		original,
	).map((span) => [
		span.generatedStart,
		span.generatedEnd - span.generatedStart,
		span.originalStart,
		span.originalEnd - span.originalStart,
		span.kind,
		span.features,
	]);
}

/** A name as written, a construct's `@` included. */
const isAuthoredName = (text: string): boolean =>
	isIdentifierName(text.startsWith('@') ? text.slice(1) : text);

function cutsWord(text: string, start: number, end: number): boolean {
	const joins = (offset: number) =>
		[offset - 1, offset].every((index) => isIdentifierChar(text.codePointAt(index) ?? 0));
	return joins(start) || joins(end);
}

/** Each span that overlaps none before it in the list, in the order of the generated text. */
function withoutOverlaps(candidates: readonly Span[]): Span[] {
	const kept: Span[] = [];
	for (const candidate of candidates) {
		let low = 0;
		let high = kept.length;
		while (low < high) {
			const middle = (low + high) >>> 1;
			if (kept[middle]!.generatedStart < candidate.generatedStart) low = middle + 1;
			else high = middle;
		}
		const next = kept[low];
		const previous = kept[low - 1];
		if (next && next.generatedStart < candidate.generatedEnd) continue;
		if (previous && previous.generatedEnd > candidate.generatedStart) continue;
		kept.splice(low, 0, candidate);
	}
	return kept;
}

/** TypeScript drops an edit that crosses two spans, so neighbours with the same text between them become one. */
function joinVerbatim(spans: readonly Span[], generated: string, original: string): Span[] {
	const joined: Span[] = [];
	for (const span of spans) {
		const previous = joined.at(-1);
		if (
			previous?.kind === SpanKind.Verbatim &&
			span.kind === SpanKind.Verbatim &&
			previous.features === span.features &&
			span.originalStart >= previous.originalEnd &&
			generated.slice(previous.generatedEnd, span.generatedStart) ===
				original.slice(previous.originalEnd, span.originalStart)
		) {
			previous.generatedEnd = span.generatedEnd;
			previous.originalEnd = span.originalEnd;
		} else joined.push(span);
	}
	return joined;
}

const WHITESPACE = new Set([' ', '\t', '\r', '\n']);

/** An edit such as Organize Imports ends at the start of the next line, which has to be inside a span too. */
function extendOverWhitespace(spans: Span[], generated: string, original: string): Span[] {
	for (const [index, span] of spans.entries()) {
		if (span.kind !== SpanKind.Verbatim) continue;
		const next = spans[index + 1];
		const generatedLimit = next?.generatedStart ?? generated.length;
		const originalLimit = next?.originalStart ?? original.length;
		while (
			span.generatedEnd < generatedLimit &&
			span.originalEnd < originalLimit &&
			WHITESPACE.has(generated[span.generatedEnd]!) &&
			generated[span.generatedEnd] === original[span.originalEnd]
		) {
			span.generatedEnd++;
			span.originalEnd++;
		}
	}
	return spans;
}
