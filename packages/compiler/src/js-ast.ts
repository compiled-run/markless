import { parse } from '@markless/yuku';
import { TokenKind, walk, type Node, type NodeType, type Reference, type SourceFile } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { marklessAttributeName } from '@markless/web/fns/attribute-name';
import { settleMarkup } from './ast/empty-arm.ts';
import { placeRootText } from './ast/root-text.ts';
import { isMarklessSourceFile, refuseOldEnding } from './source-files.ts';

export type Program = SourceFile['program'];
export type Comment = SourceFile['comments'][number];
export type Diagnostic = SourceFile['diagnostics'][number];
export type BaseNode = { type: string; start: number; end: number };

/** A module with its scopes, bindings, references, imports and exports. */
export type AnalyzedModule = SourceFile;

export type AnalyzeOptions = {
	readonly path?: string;
	readonly sourceType?: 'module' | 'script' | 'commonjs';
	readonly preserveParens?: boolean;
};

/** Parses and analyzes one module; a `.tsui` path or none reads TSUI, another extension its own language. */
export function analyzeModule(source: string, options: AnalyzeOptions = {}): AnalyzedModule {
	// The analyzed tree keeps its parentheses, as yuku's analysis always has; only `parse` drops them by default.
	return parse(source, { preserveParens: true, ...options, analyze: true });
}

/** Every node of the given types or aliases under `root`, in source order. */
export function findAll(root: Node, types: NodeType | readonly NodeType[]): Node[] {
	const found: Node[] = [];
	// A node matching both an alias and its own type is entered twice in a row.
	const collect = (node: Node) => {
		if (found.at(-1) !== node) found.push(node);
	};
	const visitors: Record<string, (node: Node) => void> = {};
	for (const type of typeof types === 'string' ? [types] : types) visitors[type] = collect;
	walk(root, visitors);
	return found;
}

/**
 * A read of an ordinary function's own `arguments` object: the function that owns it, and whether the read sits in an
 * async arrow inside that function. Null for every other reference; an arrow has no `arguments`, nor does module code.
 */
export type ArgumentsUse = { readonly owner: Node; readonly inAsyncArrow: boolean };

export function argumentsUseOf(reference: Reference): ArgumentsUse | null {
	if (reference.binding !== null || reference.name !== 'arguments' || reference.inTypePosition) return null;
	let inAsyncArrow = false;
	for (const scope of reference.scope.ancestors()) {
		if (scope.kind !== 'function') continue;
		const { node } = scope;
		if (node.type !== 'ArrowFunctionExpression') return { owner: node, inAsyncArrow };
		if (node.async) inAsyncArrow = true;
	}
	return null;
}

const GLOBAL_OBJECT_NAMES = new Set(['globalThis', 'window', 'self']);

/** A global read by one of the names of the global object, not a local of that name. */
export function isGlobalObject(module: AnalyzedModule, node: Node): boolean {
	return (
		node.type === 'Identifier' &&
		GLOBAL_OBJECT_NAMES.has(node.name) &&
		module.referenceOf(node)?.binding === null
	);
}

/** `'X' in globalThis` (or `window`, `self`), on the global object itself rather than a local of that name. */
export function isGlobalPresenceTest(module: AnalyzedModule, test: Node, name: string): boolean {
	return (
		test.type === 'BinaryExpression' &&
		test.operator === 'in' &&
		test.left.type === 'Literal' &&
		test.left.value === name &&
		isGlobalObject(module, test.right)
	);
}

/** Whether the read `node` is the global `name`, bare or off the global object (`globalThis.name`), not a local. */
function readsGlobal(module: AnalyzedModule, node: Node, name: string): boolean {
	if (node.type === 'Identifier')
		return node.name === name && module.referenceOf(node)?.binding === null;
	return (
		is.StaticMemberExpression(node) &&
		node.property.name === name &&
		isGlobalObject(module, node.object)
	);
}

/**
 * `typeof name === 'undefined'` gives true, `typeof name !== 'undefined'` false (either side, strict or loose, `name`
 * bare or off the global object); null for any other test.
 */
