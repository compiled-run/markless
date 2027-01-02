import { isIdentifierName } from '@markless/yuku/yuku/utils';
import { dirname, relative, resolve } from 'pathe';
import { type Alias, isAlias, isMap, isScalar, isSeq, type ParsedNode, type YAMLMap } from 'yaml';
import { detailNamed, readFrontmatter, type Frontmatter } from '../frontmatter.ts';
import { hiddenTypeMessage, type CalledType } from './files-calls.ts';
import type { FolderCall } from './project.ts';
import {
	IGNORE_ERRORS,
	SpanFeature,
	SpanKind,
	type DiagnosticDirective,
	type MapperDiagnostic,
	type SpanMapping,
	type TransformResult,
} from './protocol.ts';

const FEATURES =
	SpanFeature.Hover |
	SpanFeature.Definition |
	SpanFeature.TypeDefinition |
	SpanFeature.References |
	SpanFeature.DocumentHighlights |
	SpanFeature.Rename;

const FILE_NAME = 'fileName';

export type MarkdownCodes = {
	readonly unreadable: number;
	readonly hiddenType: number;
	readonly ownFileName: number;
};

/** A Markdown file as TypeScript sees it: its details as a value, checked against the type of each call that lists it. */
export function mapMarkdown(
	fileName: string,
	source: string,
	calls: readonly FolderCall[],
	folderNames: readonly string[],
	codes: MarkdownCodes,
): TransformResult {
	const frontmatter = readFrontmatter(source);
	const diagnostics: MapperDiagnostic[] = [];
	if (frontmatter?.problem) {
		const { message, start, end } = frontmatter.problem;
		const from = Math.min(start, source.length);
		const to = Math.min(Math.max(end, from + 1), source.length);
		diagnostics.push({
			start: from,
			length: to - from,
			code: codes.unreadable,
			messageText: message,
		});
	}
	const ownFileName =
		frontmatter && calls.length > 0 ? detailNamed(frontmatter, FILE_NAME) : undefined;
	if (ownFileName)
		diagnostics.push({
			start: ownFileName.start,
			length: ownFileName.end - ownFileName.start,
			code: codes.ownFileName,
			messageText: `Markless puts the name of the file on each item as \`${FILE_NAME}\`. Give this detail another name, or delete the line.`,
		});
	const hidden = calls.find((call) => call.hidden && !call.caller.endsWith('.tsui'));
	if (hidden?.hidden)
		diagnostics.push({
			...openingLine(source),
			code: codes.hiddenType,
			messageText: `The files in this folder are not checked yet. ${hiddenTypeMessage(hidden.hidden, relativePath(fileName, hidden.caller))}`,
		});

	const types = new Map<string, CalledType>();
	for (const { type, caller } of calls) {
		if (!type) continue;
		const imports = type.imports.map(({ specifier, name }) => ({
			specifier: importedFrom(fileName, caller, specifier),
			name,
		}));
		const parts = type.parts.map((part) =>
			typeof part === 'object'
				? { specifier: importedFrom(fileName, caller, part.specifier) }
				: part,
		);
		const reached = { imports, parts };
		types.set(JSON.stringify(reached), reached);
	}
	const code = new MappedCode(source, types.size > 0);
	const written = [...types.values()].map(({ imports, parts }, call) => {
		for (const [index, { specifier, name }] of imports.entries()) {
			const what =
				name === null
					? `* as $${call}_${index}`
					: `{ ${exportName(name)} as $${call}_${index} }`;
			code.add(`import type ${what} from ${JSON.stringify(specifier)};\n`);
		}
		return parts
			.map((part) => {
				if (typeof part === 'string') return part;
				return typeof part === 'number'
					? `$${call}_${part}`
					: JSON.stringify(part.specifier);
			})
			.join('');
	});
	const [first, ...others] = written;
	addDetails(code, 'export const frontmatter', source, frontmatter, first);
	for (const [index, type] of others.entries())
		addDetails(code, `const $${index}`, source, frontmatter, type);
	code.add(
		`export declare const md: string;
declare const post: { (props: {}): import('@markless/compiler/jsx-runtime').JSX.Element } & typeof frontmatter;
export default post;
`,
	);
	if (folderNames.length > 0) {
		const names = folderNames.map((name) => `readonly ${JSON.stringify(name)}: true;`);
		code.add(
			`declare module '@markless/core' { interface MarklessGeneratedFiles { ${names.join(' ')} } }\n`,
		);
	}
	return {
		text: code.text,
		extension: '.ts',
		mappings: code.mappings,
		diagnostics,
		diagnosticDirectives: {
			unusedExpectDirectiveDiagnostics: [],
			// A mistake in the details themselves is shown once, by its own message.
			directives: frontmatter?.problem
				? code.everywhere()
				: code.unwritten(ownFileName?.start),
		},
	};
}

