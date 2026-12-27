import {
	parse,
	walk,
	type Diagnostic,
	type Expression,
	type ImportExpression,
	type ModuleExportName,
	type Node,
	type Program,
	type SourceFile,
	type Visitors,
} from '@markless/yuku/yuku';

export type ParsedChunk = {
	readonly file: SourceFile;
	readonly errors: readonly Diagnostic[];
	// Built on first read.
	readonly program: Program;
};

// Callers that hold a chunk's code but not its name pass this placeholder.
const UNNAMED_CHUNK = 'chunk.js';

// Keyed by exact code: a rewritten chunk is a new string, so a later pass never reads a stale tree.
const parsedByExtension = new Map<string, Map<string, ParsedChunk>>();
// A tree and its parser buffers take ~30 times its code, so a large site's chunks parse uncached past this budget.
export const PARSED_CHUNK_CACHE_MAX_CODE_LENGTH = 16 * 1024 * 1024;
// Each tree also costs a fixed amount however short its code, and a site renders thousands of tiny facade chunks.
export const PARSED_CHUNK_CACHE_MAX_ENTRIES = 1024;
let cachedCodeLength = 0;
let cachedEntries = 0;
// A chunk's superseded code is dropped once its new code is parsed.
const codeByFile = new Map<string, string>();

function parsedFor(fileName: string): Map<string, ParsedChunk> {
	const extension = fileName.slice(fileName.lastIndexOf('.'));
	let parsed = parsedByExtension.get(extension);
	if (!parsed) parsedByExtension.set(extension, (parsed = new Map()));
	return parsed;
}

const renderedChunkCounts = new WeakMap<object, number>();

// Rolldown hands every renderChunk call of one render the same `meta.chunks`; counting its keys per call was 25 s at 18,000 chunks.
export function renderedChunkCount(chunks: Readonly<Record<string, unknown>>): number {
	let count = renderedChunkCounts.get(chunks);
	if (count === undefined) renderedChunkCounts.set(chunks, (count = Object.keys(chunks).length));
	return count;
}

function forgetSuperseded(fileName: string, code: string): void {
	const previous = codeByFile.get(fileName);
	if (previous === undefined || previous === code) return;
	if (parsedFor(fileName).delete(previous)) {
		cachedCodeLength -= previous.length;
		cachedEntries--;
	}
	codeByFile.delete(fileName);
}

function admits(fileName: string, code: string): boolean {
	if (fileName !== UNNAMED_CHUNK) forgetSuperseded(fileName, code);
	return (
		cachedEntries < PARSED_CHUNK_CACHE_MAX_ENTRIES &&
		cachedCodeLength + code.length <= PARSED_CHUNK_CACHE_MAX_CODE_LENGTH
	);
}

function remember(fileName: string, code: string, result: ParsedChunk): void {
	const parsed = parsedFor(fileName);
	if (parsed.has(code) || cachedEntries >= PARSED_CHUNK_CACHE_MAX_ENTRIES) return;
	if (fileName !== UNNAMED_CHUNK) codeByFile.set(fileName, code);
	parsed.set(code, result);
	cachedCodeLength += code.length;
	cachedEntries++;
}

// Uncached, for text that is read once.
export function parseModule(code: string, fileName = UNNAMED_CHUNK): ParsedChunk {
	const file = parse(code, { path: fileName, analyze: true });
	return {
		file,
		errors: file.diagnostics.filter(({ severity }) => severity === 'error'),
		get program() {
			return file.program;
		},
	};
}

export function parseChunkCode(fileName: string, code: string): ParsedChunk {
	const cached = parsedFor(fileName).get(code);
	if (cached) return cached;
	const result = parseModule(code, fileName);
	if (admits(fileName, code)) remember(fileName, code, result);
	return result;
}

export function clearParsedChunkCode(): void {
	parsedByExtension.clear();
	clearChunkFactCaches();
	codeByFile.clear();
	cachedCodeLength = 0;
	cachedEntries = 0;
}