function typeofAbsentTest(module: AnalyzedModule, test: Node, name: string): boolean | null {
	if (test.type !== 'BinaryExpression') return null;
	const { left, operator, right } = test;
	const equal = operator === '===' || operator === '==';
	if (!equal && operator !== '!==' && operator !== '!=') return null;
	const isTypeof = (side: Node) =>
		side.type === 'UnaryExpression' &&
		side.operator === 'typeof' &&
		readsGlobal(module, side.argument, name);
	const isUndefined = (side: Node) => side.type === 'Literal' && side.value === 'undefined';
	return (isTypeof(left) && isUndefined(right)) || (isTypeof(right) && isUndefined(left))
		? equal
		: null;
}

function proves(
	test: Node,
	outcome: boolean,
	leaf: (test: Node, outcome: boolean) => boolean,
): boolean {
	if (test.type === 'ParenthesizedExpression') return proves(test.expression, outcome, leaf);
	if (test.type === 'UnaryExpression' && test.operator === '!')
		return proves(test.argument, !outcome, leaf);
	if (test.type === 'LogicalExpression') {
		const { left, operator, right } = test;
		if (operator === '&&')
			return outcome && (proves(left, true, leaf) || proves(right, true, leaf));
		if (operator === '||')
			return outcome
				? proves(left, true, leaf) && proves(right, true, leaf)
				: proves(left, false, leaf) || proves(right, false, leaf);
		return false;
	}
	return leaf(test, outcome);
}

/** Whether `test` coming out `outcome` proves the global object holds `name`, through `!`, `&&`, `||` and parentheses. */
export function testProvesGlobalPresent(
	module: AnalyzedModule,
	test: Node,
	name: string,
	outcome: boolean,
): boolean {
	return proves(test, outcome, (leaf, held) => held && isGlobalPresenceTest(module, leaf, name));
}

/** As `testProvesGlobalPresent`, also counting `typeof name` (or `typeof globalThis.name`) against 'undefined'. */
export function testProvesGlobalDefined(
	module: AnalyzedModule,
	test: Node,
	name: string,
	outcome: boolean,
): boolean {
	return proves(test, outcome, (leaf, held) => {
		if (held && isGlobalPresenceTest(module, leaf, name)) return true;
		const absent = typeofAbsentTest(module, leaf, name);
		return absent !== null && absent !== held;
	});
}

/** The references that bind to no declaration in the module and are not a function's own `arguments`. */
export function unresolvedReferences(module: AnalyzedModule): Reference[] {
	return module.references.filter(
		(reference) => reference.binding === null && argumentsUseOf(reference) === null,
	);
}

export type MarklessSourcePosition = {
	readonly line: number;
	readonly column: number;
};

export type MarklessSourceLocation = {
	readonly start: MarklessSourcePosition;
	readonly end: MarklessSourcePosition;
};

export interface MarklessCompileError extends SyntaxError {
	code: string | undefined;
	pos: number | undefined;
	raisedAt: number | undefined;
	end: number | undefined;
	loc: MarklessSourceLocation | undefined;
	fileName: string | null;
	type: 'fatal' | 'usage';
}

export type MarklessParserComment = Comment & {
	readonly loc: MarklessSourceLocation;
};

export type MarklessParseOptions = {
	/** The language to read, instead of the one the filename implies. */
	lang?: 'tsrx' | 'js' | 'jsx' | 'ts' | 'tsx' | 'd.ts';
	preserveParens?: boolean;
	attachComments?: boolean;
	/** Keep a fatal parse error a value in `errors` rather than a throw. */
	collect?: boolean;
	/** Keep camelCase attribute names as written, for the type checker, rather than the real names they spell. */
	authoredAttributeNames?: boolean;
	/** Keep each `@for`'s `@empty` arm and the types around markup values as written, for the type checker, rather than as the compiler reads them. */
	authoredMarkup?: boolean;
	loose?: boolean;
	errors?: MarklessCompileError[];
	comments?: MarklessParserComment[];
};

const PARSE_CACHE_LIMIT = 256;

