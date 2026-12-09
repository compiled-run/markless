// Builds the overlay's frames and before/after blocks; only the dev transform imports it, so the router runtime never loads the parser.
import { sourceHighlights, type CompilerDiagnostic, type SourceSpan } from '@markless/compiler';
import { relative } from 'pathe';
import {
	createCompileErrorPayload,
	expandTabs,
	sourcePosition,
	type MarklessDevDiagnostic,
	type MarklessDevErrorPayload,
	type MarklessDevFixChoice,
	type MarklessDevFrame,
	type MarklessDevFrameLine,
} from './index.ts';

export type SourceEdit = NonNullable<
	NonNullable<CompilerDiagnostic['fix']>['choices']
>[number]['edits'][number];

const CONTEXT_LINES = 2;
const MOST_MARKED_LINES = 8;
// Generated and converted modules carry lines megabytes long; past this a line is cut.
const LONGEST_LINE = 400;

export function createDetailedCompileErrorPayload(input: {
	readonly filename: string;
	readonly source: string;
	readonly diagnostics: readonly CompilerDiagnostic[];
	readonly details: string;
	readonly root?: string;
	readonly readSource: (filename: string) => string | undefined;
	/** Dev server only: records a change it may later write and returns the id the browser sends back. */
	readonly issueFix?: (filename: string, source: string, edits: ReadonlyArray<SourceEdit>) => string;
}): MarklessDevErrorPayload {
	const payload = createCompileErrorPayload(input);
	const sources = new Map<string, string | undefined>([[input.filename, input.source]]);
	const read = (filename: string) => {
		if (!sources.has(filename)) sources.set(filename, input.readSource(filename));
		return sources.get(filename);
	};
	const shown = (filename: string) =>
		input.root && filename.startsWith(`${input.root}/`)
			? relative(input.root, filename)
			: filename;
	return {
		...payload,
		diagnostics: payload.diagnostics.map((described, index): MarklessDevDiagnostic => {
			const diagnostic = input.diagnostics[index]!;
			const frames: MarklessDevFrame[] = [];
			const fix = diagnostic.fix;
			const fixSource = fix && read(fix.span.filename);
			if (fix && fixSource !== undefined && fix.span.end > fix.span.start)
				frames.push(
					sourceFrame(fixSource, fix.span, 'Change this', shown(fix.span.filename)),
				);
			const primary = diagnostic.primarySpan;
			const primarySource = primary && read(primary.filename);
			if (primary && primarySource !== undefined)
				frames.push(
					sourceFrame(
						primarySource,
						primary,
						frames.length ? (fix?.primaryLabel ?? 'Noticed here') : 'Here',
						shown(primary.filename),
					),
				);
			const choices = fix?.choices?.flatMap((choice) => {
				const [first] = choice.edits;
				const source = first && read(first.filename);
				return source === undefined ||
					!choice.edits.every((edit) => edit.filename === first!.filename)
					? []
					: [
							{
								...fixChoice(source, choice.label, choice.edits, shown(first!.filename)),
								...(input.issueFix
									? { applyId: input.issueFix(first!.filename, source, choice.edits) }
									: {}),
							},
						];
			});
			return {
				...described,
				...(frames.length ? { frames } : {}),
				...(choices?.length || fix?.noEditReason
					? {
							fix: {
								...(choices?.length ? { choices } : {}),
								...(fix?.noEditReason ? { noEditReason: fix.noEditReason } : {}),
							},
						}
					: {}),
			};
		}),
	};
}

function sourceFrame(
	source: string,
	span: SourceSpan,
	label: string,
	path: string,
): MarklessDevFrame {
	const start = sourcePosition(source, span.start);
	const end = sourcePosition(source, Math.max(span.start, span.end));
	const lastMarked = Math.min(end.line, start.line + MOST_MARKED_LINES - 1);
	const lines = frameLines(
		source,
		Math.max(1, start.line - CONTEXT_LINES),
		lastMarked + CONTEXT_LINES,
		span.filename,
	);
	return {
		label,
		filename: span.filename,
		path,
		line: start.line,
		column: start.column,
		lines: lines.map((line) => {
			if (line.number < start.line || line.number > lastMarked) return line;
			if (line.number > start.line) return { ...line, inSpan: true as const };
			const raw = sourceLine(source, line.number);
			const from = expandedColumn(raw, start.column - 1);
			const to =
				line.number === end.line ? expandedColumn(raw, end.column - 1) : line.text.length;
			return { ...line, mark: [from, Math.max(from + 1, to)] as const };
		}),
	};
}

function fixChoice(
	source: string,
	label: string,
	edits: ReadonlyArray<SourceEdit>,
	path: string,
): MarklessDevFixChoice {
	const ordered = [...edits].sort((left, right) => left.start - right.start);
	let after = '';
	let from = 0;
	for (const edit of ordered) {
		after += source.slice(from, edit.start) + edit.text;
		from = edit.end;
	}
	after += source.slice(from);
	const first = sourcePosition(source, ordered[0]!.start).line;
	const last = sourcePosition(source, ordered.at(-1)!.end).line;
	const grown = after.split('\n').length - source.split('\n').length;
	return {
		label,
		path,
		before: frameLines(source, first, last, path),
		after: frameLines(after, first, last + grown, path),
	};
}

function frameLines(
	source: string,
	first: number,
	last: number,
	filename: string,
): MarklessDevFrameLine[] {
	const highlights = sourceHighlights(source, filename);
	const all = source.split('\n');
	const lines: MarklessDevFrameLine[] = [];
	let offset = all.slice(0, first - 1).reduce((total, line) => total + line.length + 1, 0);
	for (let number = first; number <= Math.min(last, all.length); number += 1) {
		const raw = all[number - 1]!;
		const lineEnd = offset + raw.length;
		const text = expandTabs(raw.length > LONGEST_LINE ? `${raw.slice(0, LONGEST_LINE)}…` : raw);
		const colours = highlights
			.filter((range) => range.end > offset && range.start < lineEnd)
			.map(
				(range) =>
					[
						expandedColumn(raw, Math.max(0, range.start - offset)),
						expandedColumn(raw, Math.min(raw.length, range.end - offset)),
						range.kind,
					] as const,
			)
			.filter(([from, to]) => to > from && from < text.length);
		lines.push({ number, text, ...(colours.length ? { colours } : {}) });
		offset = lineEnd + 1;
	}
	return lines;
}

function sourceLine(source: string, number: number): string {
	return source.split('\n')[number - 1] ?? '';
}

function expandedColumn(raw: string, column: number): number {
	return expandTabs(raw.slice(0, column)).length;
}
