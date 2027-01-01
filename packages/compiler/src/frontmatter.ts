// The one reader of the details at the top of a Markdown file, for the build and for the type check.
import { type Document, isMap, isScalar, parseDocument } from 'yaml';

export type FrontmatterProblem = {
	readonly message: string;
	/** Offsets in the file. */
	readonly start: number;
	readonly end: number;
};

export type FrontmatterValue =
	| string
	| number
	| boolean
	| null
	| readonly FrontmatterValue[]
	| FrontmatterValues;

export type FrontmatterValues = { readonly [name: string]: FrontmatterValue };

export type Frontmatter = {
	/** Where the YAML between the two `---` lines starts and ends in the file. */
	readonly start: number;
	readonly end: number;
	/** Where the text below the closing `---` line starts. */
	readonly bodyStart: number;
	/** Each node's `range` counts from `start`. */
	readonly document: Document.Parsed;
	/** As far as they could be read when there is a problem. */
	readonly values: FrontmatterValues;
	readonly problem?: FrontmatterProblem;
};

const OPENING = /^\uFEFF?---[ \t]*(?:\r?\n|$)/;
const CLOSING = /^---[ \t]*(?:\r?\n|$)/m;

/** Undefined for a file that does not start with a `---` line. */
export function readFrontmatter(source: string): Frontmatter | undefined {
	const opening = OPENING.exec(source)?.[0];
	if (opening === undefined) return undefined;
	const start = opening.length;
	const closing = CLOSING.exec(source.slice(start));
	const end = closing ? start + closing.index : source.length;
	const document = parseDocument(source.slice(start, end), { prettyErrors: false });
	const problem = closing
		? problemIn(document, start)
		: {
				message: 'The details start with `---` and need a second `---` line after them.',
				start: opening.startsWith('\uFEFF') ? 1 : 0,
				end: opening.trimEnd().length,
			};
	return {
		start,
		end,
		bodyStart: closing ? end + closing[0].length : end,
		document,
		values: valuesOf(document),
		...(problem ? { problem } : {}),
	};
}

function problemIn(document: Document.Parsed, start: number): FrontmatterProblem | undefined {
	const [error] = document.errors;
	if (error) return { message: error.message, start: start + error.pos[0], end: start + error.pos[1] };
	const { contents } = document;
	if (isEmpty(document) || !contents) return undefined;
	if (isMap(contents)) return undefined;
	return {
		message: 'The details are written as `name: value`, one on each line.',
		start: start + contents.range[0],
		end: start + contents.range[1],
	};
}

function isEmpty({ contents }: Document.Parsed): boolean {
	return !contents || (isScalar(contents) && contents.value === null && !contents.source);
}

function valuesOf(document: Document.Parsed): FrontmatterValues {
	if (!isMap(document.contents)) return {};
	try {
		return document.toJS();
	} catch {
		// A half-typed `*name` points at nothing yet.
		return {};
	}
}