/**
 * The same `(filename, source)` gets the same tree back rather than a re-parse:
 * vite asks for a module under `?markless-symbols` and under its plain id, and a
 * barrel walk re-reaches every dependency. Sound only while every pass on this
 * path treats the tree as read-only; the freeze mode below is what proves that.
 */
// Keyed by the source string itself, whose hash the engine keeps on it; a joined key was rebuilt and rehashed per call.
const parseCache = new Map<string, Map<string, Program>>();
let parseCacheSize = 0;
let parseCacheHits = 0;
let parseCacheMisses = 0;
let freezeParsedTrees = false;

export type ParseCacheStats = {
	readonly hits: number;
	readonly misses: number;
	readonly size: number;
};

export function parseCacheStats(): ParseCacheStats {
	return { hits: parseCacheHits, misses: parseCacheMisses, size: parseCacheSize };
}

export function resetParseCache(): void {
	parseCache.clear();
	parseCacheSize = 0;
	parseCacheHits = 0;
	parseCacheMisses = 0;
}

export function forgetParsedSource(source: string): void {
	parseCacheSize -= parseCache.get(source)?.size ?? 0;
	parseCache.delete(source);
}

/** Test-only. Deep-freezes every shared tree, so a pass that mutates one throws here instead of leaking into the next compile of the same source. */
export function setParseTreeFreezing(enabled: boolean): void {
	freezeParsedTrees = enabled;
	resetParseCache();
}

export function parseModule(
	source: string,
	filename = 'module.tsui',
	options: MarklessParseOptions = {},
): Program {
	return parseModuleWith(source, filename, options, Object.keys(options).length === 0);
}

