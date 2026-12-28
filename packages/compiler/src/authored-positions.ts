/**
 * Where authored code stands in emitted code, for the source maps development serves.
 *
 * The server module is assembled as text, so authored code spliced into it is put between two comments that say
 * where it was written. They come out again before the module is served, and what they said becomes its source map.
 */

/** Compiled text, and which stretches of it were written where. */
export type AuthoredPositions = {
	readonly code: string;
	/** In order and never overlapping. */
	readonly origins: ReadonlyArray<AuthoredOrigin>;
};

export type AuthoredOrigin = {
	/** Where the stretch starts and ends in the compiled text. */
	readonly from: number;
	readonly to: number;
	/** Where it was written: its own start when copied as it is, else one place all of it stands for. */
	readonly start: number;
	readonly copied: boolean;
};

export const movedOrigin = (origin: AuthoredOrigin, by: number): AuthoredOrigin => ({
	...origin,
	from: origin.from + by,
	to: origin.to + by,
});

export type AuthoredSourceMap = {
	readonly version: 3;
	readonly sources: string[];
	readonly sourcesContent: string[];
	readonly names: string[];
	readonly mappings: string;
};

const MARK = /\/\*@markless(?::(at|for):(\d+))?\*\//g;

/** Marks text as written at `start`. Text that is not what stands there is returned unmarked, never given a wrong place. */
export function markAuthored(text: string, start: number | undefined, source: string): string {
	const length = copiedLength(text, start, source);
	return length === 0
		? text
		: `/*@markless:at:${start}*/${text.slice(0, length)}/*@markless*/${text.slice(length)}`;
}

/** The marked spelling of texts that are not one authored stretch, by the text, and by where it is asked for and the text. */
export type AuthoredTexts = Record<string, string>;

/** Remembers how `text` is marked. The first place a text is written wins where only the text is known. */
export function rememberAuthored(texts: AuthoredTexts, text: string, start: number, marked: string): void {
	texts[text] ??= marked;
	texts[`${start}:${text}`] ??= marked;
}

/** `text` with its marks: what stands at `start`, else as it was put together from authored pieces. */
export function placeAuthored(
	texts: AuthoredTexts | undefined,
	text: string,
	start: number | undefined,
	source: string,
): string {
	if (!texts) return text;
	const marked = markAuthored(text, start, source);
	return marked !== text ? marked : (texts[`${start}:${text}`] ?? texts[text] ?? text);
}

/** How much of `text` is what stands at `start`: all of it, all but a semicolon the author left out, or none. */
function copiedLength(text: string, start: number | undefined, source: string): number {
	if (start === undefined) return 0;
	if (source.startsWith(text, start)) return text.length;
	return text.endsWith(';') && source.startsWith(text.slice(0, -1), start) ? text.length - 1 : 0;
}

/** Marks generated text as standing for what is written at `start`; authored text inside keeps its own places. */
export function markGenerated(text: string, start: number | undefined): string {
	return start === undefined || text === '' ? text : `/*@markless:for:${start}*/${text}/*@markless*/`;
}

/** Takes the marks out of emitted text. */
export function takeAuthoredMarks(text: string): AuthoredPositions {
	const origins: AuthoredOrigin[] = [];
	const open: Array<{ readonly start: number; readonly copied: boolean }> = [];
	let code = '';
	let read = 0;
	const append = (until: number) => {
		const from = code.length;
		code += text.slice(read, until);
		const mark = open.at(-1);
		if (!mark || code.length === from) return;
		origins.push({ from, to: code.length, ...mark });
		// What follows a mark inside this one continues behind it only when this one stands for a single place.
		if (mark.copied) open[open.length - 1] = { start: mark.start + code.length - from, copied: true };
	};
	for (const mark of text.matchAll(MARK)) {
		append(mark.index);
		read = mark.index + mark[0].length;
		if (mark[2] === undefined) open.pop();
		else open.push({ start: Number(mark[2]), copied: mark[1] === 'at' });
	}
	append(text.length);
	return { code, origins };
}

/** Where the pieces of a text that joins authored pieces with newlines were written; a piece the text left out is passed over. */
export function joinedOrigins(
	joined: string,
	pieces: ReadonlyArray<{ readonly text: string; readonly start?: number }>,
	source: string,
): AuthoredOrigin[] {
	const origins: AuthoredOrigin[] = [];
	let from = 0;
	for (const { text, start } of pieces) {
		if (!joined.startsWith(text, from)) continue;
		const length = copiedLength(text, start, source);
		if (length > 0) origins.push({ from, to: from + length, start: start!, copied: true });
		from += text.length + 1;
	}
	return origins;
}

/** Printed code before its places are worked out: few modules are ever asked for them. */
export type PrintedPositions = {
	/** The printer's map to `from`. */
	readonly mappings: string;
	readonly from: AuthoredPositions;
	/** The length of what stands above the printed code. */
	readonly above: number;
};

/** The places of `code`, which ends in what was printed. */
export function printedOrigins(code: string, { mappings, from, above }: PrintedPositions): AuthoredOrigin[] {
	const lines = lineStarts(code.slice(above));
	const fromLines = lineStarts(from.code);
	const places = decodeMappings(mappings).flatMap((segments, line) =>
		segments.map((segment) => ({
			at: above + lines[line]! + segment.column,
			start: authoredOffset(from.origins, fromLines, segment),
		})),
	);
	return places.flatMap(({ at, start }, index) =>
		start === undefined
			? []
			: [{ from: at, to: places[index + 1]?.at ?? code.length, start, copied: false }],
	);
}