// Every place an `import(`, `import.defer(` or `import.source(` may start, in strings and comments too.
function dynamicImportOffsets(code: string): number[] {
	return textOffsets(code, 'import').filter((offset) => {
		const next = nextTokenStart(code, offset + 'import'.length);
		if (next < 0 || code[next] === '(') return true;
		if (code[next] !== '.') return false;
		const phase = nextTokenStart(code, next + 1);
		return phase < 0 || !code.startsWith('meta', phase);
	});
}

// Over-approximates: an `import` keyword followed, past whitespace and comments, by `(`.
export function mayContainDynamicImport(code: string): boolean {
	for (
		let index = code.indexOf('import');
		index >= 0;
		index = code.indexOf('import', index + 1)
	) {
		const next = nextTokenStart(code, index + 'import'.length);
		if (next < 0 || code[next] === '(') return true;
	}
	return false;
}

// Every place `name` may stand as a callee (`name(`, `name?.(`), past whitespace and comments.
export function calleeOffsets(code: string, name: string): number[] {
	const offsets: number[] = [];
	for (let index = code.indexOf(name); index >= 0; index = code.indexOf(name, index + 1)) {
		const end = index + name.length;
		if (
			isAsciiIdentifierPart(code.charCodeAt(index - 1)) ||
			isAsciiIdentifierPart(code.charCodeAt(end))
		)
			continue;
		let next = nextTokenStart(code, end);
		if (next >= 0 && code.startsWith('?.', next)) next = nextTokenStart(code, next + 2);
		if (next < 0 || code[next] === '(') offsets.push(index);
	}
	return offsets;
}

// -1 when an unterminated block comment hides what follows.
function nextTokenStart(code: string, from: number): number {
	let cursor = from;
	for (;;) {
		const char = code.charCodeAt(cursor);
		if (char === 47 && code[cursor + 1] === '*') {
			const end = code.indexOf('*/', cursor + 2);
			if (end < 0) return -1;
			cursor = end + 2;
		} else if (char === 47 && code[cursor + 1] === '/') {
			cursor = nextLineBreak(code, cursor + 2);
		} else if (isWhitespace(char)) cursor++;
		else return cursor;
	}
}

function nextLineBreak(code: string, from: number): number {
	for (let index = from; index < code.length; index++)
		if (isLineTerminator(code.charCodeAt(index))) return index;
	return code.length;
}

function isAsciiIdentifierPart(char: number): boolean {
	return (
		(char >= 48 && char <= 57) ||
		(char >= 65 && char <= 90) ||
		(char >= 97 && char <= 122) ||
		char === 36 ||
		char === 95
	);
}

function isLineTerminator(char: number): boolean {
	return char === 10 || char === 13 || char === 0x2028 || char === 0x2029;
}

function isWhitespace(char: number): boolean {
	return (
		char === 9 ||
		char === 11 ||
		char === 12 ||
		char === 32 ||
		char === 0xa0 ||
		char === 0xfeff ||
		isLineTerminator(char) ||
		(char >= 0x1680 && /\s/.test(String.fromCharCode(char)))
	);
}

export function textOffsets(code: string, text: string): number[] {
	const offsets: number[] = [];
	for (let index = code.indexOf(text); index >= 0; index = code.indexOf(text, index + 1))
		offsets.push(index);
	return offsets;
}

// A node's source range holds every descendant, so a subtree whose range holds no offset holds no match.
export function spansAnyOffset(offsets: readonly number[], node: object): boolean {
	const { start, end } = node as { start?: unknown; end?: unknown };
	if (typeof start !== 'number' || typeof end !== 'number') return true;
	let low = 0;
	let high = offsets.length;
	while (low < high) {
		const middle = (low + high) >>> 1;
		if (offsets[middle]! < start) low = middle + 1;
		else high = middle;
	}
	return low < offsets.length && offsets[low]! < end;
}

// Visits only the subtrees whose source range holds one of the offsets.
export function walkOffsets(
	root: Node,
	offsets: readonly number[],
	visitors: Omit<Visitors, 'enter'>,
): void {
	walk(root, {
		...visitors,
		enter(node, context) {
			if (!spansAnyOffset(offsets, node)) context.skip();
		},
	});
}

export type ChunkDynamicImport = {
	readonly start: number;
	readonly end: number;
	// The literal specifier; undefined when the argument is not a plain string.
	readonly specifier: string | undefined;
	// No import attributes argument and no `import.source`/`import.defer` phase.
	readonly plain: boolean;
};