// The language a filename implies; a name with no standard extension, such as a virtual id, is JavaScript.
function languageOf(filename: string): NonNullable<MarklessParseOptions['lang']> {
	const authored = filename.split(/[?#]/, 1)[0]!;
	refuseOldEnding(authored);
	const path = authored.toLowerCase();
	if (isMarklessSourceFile(path) || path.endsWith('.tsx')) return 'tsrx';
	if (path.endsWith('.jsx')) return 'jsx';
	if (path.endsWith('.d.ts')) return 'd.ts';
	if (path.endsWith('.ts')) return 'ts';
	return 'js';
}

// A mismatched closing tag is reported on its name; the author wrote the tag from its `</`.
function authoredSpan(diagnostic: Diagnostic, source: string): Diagnostic {
	const { start } = diagnostic;
	if (!diagnostic.message.startsWith('Expected closing tag') || source.slice(start - 2, start) !== '</')
		return diagnostic;
	return { ...diagnostic, start: start - 2 };
}

/** The parser options that read `filename`'s language, for a parse or an analysis of it. */
export function parserLanguageFor(filename: string): { readonly path?: string } {
	return languageOptions(languageOf(filename));
}

// Without a path the parser reads TSUI, which is TSX with the TSUI syntax; a standard extension selects that language.
function languageOptions(lang: NonNullable<MarklessParseOptions['lang']>): { readonly path?: string } {
	return lang === 'tsrx' || lang === 'tsx' ? {} : { path: `module.${lang}` };
}

const RE_EXPORT_ONLY_CACHE_LIMIT = 512;
// Keyed by source like the parse cache, so the transform and the bundle's end read one module's answer from one parse.
const reExportOnlyCache = new Map<string, Map<string, boolean>>();

/** Whether every statement of a module is an `export * from` re-export, so it runs no code of its own; one that does not parse is not. */
export function isReExportOnlyModule(source: string, filename = 'module.js'): boolean {
	const lang = languageOf(filename);
	const byLanguage = reExportOnlyCache.get(source) ?? new Map<string, boolean>();
	const cached = byLanguage.get(lang);
	if (cached !== undefined) return cached;
	const { program, diagnostics } = parse(source, languageOptions(lang));
	const answer =
		program.body.length > 0 &&
		!diagnostics.some((diagnostic) => diagnostic.severity === 'error') &&
		program.body.every(
			(statement) =>
				statement.type === 'ExportAllDeclaration' &&
				statement.exported === null &&
				statement.exportKind !== 'type',
		);
	byLanguage.set(lang, answer);
	reExportOnlyCache.set(source, byLanguage);
	if (reExportOnlyCache.size > RE_EXPORT_ONLY_CACHE_LIMIT)
		reExportOnlyCache.delete(reExportOnlyCache.keys().next().value!);
	return answer;
}

export type SourceSpan = { readonly start: number; readonly end: number };

/** The `.` and `?.` tokens the parser stopped on because no property name followed: a member access still being typed. */
export function unfinishedMemberAccesses(source: string, filename = 'module.tsui'): SourceSpan[] {
	const file = parse(source, { ...languageOptions(languageOf(filename)), tokens: true });
	const tokens = file.tokens;
	const found: SourceSpan[] = [];
	for (const diagnostic of file.diagnostics) {
		if (diagnostic.severity !== 'error') continue;
		const index = lastTokenEndingBy(tokens, diagnostic.start);
		if (index < 0) continue;
		const kind = tokens.kind(index);
		if (kind !== TokenKind.Dot && kind !== TokenKind.OptionalChaining) continue;
		if (index + 1 < tokens.length && tokens.start(index + 1) !== diagnostic.start) continue;
		const start = tokens.start(index);
		if (!found.some((span) => span.start === start)) found.push({ start, end: tokens.end(index) });
	}
	return found;
}

/**
 * Where the parser stopped while a tag is left open. `closing-tag`: the closing tag it expected,
 * and the offset where inserting it ends the element (right after an unclosed opening tag, or just
 * before the closing tag of the element that holds it). `extra-block-node`: a block that renders
 * one node holds a second one, which ends at `end`; the node it follows starts at `previousStart`.
 * `unended-opening-tag`: an opening tag whose name or attributes are still being typed, which the
 * token at `offset` interrupts. `closing-brace`: the file ends inside a block or template.
 */
export type OpenTagStop =
	| { readonly kind: 'closing-brace'; readonly offset: number }
	| { readonly kind: 'closing-tag'; readonly closingTag: string; readonly offset: number }
	| { readonly kind: 'extra-block-node'; readonly previousStart: number; readonly end: number }
	| { readonly kind: 'nameless-tag'; readonly offset: number }
	| { readonly kind: 'unended-opening-tag'; readonly offset: number };

const UNCLOSED_TAG_CODE = 'TSUI1001:';
const MISMATCHED_CLOSING_TAG_CODE = 'TSUI1002:';
const BLOCK_RENDERS_ONE_NODE_CODE = 'TSUI2011:';
const NAMELESS_TAG = 'Expected a JSX element name';
const UNENDED_OPENING_TAG = "Expected '>' to end the JSX opening tag";
const UNCLOSED_BRACE = "Expected '}' to close";
// The parser names the closing tag it expected only in its message; both codes spell it the same way.
const EXPECTED_CLOSING_TAG = /Expected '(<\/[^']*>)'/;