/**
 * Carries a map of printed code to compiled text on to the authored file. Code of no known place is said to have
 * none unless `otherwise` gives one, so a reader never takes the last known place for its own.
 */
export function mapToAuthored(input: {
	readonly mappings: string;
	readonly positions: AuthoredPositions;
	readonly filename: string;
	readonly source: string;
	/** Lines put above the printed code since it was mapped. */
	readonly linesAbove?: number;
	/** What code of no known place stands for. */
	readonly otherwise?: number;
}): AuthoredSourceMap {
	const compiledLines = lineStarts(input.positions.code);
	const authoredLines = lineStarts(input.source);
	let writtenLine = 0;
	let writtenColumn = 0;
	const lines = decodeMappings(input.mappings).map((segments) => {
		let text = '';
		let column = 0;
		// The first segment of a line is never left out: a line starts with no place of its own.
		let last: number | undefined = -1;
		for (const segment of segments) {
			const offset = authoredOffset(input.positions.origins, compiledLines, segment) ?? input.otherwise;
			if (offset === last) continue;
			last = offset;
			text += (text && ',') + encode(segment.column - column);
			column = segment.column;
			if (offset === undefined) continue;
			const line = lineOf(authoredLines, offset);
			const lineColumn = offset - authoredLines[line]!;
			text += 'A' + encode(line - writtenLine) + encode(lineColumn - writtenColumn);
			writtenLine = line;
			writtenColumn = lineColumn;
		}
		return text;
	});
	return {
		version: 3,
		sources: [input.filename],
		sourcesContent: [input.source],
		names: [],
		mappings: ';'.repeat(input.linesAbove ?? 0) + lines.join(';'),
	};
}

/** Where a place in mapped code was written; both count lines and columns from 1, as a stack does. */
export function authoredLine(
	mappings: string,
	line: number,
	column: number,
): { readonly line: number; readonly column: number } | undefined {
	const segment = decodeMappings(mappings)[line - 1]?.findLast((candidate) => candidate.column < column);
	return segment && segment.fromLine >= 0
		? { line: segment.fromLine + 1, column: segment.fromColumn + 1 }
		: undefined;
}

type MappedSegment = {
	readonly column: number;
	/** -1 for code said to come from nowhere. */
	readonly fromLine: number;
	readonly fromColumn: number;
};

const COMMA = 44;
const SEMICOLON = 59;

/** The segments of each line. Every map read here has one source. */
function decodeMappings(mappings: string): MappedSegment[][] {
	const lines: MappedSegment[][] = [];
	let segments: MappedSegment[] = [];
	let fromLine = 0;
	let fromColumn = 0;
	let column = 0;
	let field = 0;
	let value = 0;
	let shift = 0;
	for (let at = 0; at <= mappings.length; at++) {
		const code = at < mappings.length ? mappings.charCodeAt(at) : SEMICOLON;
		if (code === COMMA || code === SEMICOLON) {
			if (field > 0)
				segments.push(
					field > 3 ? { column, fromLine, fromColumn } : { column, fromLine: -1, fromColumn: -1 },
				);
			field = 0;
			if (code === COMMA) continue;
			lines.push(segments);
			segments = [];
			column = 0;
			continue;
		}
		const bits = DIGIT_VALUES[code]!;
		value |= (bits & 31) << shift;
		shift += 5;
		if (bits & 32) continue;
		const change = value & 1 ? -(value >>> 1) : value >>> 1;
		if (field === 0) column += change;
		else if (field === 2) fromLine += change;
		else if (field === 3) fromColumn += change;
		field++;
		value = 0;
		shift = 0;
	}
	return lines;
}

function authoredOffset(
	origins: ReadonlyArray<AuthoredOrigin>,
	lines: ReadonlyArray<number>,
	{ fromLine, fromColumn }: MappedSegment,
): number | undefined {
	if (fromLine < 0) return undefined;
	const offset = lines[fromLine]! + fromColumn;
	const origin = origins[lastAtMost(origins.length, (index) => origins[index]!.from <= offset)];
	if (!origin || offset >= origin.to) return undefined;
	return origin.copied ? origin.start + offset - origin.from : origin.start;
}

function lineStarts(text: string): number[] {
	const starts = [0];
	for (let at = text.indexOf('\n'); at !== -1; at = text.indexOf('\n', at + 1)) starts.push(at + 1);
	return starts;
}

function lineOf(starts: ReadonlyArray<number>, offset: number): number {
	return lastAtMost(starts.length, (index) => starts[index]! <= offset);
}

/** The last index `holds` is true for, where it is true for every one before it; -1 for none. */
function lastAtMost(length: number, holds: (index: number) => boolean): number {
	let low = 0;
	let high = length;
	while (low < high) {
		const middle = (low + high) >> 1;
		if (holds(middle)) low = middle + 1;
		else high = middle;
	}
	return low - 1;
}

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const DIGIT_VALUES = new Uint8Array(128);
for (let value = 0; value < DIGITS.length; value++) DIGIT_VALUES[DIGITS.charCodeAt(value)] = value;

function encode(value: number): string {
	let rest = value < 0 ? (-value << 1) | 1 : value << 1;
	let text = '';
	do {
		const bits = rest & 31;
		rest >>>= 5;
		text += DIGITS[rest > 0 ? bits | 32 : bits];
	} while (rest > 0);
	return text;
}