function openingLine(source: string): { start: number; length: number } {
	const end = source.search(/\r?\n/);
	return { start: 0, length: end < 0 ? source.length : end };
}

function importedFrom(file: string, caller: string, specifier: string | null): string {
	if (specifier === null) return relativePath(file, caller);
	return specifier.startsWith('.')
		? relativePath(file, resolve(dirname(caller), specifier))
		: specifier;
}

function relativePath(from: string, to: string): string {
	const path = relative(dirname(from), to);
	return path.startsWith('../') ? path : `./${path}`;
}

const exportName = (name: string): string => (isIdentifierName(name) ? name : JSON.stringify(name));

function addDetails(
	code: MappedCode,
	declaration: string,
	source: string,
	frontmatter: Frontmatter | undefined,
	type: string | undefined,
): void {
	code.add(`${declaration} = `);
	const contents = frontmatter?.document.contents;
	if (frontmatter && isMap(contents))
		addMap(code, contents, frontmatter, frontmatter.start, frontmatter.end);
	else {
		code.add('{');
		if (frontmatter) code.addBlank(frontmatter.start, frontmatter.end);
		code.add('}');
	}
	if (type !== undefined) {
		const { start, length } = openingLine(source);
		code.add(' ');
		code.map('satisfies', start, start + length, SpanKind.Atom);
		code.add(` (${type})`);
	}
	code.add(';\n');
}

/** `start` and `end` bound the lines a new field of this map can be written on. */
function addMap(
	code: MappedCode,
	map: YAMLMap.Parsed,
	frontmatter: Frontmatter,
	start: number,
	end: number,
): void {
	const base = frontmatter.start;
	const [mapStart, mapEnd] = map.range;
	code.map('{', base + mapStart, base + Math.max(mapEnd, mapStart + 1), SpanKind.Atom);
	let at = start;
	for (const { key, value } of map.items) {
		const [keyStart, keyEnd] = key.range;
		for (const { name, start: from, end: to, isHalfTyped } of namesIn(
			code.source,
			key,
			frontmatter,
		)) {
			code.addBlank(at, from);
			code.add(' ');
			addKey(code, name, from, to);
			code.add(isHalfTyped ? ': null,' : ': ');
			at = to;
		}
		if (value) addValue(code, value, frontmatter);
		else code.map('null', base + keyStart, base + keyEnd, SpanKind.Atom);
		code.add(',');
		at = base + (value ? Math.max(value.range[1], keyEnd) : keyEnd);
	}
	code.addBlank(at, end);
	code.add('}');
}

type WrittenName = { name: string; start: number; end: number; isHalfTyped: boolean };

/** YAML reads a name without its `:` and the field on the next line as one long name. */
function namesIn(
	source: string,
	key: ParsedNode,
	{ start: base, document, problem }: Frontmatter,
): WrittenName[] {
	const named = isAlias(key) ? key.resolve(document) : key;
	const start = base + key.range[0];
	const end = base + key.range[1];
	const text = source.slice(start, end);
	const isHalfTyped = problem && isScalar(key) && key.type === 'PLAIN';
	const lines = isHalfTyped ? [...text.matchAll(/\S[^\r\n]*/g)] : [];
	if (lines.length < 2)
		return [
			{
				name: isScalar(named) ? String(named.value ?? '') : String(key),
				start,
				end,
				isHalfTyped: false,
			},
		];
	return lines.map(({ 0: name, index }, line) => ({
		name,
		start: start + index,
		end: start + index + name.length,
		isHalfTyped: line < lines.length - 1,
	}));
}