/** The parser's first stop, when it is one a tag typed into a template causes. */
export function openTagStop(source: string, filename = 'module.tsui'): OpenTagStop | undefined {
	const file = parse(source, { ...languageOptions(languageOf(filename)), tokens: true });
	const errors = file.diagnostics.filter((diagnostic) => diagnostic.severity === 'error');
	const stop = errors[0];
	if (!stop) return undefined;
	if (stop.message.startsWith(NAMELESS_TAG)) {
		const lessThan = lastTokenEndingBy(file.tokens, stop.start);
		return lessThan >= 0 && file.tokens.kind(lessThan) === TokenKind.LessThan
			? { kind: 'nameless-tag', offset: file.tokens.start(lessThan) }
			: undefined;
	}
	// A typed tag name that reads the next tag as its type arguments stops first on that type.
	if (errors.some((error) => error.message.startsWith(UNENDED_OPENING_TAG)))
		return { kind: 'unended-opening-tag', offset: unendedTagEnd(file.tokens, stop.start) };
	const nameFollowedByTag = tagNameThenLessThan(file.tokens, stop.start);
	if (nameFollowedByTag !== undefined)
		return { kind: 'unended-opening-tag', offset: nameFollowedByTag };
	if (
		errors.some(
			(error) => error.start === source.length && error.message.startsWith(UNCLOSED_BRACE),
		)
	)
		return { kind: 'closing-brace', offset: source.length };
	if (stop.message.startsWith(BLOCK_RENDERS_ONE_NODE_CODE)) {
		const previousStart = renderedNodeBefore(file.program, stop.start);
		return previousStart === undefined
			? undefined
			: { kind: 'extra-block-node', previousStart, end: stop.end };
	}
	const closingTag = EXPECTED_CLOSING_TAG.exec(stop.message)?.[1];
	if (!closingTag) return undefined;
	if (stop.message.startsWith(UNCLOSED_TAG_CODE))
		return { kind: 'closing-tag', closingTag, offset: stop.end };
	if (stop.message.startsWith(MISMATCHED_CLOSING_TAG_CODE))
		return { kind: 'closing-tag', closingTag, offset: stop.start };
	return undefined;
}

/** The `{` that a closing tag ends: `</p>` inside an open expression parses as `<` and a regular expression. */
export function unclosedBrace(
	source: string,
	filename = 'module.tsui',
): { readonly offset: number; readonly attribute: boolean; readonly closingTag: string } | undefined {
	const { tokens, diagnostics } = parse(source, { ...languageOptions(languageOf(filename)), tokens: true });
	const stop = diagnostics.find((diagnostic) => diagnostic.severity === 'error');
	if (!stop) return undefined;
	const open: number[] = [];
	for (let index = 0; index + 1 < tokens.length && tokens.start(index) < stop.start; index++) {
		const kind = tokens.kind(index);
		if (kind === TokenKind.LeftBrace) open.push(index);
		if (kind === TokenKind.RightBrace) open.pop();
		const brace = open.at(-1);
		if (kind !== TokenKind.LessThan || !brace) continue;
		const readAsCode =
			tokens.kind(index + 1) === TokenKind.RegexLiteral ||
			(tokens.kind(index + 1) === TokenKind.Slash &&
				(brace === index - 1 || !CLOSING_TAG_TOKENS.has(tokens.kind(index + 2))));
		const closingTag = readAsCode && CLOSING_TAG.exec(source.slice(tokens.start(index)))?.[0];
		if (!closingTag || !BEFORE_EXPRESSION.has(tokens.kind(brace - 1))) continue;
		return {
			offset: tokens.start(brace),
			attribute: tokens.kind(brace - 1) === TokenKind.Assign,
			closingTag,
		};
	}
	return undefined;
}

const CLOSING_TAG = /^<\/[\w.:-]*>/;
const CLOSING_TAG_TOKENS: ReadonlySet<number> = new Set([TokenKind.JSXIdentifier, TokenKind.GreaterThan]);
// What stands before the `{` of a value in text or an attribute; a block's `{` follows a `)`, a `=>` or an `@`.
const BEFORE_EXPRESSION: ReadonlySet<number> = new Set([
	TokenKind.GreaterThan,
	TokenKind.RightBrace,
	TokenKind.Assign,
]);

// A tag name still being typed followed by the next tag's `<` reads that tag as its type arguments (`<ui.it` then `<p>`), so the typed tag ends before that `<`.
function unendedTagEnd(tokens: SourceFile['tokens'], stopStart: number): number {
	for (let index = lastTokenEndingBy(tokens, stopStart); index > 0; index--) {
		if (tokens.kind(index - 1) !== TokenKind.LessThan || tokens.kind(index) !== TokenKind.JSXIdentifier)
			continue;
		let nameEnd = index;
		while (
			nameEnd + 2 < tokens.length &&
			tokens.kind(nameEnd + 1) === TokenKind.Dot &&
			tokens.kind(nameEnd + 2) === TokenKind.JSXIdentifier
		)
			nameEnd += 2;
		const next = nameEnd + 1;
		return next < tokens.length && tokens.kind(next) === TokenKind.LessThan && tokens.start(next) < stopStart
			? tokens.start(next)
			: stopStart;
	}
	return stopStart;
}