// Reads dynamic imports from the parser's import list, which skips materializing the chunk's tree.
// Undefined when the chunk has parse errors.
export function chunkDynamicImports(
	fileName: string,
	code: string,
): readonly ChunkDynamicImport[] | undefined {
	const known = dynamicImportsByFile.get(fileName);
	if (known?.code === code) return known.value;
	return readChunkDynamicImports(fileName, code);
}

export function clearChunkFactCaches(): void {
	dynamicImportsByFile.clear();
	localExportsByFile.clear();
}

// Answers read on a chunk worker, one per chunk file: a rewritten chunk replaces its entry, so no
// superseded code stays alive and the cache never outgrows the bundle.
type FactEntry<T> = { readonly code: string; readonly value: T };
const dynamicImportsByFile = new Map<string, FactEntry<readonly ChunkDynamicImport[] | undefined>>();

export function knowsChunkDynamicImports(fileName: string, code: string): boolean {
	return dynamicImportsByFile.get(fileName)?.code === code;
}

export function rememberChunkDynamicImports(
	fileName: string,
	code: string,
	found: readonly ChunkDynamicImport[] | undefined,
): void {
	dynamicImportsByFile.set(fileName, { code, value: found });
}

export function readChunkDynamicImports(
	fileName: string,
	code: string,
): readonly ChunkDynamicImport[] | undefined {
	const { file, errors } = parseChunkCode(fileName, code);
	if (errors.length) return undefined;
	return importExpressions(file).map((node) => ({
		start: node.start,
		end: node.end,
		specifier: staticSpecifier(node.source),
		plain: !node.options && !node.phase,
	}));
}

// Yuku lists only the dynamic imports whose address is a literal; any other needs the tree.
function importExpressions(file: SourceFile): ImportExpression[] {
	const listed: ImportExpression[] = [];
	for (const { node } of file.imports) if (node.type === 'ImportExpression') listed.push(node);
	const starts = new Set(listed.map(({ start }) => start));
	const offsets = dynamicImportOffsets(file.source);
	if (offsets.every((offset) => starts.has(offset))) return listed;
	const found: ImportExpression[] = [];
	walkOffsets(file.program, offsets, {
		ImportExpression(node) {
			found.push(node);
		},
	});
	return found;
}

export function staticSpecifier(source: Expression): string | undefined {
	if (source.type === 'Literal')
		return typeof source.value === 'string' ? source.value : undefined;
	if (source.type === 'TemplateLiteral' && source.expressions.length === 0)
		return source.quasis[0]?.value.cooked ?? undefined;
	return undefined;
}

export function moduleExportName(node: ModuleExportName): string {
	return node.type === 'Identifier' ? node.name : node.value;
}

// `export { local as exported }` bindings without a source, read from the parser's export list.
// Undefined when the chunk has parse errors or an export this reader cannot classify without the tree.
export function chunkLocalExportSpecifiers(
	fileName: string,
	code: string,
): Map<string, string> | undefined {
	const known = localExportsByFile.get(fileName);
	if (known?.code === code) return known.value;
	return readChunkLocalExportSpecifiers(fileName, code);
}

const localExportsByFile = new Map<string, FactEntry<Map<string, string> | undefined>>();

export function rememberChunkLocalExportSpecifiers(
	fileName: string,
	code: string,
	bindings: Map<string, string> | undefined,
): void {
	localExportsByFile.set(fileName, { code, value: bindings });
}

export function readChunkLocalExportSpecifiers(
	fileName: string,
	code: string,
): Map<string, string> | undefined {
	const { file, errors } = parseChunkCode(fileName, code);
	if (errors.length) return undefined;
	const bindings = new Map<string, string>();
	for (const { node, name, specifier, local } of file.exports) {
		if (node.type !== 'ExportSpecifier' || specifier !== null || name === null) continue;
		// A re-exported import binding belongs to the module it came from.
		if (local?.import?.kind === 'named') continue;
		if (node.local.type !== 'Identifier') return undefined;
		bindings.set(name, node.local.name);
	}
	return bindings;
}