function addKey(code: MappedCode, name: string, start: number, end: number): void {
	if (isIdentifierName(name) && code.source.slice(start, end) === name)
		code.map(name, start, end, SpanKind.Verbatim);
	else code.map(JSON.stringify(name), start, end, SpanKind.Alias);
}

function addValue(code: MappedCode, node: ParsedNode, frontmatter: Frontmatter): void {
	const base = frontmatter.start;
	const start = base + node.range[0];
	const end = base + node.range[1];
	if (isMap(node)) {
		addMap(code, node, frontmatter, start, end);
		return;
	}
	if (isSeq(node)) {
		code.map('[', start, Math.max(end, start + 1), SpanKind.Atom);
		for (const item of node.items) {
			addValue(code, item, frontmatter);
			code.add(', ');
		}
		code.add(']');
		return;
	}
	const value: unknown = isAlias(node) ? standsFor(node, frontmatter) : node.value;
	if (typeof value === 'string') {
		const quoted = JSON.stringify(value);
		const at = code.source.slice(start, end).indexOf(value);
		// Text written as it reads keeps its own place, so a suggestion can finish it.
		if (value && at >= 0 && quoted.length === value.length + 2) {
			code.map('"', start, start, SpanKind.Atom);
			code.map(value, start + at, start + at + value.length, SpanKind.Verbatim);
			code.add('"');
		} else code.map(quoted, start, end, SpanKind.Atom);
		return;
	}
	code.map(literal(value), start, end, SpanKind.Atom);
}

/** Null in details that cannot be read, for there an alias can hold itself. */
const standsFor = (alias: Alias.Parsed, { document, problem }: Frontmatter): unknown =>
	problem ? null : alias.resolve(document)?.toJS(document);

/** A value `JSON` has no text for, such as `.nan`, is written as the number it is. */
function literal(value: unknown): string {
	if (typeof value === 'number') return String(value);
	if (Array.isArray(value)) return `[${value.map(literal).join(', ')}]`;
	if (typeof value !== 'object' || value === null) return JSON.stringify(value) ?? 'null';
	const fields = Object.entries(value).map(
		([name, field]) => `${JSON.stringify(name)}: ${literal(field)}`,
	);
	return `{ ${fields.join(', ')} }`;
}

/** Generated code, and which parts of it stand for which parts of the file. */
class MappedCode {
	readonly source: string;
	text = '';
	readonly mappings: SpanMapping[] = [];

	readonly #features: number;

	constructor(source: string, hasType: boolean) {
		this.source = source;
		// Without a type TypeScript would suggest every global name.
		this.#features = hasType ? FEATURES | SpanFeature.Completion : FEATURES;
	}

	add(text: string): void {
		this.text += text;
	}

	map(text: string, start: number, end: number, kind: SpanKind): void {
		const from = Math.min(start, this.source.length);
		const to = Math.min(end, this.source.length);
		// A bracket or the check itself only places an error; the editor asks about names and values.
		const features = kind === SpanKind.Atom ? 0 : this.#features;
		this.mappings.push([this.text.length, text.length, from, to - from, kind, features]);
		this.text += text;
	}

	/** The line breaks and spaces between two places, so a name can be suggested on an empty line. */
	addBlank(start: number, end: number): void {
		for (const { 0: blank, index } of this.source.slice(start, end).matchAll(/\s+/g))
			this.map(blank, start + index, start + index + blank.length, SpanKind.Verbatim);
	}

	/** Every stretch no part of the file stands for, and the name at `reported`; TypeScript's messages about them would only confuse. */
	unwritten(reported: number | undefined): DiagnosticDirective[] {
		const directives: DiagnosticDirective[] = [];
		let at = 0;
		const shown = this.mappings.filter(([, , from]) => from !== reported);
		for (const [start, length] of [...shown, [this.text.length, 0] as const]) {
			if (start > at) directives.push([0, 0, at, start, IGNORE_ERRORS]);
			at = start + length;
		}
		return directives;
	}

	everywhere(): DiagnosticDirective[] {
		return [[0, 0, 0, this.text.length, IGNORE_ERRORS]];
	}
}