// A tag name still being typed right before a nameless closing tag (`<ui.it` then `</>`) stops on no type, so the typed tag ends before the closing tag's `<`.
function tagNameThenLessThan(tokens: SourceFile['tokens'], stopStart: number): number | undefined {
	const lessThan = lastTokenEndingBy(tokens, stopStart);
	if (lessThan < 2 || tokens.kind(lessThan) !== TokenKind.LessThan) return undefined;
	let name = lessThan - 1;
	while (
		name >= 3 &&
		tokens.kind(name) === TokenKind.JSXIdentifier &&
		tokens.kind(name - 1) === TokenKind.Dot
	)
		name -= 2;
	return tokens.kind(name) === TokenKind.JSXIdentifier && tokens.kind(name - 1) === TokenKind.LessThan
		? tokens.start(lessThan)
		: undefined;
}

// The start of the markup node rendered before the one at `start` in the same block body.
function renderedNodeBefore(root: unknown, start: number): number | undefined {
	const pending: unknown[] = [root];
	while (pending.length > 0) {
		const node = pending.pop();
		if (!node || typeof node !== 'object') continue;
		if (Array.isArray(node)) {
			pending.push(...node);
			continue;
		}
		const { body, render } = node as { body?: unknown; render?: BaseNode | null };
		if (Array.isArray(body)) {
			// A code block keeps the node it renders last in `render`, after the ones in `body`.
			const index =
				render?.start === start
					? body.length
					: body.findIndex((entry: BaseNode) => entry?.start === start);
			if (index > 0) {
				const previous = body
					.slice(0, index)
					.findLast((entry: BaseNode) => entry?.type?.startsWith('JSX'));
				if (previous) return (previous as BaseNode).start;
			}
		}
		for (const [key, value] of Object.entries(node)) {
			if (key !== 'loc' && key !== 'metadata') pending.push(value);
		}
	}
	return undefined;
}

function lastTokenEndingBy(tokens: SourceFile['tokens'], offset: number): number {
	let low = 0;
	let high = tokens.length - 1;
	let found = -1;
	while (low <= high) {
		const middle = (low + high) >> 1;
		if (tokens.end(middle) <= offset) {
			found = middle;
			low = middle + 1;
		} else high = middle - 1;
	}
	return found;
}

// Redeclarations come from the parser's scope pass and leave a usable tree, so they are usage errors, not fatal ones.
const REDECLARATION = /^(?:Cannot redeclare block-scoped variable|Duplicate identifier) '/;

function parseModuleWith(
	source: string,
	filename: string,
	options: MarklessParseOptions,
	cacheable: boolean,
): Program {
	if (cacheable) {
		const byFile = parseCache.get(source);
		const cached = byFile?.get(filename);
		if (cached !== undefined) {
			parseCache.delete(source);
			parseCache.set(source, byFile!);
			parseCacheHits += 1;
			return cached;
		}
		parseCacheMisses += 1;
	}
	const {
		errors,
		comments: outputComments,
		collect = false,
		loose = false,
		lang = languageOf(filename),
		preserveParens = true,
		attachComments = outputComments !== undefined,
		authoredAttributeNames = false,
		authoredMarkup = false,
	} = options;
	const result = parse(source, {
		...languageOptions(lang),
		preserveParens,
		attachComments,
		// Scope checking costs as much as the parse itself, so it runs only for a caller that collects errors.
		semanticErrors: errors !== undefined,
	});
	const program = result.program;
	let lines: number[] | undefined;
	const locate = (start: number, end: number): MarklessSourceLocation =>
		sourceLocation((lines ??= lineStarts(source)), source.length, start, end);
	const compileErrors = result.diagnostics
		.filter((diagnostic) => diagnostic.severity === 'error')
		.map((diagnostic) =>
			toMarklessCompileError(
				authoredSpan(diagnostic, source),
				locate,
				filename,
				REDECLARATION.test(diagnostic.message) ? 'usage' : 'fatal',
			),
		);
	errors?.push(...compileErrors);
	if (outputComments) {
		for (const comment of result.comments) {
			outputComments.push({ ...comment, loc: locate(comment.start, comment.end) });
		}
	}
	if (!collect && !loose) {
		const fatal = compileErrors.find((error) => error.type === 'fatal');
		if (fatal) throw fatal;
	}
	settleTemplateShapes(program, source, result.comments, !authoredAttributeNames);
	if (!authoredMarkup) {
		settleMarkup(program, source);
		placeRootText(program);
	}
	if (!cacheable) return program;
	const shared = freezeParsedTrees ? deepFreeze(program) : program;
	const byFile = parseCache.get(source) ?? new Map<string, Program>();
	parseCache.delete(source);
	parseCache.set(source, byFile);
	byFile.set(filename, shared);
	parseCacheSize += 1;
	while (parseCacheSize > PARSE_CACHE_LIMIT) {
		const [oldestSource, oldest] = parseCache.entries().next().value!;
		parseCacheSize -= oldest.size;
		parseCache.delete(oldestSource);
	}
	return shared;
}

