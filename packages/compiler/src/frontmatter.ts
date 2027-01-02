// The one reader of the details at the top of a Markdown file, for the build and for the type check.
import { type Document, isAlias, isMap, isScalar, type Node, parseDocument, visit } from 'yaml';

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
	/** As far as they could be read when there is a problem; empty when a value is no text, number, list or group. */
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
	const wrongValue = valueProblem(document, start);
	// A value that holds itself has no end for whoever walks it, so none of the values leave.
	const { values, unreadable }: ReadValues = wrongValue ? { values: {} } : valuesOf(document);
	const problem = closing
		? (problemIn(document, start) ?? wrongValue ?? (unreadable === undefined ? undefined : { message: unreadable, start, end }))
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
		values,
		...(problem ? { problem } : {}),
	};
}

/** Where the file writes the name of a detail, as offsets in the file; undefined when it has no such detail. */
export function detailNamed(
	{ document, start }: Frontmatter,
	name: string,
): { readonly start: number; readonly end: number } | undefined {
	if (!isMap(document.contents)) return undefined;
	for (const { key } of document.contents.items) {
		const named = isAlias(key) ? key.resolve(document) : key;
		if (isScalar(named) && named.value === name && key.range)
			return { start: start + key.range[0], end: start + key.range[1] };
	}
	return undefined;
}

function problemIn(document: Document.Parsed, start: number): FrontmatterProblem | undefined {
	const [error] = document.errors;
	if (error) return { message: error.message, start: start + error.pos[0], end: start + error.pos[1] };
	const { contents } = document;
	if (isEmpty(document) || !contents || isMap(contents)) return undefined;
	return {
		message: 'The details are written as `name: value`, one on each line.',
		start: start + contents.range[0],
		end: start + contents.range[1],
	};
}

function isEmpty({ contents }: Document.Parsed): boolean {
	return !contents || (isScalar(contents) && contents.value === null && !contents.source);
}

const YAML_TAG = 'tag:yaml.org,2002:';
const PLAIN_TAGS = new Set(['str', 'int', 'float', 'bool', 'null', 'map', 'seq'].map((name) => YAML_TAG + name));

/** A value that parses and still is no text, number, list or group of them. */
function valueProblem(document: Document.Parsed, start: number): FrontmatterProblem | undefined {
	let problem: FrontmatterProblem | undefined;
	const stopAt = ({ range }: Node, message: string) => {
		if (range) problem = { message, start: start + range[0], end: start + range[1] };
		return visit.BREAK;
	};
	visit(document, {
		Alias(_key, alias, above) {
			const named = alias.resolve(document);
			if (!named) return stopAt(alias, `\`*${alias.source}\` stands for a value named \`&${alias.source}\`, and there is none above it.`);
			if (above.includes(named)) return stopAt(alias, `\`*${alias.source}\` is inside the value it stands for.`);
		},
		Node(_key, node) {
			if (node.tag?.startsWith(YAML_TAG) && !PLAIN_TAGS.has(node.tag))
				return stopAt(node, `Write this value without \`!!${node.tag.slice(YAML_TAG.length)}\`.`);
		},
	});
	return problem;
}

type ReadValues = { readonly values: FrontmatterValues; readonly unreadable?: string };

function valuesOf(document: Document.Parsed): ReadValues {
	if (!isMap(document.contents)) return { values: {} };
	try {
		return { values: document.toJS() };
	} catch (error) {
		return { values: {}, unreadable: error instanceof Error ? error.message : String(error) };
	}
}