// Data properties only: reading an accessor would run it, and a lazily
// memoising one would then fail against the object just frozen.
function deepFreeze<T>(root: T): T {
	const seen = new Set<object>();
	const pending: unknown[] = [root];
	while (pending.length > 0) {
		const value = pending.pop();
		if (!value || typeof value !== 'object') continue;
		if (seen.has(value)) continue;
		seen.add(value);
		if (Array.isArray(value)) {
			for (const entry of value) pending.push(entry);
		} else {
			for (const key of Object.getOwnPropertyNames(value)) {
				const descriptor = Object.getOwnPropertyDescriptor(value, key);
				if (descriptor && 'value' in descriptor) pending.push(descriptor.value);
			}
		}
		Object.freeze(value);
	}
	return root;
}

type SpanNode = { type?: unknown; start?: unknown; end?: unknown; [key: string]: unknown };

/**
 * Four spots where the compiler reads TSUI in the shape it was written against, settled once
 * here by visiting only the nodes on the path to each spot, never the whole tree:
 * a `{/* … *\/}` or `//` comment among JSX children is a comment, not a child; an `@else if`
 * is the same construct as the `@if` it continues; an `@case` body is its template's
 * nodes; and a camelCase attribute on an element, such as `strokeWidth`, is the real
 * attribute it spells. No node's offsets move.
 */
function settleTemplateShapes(
	program: Program,
	source: string,
	comments: readonly Comment[],
	realAttributeNames: boolean,
): void {
	const elseIfStarts = new Set<number>();
	const switchStarts = new Set<number>();
	const targets: number[] = [];
	for (const comment of comments) {
		targets.push(comment.start);
	}
	for (const match of source.matchAll(/@else\s+if\b/g)) {
		const keyword = match.index + match[0].length - 2;
		elseIfStarts.add(match.index).add(keyword);
		targets.push(keyword);
	}
	// An empty `{}` among children is dropped like a comment; extra targets only widen the descent.
	for (const match of source.matchAll(/\{\s*\}/g)) targets.push(match.index);
	for (const match of source.matchAll(/@switch\b/g)) {
		switchStarts.add(match.index);
		targets.push(match.index);
	}
	if (realAttributeNames)
		for (const match of source.matchAll(/\b[a-z][A-Za-z0-9]*/g))
			if (marklessAttributeName(match[0]) !== match[0]) targets.push(match.index);
	if (targets.length === 0) return;
	targets.sort((left, right) => left - right);

	const settle = (node: SpanNode): void => {
		const children = node.children;
		if (Array.isArray(children)) {
			for (let index = children.length - 1; index >= 0; index -= 1) {
				const child = children[index] as SpanNode | undefined;
				const expression = child?.expression as SpanNode | null | undefined;
				if (child?.type === 'JSXExpressionContainer' && expression?.type === 'JSXEmptyExpression')
					children.splice(index, 1);
			}
		}
		if (realAttributeNames && node.type === 'JSXOpeningElement') settleAttributeNames(node);
		if (node.type === 'IfStatement' && elseIfStarts.has(node.start as number)) {
			node.type = 'JSXIfExpression';
		}
		if (node.type === 'JSXSwitchExpression' && switchStarts.has(node.start as number)) {
			for (const switchCase of node.cases as SpanNode[]) {
				const [block, ...rest] = switchCase.consequent as SpanNode[];
				if (block?.type === 'BlockStatement' && rest.length === 0) switchCase.consequent = block.body;
			}
		}
	};
	const visit = (node: SpanNode, from: number, to: number): void => {
		settle(node);
		for (const key in node) {
			const value = node[key];
			if (!value || typeof value !== 'object') continue;
			if (Array.isArray(value)) {
				for (const item of value) descend(item as SpanNode, from, to);
			} else {
				descend(value as SpanNode, from, to);
			}
		}
	};
	const descend = (node: SpanNode, from: number, to: number): void => {
		if (!node || typeof node.type !== 'string' || typeof node.start !== 'number') return;
		const start = node.start;
		const end = node.end as number;
		let first = from;
		while (first < to && targets[first]! < start) first += 1;
		let last = first;
		while (last < to && targets[last]! < end) last += 1;
		if (first < last) visit(node, first, last);
	};
	visit(program as unknown as SpanNode, 0, targets.length);
}

// Components take props, so only a lowercase tag's attributes are renamed.
function settleAttributeNames(element: SpanNode): void {
	const tag = element.name as SpanNode | undefined;
	if (tag?.type !== 'JSXIdentifier' || !/^[a-z]/.test(tag.name as string)) return;
	for (const attribute of element.attributes as SpanNode[]) {
		const name = attribute.name as SpanNode | undefined;
		if (attribute.type === 'JSXAttribute' && name?.type === 'JSXIdentifier')
			name.name = marklessAttributeName(name.name as string);
	}
}

export function lineStarts(source: string): number[] {
	const starts = [0];
	for (let index = source.indexOf('\n'); index !== -1; index = source.indexOf('\n', index + 1)) {
		starts.push(index + 1);
	}
	return starts;
}

export function sourcePosition(lines: readonly number[], length: number, offset: number): MarklessSourcePosition {
	const at = Math.min(Math.max(offset, 0), length);
	let low = 0;
	let high = lines.length - 1;
	while (low < high) {
		const middle = (low + high + 1) >> 1;
		if (lines[middle]! <= at) low = middle;
		else high = middle - 1;
	}
	return { line: low + 1, column: at - lines[low]! };
}

function sourceLocation(
	lines: readonly number[],
	length: number,
	start: number,
	end: number,
): MarklessSourceLocation {
	return {
		start: sourcePosition(lines, length, start),
		end: sourcePosition(lines, length, end),
	};
}

/**
 * Markless reports parse failures as `SyntaxError`s carrying the offsets, the
 * `loc`, and the filename a caller needs to place the failure, plus a `type`
 * separating a module that cannot be compiled at all (`fatal`) from one whose
 * authoring mistake is recoverable (`usage`).
 */
function toMarklessCompileError(
	diagnostic: Diagnostic,
	locate: (start: number, end: number) => MarklessSourceLocation,
	filename: string,
	type: MarklessCompileError['type'],
): MarklessCompileError {
	const { start, end } = diagnostic;
	const error = new SyntaxError(diagnostic.message) as MarklessCompileError;
	error.code = undefined;
	error.pos = start;
	error.raisedAt = end;
	error.end = end;
	error.loc = locate(start, end);
	error.fileName = filename;
	error.type = type;
	return error;
}

export type JavaScriptAstNode = {
	readonly type?: string;
	readonly start?: number;
	readonly end?: number;
	readonly [key: string]: unknown;
};

// Never cached: its callers rewrite the tree they get back.
export function parseJavaScriptModule(
	source: string,
	filename = 'generated.js',
): Program & JavaScriptAstNode {
	return parseModuleWith(source, filename, {}, false) as Program & JavaScriptAstNode;
}
