import {
	compileTsrxForTypeService,
	type MarklessTsrxTypeServiceResult,
	type RepairedError,
	type TsrxCodeMapping,
	type TsrxTypeServiceOptions,
} from './type-service.ts';
import {
	findAll,
	type MarklessCompileError,
	type OpenTagStop,
	openTagStop,
	parseModule,
	unfinishedMemberAccesses,
} from './js-ast.ts';

/**
 * Compile Markless TSRX into the TSX and mappings consumed by Volar language tools.
 *
 * This module is the one the editor host actually invokes (through the tsconfig
 * `tsrx.compiler` declaration), so every Markless-only adjustment to how `.tsrx`
 * becomes TypeScript has to happen here. The host turns any throw into a fatal file
 * with no virtual code at all - no completions, no hover, no diagnostics - so a
 * half-typed construct or a dangling member dot is recovered first and only an
 * unusable file is rethrown as fatal.
 *
 * Recoverable compiler errors stay on `result.errors`.
 */
export function compileToVolarMappings(
	source: string,
	filename: string,
	options: TsrxTypeServiceOptions = {},
): MarklessTsrxTypeServiceResult {
	return marklessTsxFor(compileEditorSource(source, filename, options), source, filename);
}

/**
 * The same TSX the editor gets, minus the half-typed-file recovery.
 *
 * A checker must not accept what a recovery rung invented: inferring `</Foo>` for an
 * unclosed tag turns a real syntax error into a clean compile, so the check, which
 * names `@markless/compiler/editor-strict`, compiles the authored source once and lets the failure stand.
 */
export function compileToVolarMappingsWithoutRecovery(
	source: string,
	filename: string,
	options: TsrxTypeServiceOptions = {},
): MarklessTsrxTypeServiceResult {
	return marklessTsxFor(compileEditorSource(source, filename, options, false), source, filename, false);
}

function marklessTsxFor(
	selection: EditorSourceSelection,
	source: string,
	filename: string,
	completeTypedTags = true,
): MarklessTsrxTypeServiceResult {
	const result = selection.result;
	// The TSRX tools read the tree at authored offsets, like the mappings, so a recovered tree's positions cross over here.
	if (selection.source !== source)
		moveTreeToAuthoredOffsets(result.sourceAst, selection.toAuthoredOffset);
	addImportClauseInteriorMappings(result, source);
	const typedTagStarts = escapeMarkupTextLessThan(result);
	if (completeTypedTags) for (const offset of typedTagStarts) completeTagNameAt(result, offset);
	return {
		...result,
		cssMappings: result.cssMappings.map((mapping, index) => ({
			...mapping,
			data: {
				...mapping.data,
				customData: {
					...mapping.data.customData,
					embeddedId: `style-${fnv1a(filename)}-${index}`,
				},
			},
		})),
	};
}

// The editor host carries this id in a URI authority, which lowercases on parse, so the
// id must stay within [a-z0-9_-] or the host's embedded-code lookup misses.
function fnv1a(text: string): string {
	let hash = 0x811c9dc5;
	for (let index = 0; index < text.length; index++) {
		hash ^= text.charCodeAt(index);
		hash = Math.imul(hash, 0x01000193) >>> 0;
	}
	return hash.toString(16).padStart(8, '0');
}

export type EditorSourceSelection = {
	readonly result: MarklessTsrxTypeServiceResult;
	readonly source: string;
	readonly translateOffset: (offset: number) => number;
	/**
	 * The inverse of `translateOffset`: a `source`/`result.sourceAst` offset back to the
	 * authored source. `result.mappings` and `result.cssMappings` are already authored-space,
	 * so anything correlating an AST position with a mapping has to come through here.
	 */
	readonly toAuthoredOffset: (offset: number) => number;
};

/**
 * Compile authored or classifier TSRX without admitting a truncated loose parse.
 * Candidates are cumulative, and only the first candidate without parser diagnostics
 * may replace the original result.
 */
export function compileEditorSource(
	source: string,
	fileName: string,
	options: TsrxTypeServiceOptions = {},
	recoverPartialSource = true,
): EditorSourceSelection {
	let original: MarklessTsrxTypeServiceResult | undefined;
	let originalError: unknown;
	try {
		original = compileTsrxForTypeService(source, fileName, options);
		if (original.errors.length === 0) return selectedSource(original, source, []);
		const fatal = original.errors.find((error) => error.type === 'fatal');
		if (!fatal) return selectedSource(original, source, []);
		originalError = fatal;
	} catch (error) {
		originalError = error;
	}
	if (!recoverPartialSource) throw asFatal(originalError);

	let candidate: RecoveryCandidate = { source, edits: [] };
	const attemptedSources = new Set([source]);
	const transformations = [
		removeDanglingMemberDots,
		replaceIncompleteConstructs,
		closeUnclosedTags,
	] as const;
	for (const transform of transformations) {
		candidate = transform(candidate, source, fileName);
		if (attemptedSources.has(candidate.source)) continue;
		attemptedSources.add(candidate.source);
		try {
			const compiled = compileTsrxForTypeService(candidate.source, fileName, options);
			if (compiled.errors.length !== 0) continue;
			markClosedTagsUnclosed(compiled, candidate.edits);
			const reopened = removeInferredClosingTagsFromGenerated(
				compiled,
				candidate.edits,
				options.wrongClosingTags,
			);
			repairSelectedSourceMappings(compiled, candidate.edits);
			// Closing an open tag early can leave a block with two nodes, which is no mistake of the author's.
			const wraps = reopened.length > 0 ? candidate.edits.filter((edit) => edit.wrapsBlock) : [];
			const leftInCode = new Set([...reopened, ...wraps]);
			for (const edit of candidate.edits) {
				if (isMemberAccessToken(edit.deletedText)) {
					const restored = restoreTypedMemberAccess(compiled, edit.offset, edit.deletedText, source);
					if (restored) leftInCode.add(edit);
				} else if (edit.deletedText === '@' && edit.replacement.trim() === '') {
					mapRemovedConstructStart(compiled, edit.offset);
				} else if (edit.deletedText === '<') {
					completeTagNameAt(compiled, edit.offset);
				}
			}
			if (leftInCode.size < candidate.edits.length)
				compiled.repairedError = firstErrorAfter([...leftInCode], source, fileName);
			return selectedSource(compiled, candidate.source, candidate.edits);
		} catch {
			// Continue to the next cumulative, source-preserving recovery shape.
		}
	}

	throw asFatal(originalError);
}

/** The first syntax error that these repairs alone do not settle. */
function firstErrorAfter(
	repairs: readonly RecoveryEdit[],
	source: string,
	fileName: string,
): RepairedError | undefined {
	const partial = withRecoveryEdits({ source, edits: [] }, source, repairs);
	const errors: MarklessCompileError[] = [];
	parseModule(partial.source, fileName, { collect: true, errors });
	const fatal = errors.find((error) => error.type === 'fatal');
	if (!fatal) return;
	const authored = (offset: number | undefined) =>
		offset === undefined ? offset : selectedOffsetToOriginal(offset, partial.edits);
	return { message: fatal.message, pos: authored(fatal.pos), end: authored(fatal.end) };
}

function asFatal(error: unknown): unknown {
	if (error && typeof error === 'object') (error as { type?: 'fatal' }).type = 'fatal';
	return error;
}

function selectedSource(
	result: MarklessTsrxTypeServiceResult,
	source: string,
	edits: readonly RecoveryEdit[],
): EditorSourceSelection {
	return {
		result,
		source,
		translateOffset: (offset) => originalOffsetToSelected(offset, edits),
		toAuthoredOffset: (offset) => selectedOffsetToOriginal(offset, edits),
	};
}

type AstNode = {
	readonly type: string;
	readonly start?: number;
	readonly end?: number;
	readonly specifiers?: readonly AstNode[];
	readonly source?: AstNode;
	readonly body?: readonly AstNode[];
};

/**
 * Map the whitespace inside an import clause's braces, not just the specifier tokens.
 * A caret parked at `import { | Nav }` sits between mapped tokens, and TypeScript also
 * inserts an auto-imported name at that interior position, so both need a mapping that
 * covers the gap.
 */
function addImportClauseInteriorMappings(
	compiled: MarklessTsrxTypeServiceResult,
	source: string,
): void {
	const program = compiled.sourceAst as AstNode | undefined;
	if (program?.type !== 'Program') return;
	// Array.isArray narrows a readonly array to any[], so the node type is restored here.
	const body: readonly AstNode[] = Array.isArray(program.body) ? program.body : [];

	for (const declaration of body) {
		if (declaration.type !== 'ImportDeclaration') continue;
		const specifiers: readonly AstNode[] = Array.isArray(declaration.specifiers)
			? declaration.specifiers
			: [];
		const namedSpecifiers = specifiers.filter(
			(specifier) => specifier.type === 'ImportSpecifier',
		);
		if (namedSpecifiers.length === 0) {
			mapEmptyImportBraces(compiled, source, declaration);
			continue;
		}
		const rawFirst = namedSpecifiers[0];
		const rawLast = namedSpecifiers.at(-1);
		if (
			rawFirst?.start === undefined ||
			rawFirst.end === undefined ||
			rawLast?.end === undefined
		)
			continue;

		const first = { start: rawFirst.start, end: rawFirst.end };
		const last = { end: rawLast.end };
		const declarationStart = declaration.start ?? 0;
		const declarationEnd = declaration.end ?? source.length;

		let openBrace = first.start - 1;
		while (openBrace >= declarationStart && /\s/.test(source[openBrace] ?? '')) {
			openBrace -= 1;
		}
		let closeBrace = last.end;
		while (closeBrace < declarationEnd) {
			const character = source[closeBrace];
			if (character === '}') break;
			if (character !== ',' && !/\s/.test(character ?? '')) break;
			closeBrace += 1;
		}
		if (source[openBrace] !== '{' || source[closeBrace] !== '}') continue;

		const tokenMapping = compiled.mappings.find((mapping) => {
			const mappingStart = mapping.sourceOffsets[0];
			const mappingEnd = mappingStart + mapping.lengths[0];
			return mappingStart < first.end && mappingEnd > first.start;
		});
		if (!tokenMapping) continue;

		const sourceStart = openBrace + 1;
		const sourceLength = closeBrace - sourceStart;
		const offsetDelta = tokenMapping.generatedOffsets[0] - tokenMapping.sourceOffsets[0];
		const generatedStart = sourceStart + offsetDelta;
		const sourceText = source.slice(sourceStart, closeBrace);
		const generatedText = compiled.code.slice(generatedStart, generatedStart + sourceLength);
		if (sourceText !== generatedText) continue;

		compiled.mappings.push({
			sourceOffsets: [sourceStart],
			generatedOffsets: [generatedStart],
			lengths: [sourceLength],
			generatedLengths: [sourceLength],
			data: { ...tokenMapping.data },
		});
	}
}

// `import { }` has no specifier to map by, so its braces map beside the module name that follows them.
function mapEmptyImportBraces(
	compiled: MarklessTsrxTypeServiceResult,
	source: string,
	declaration: AstNode,
): void {
	const moduleName = declaration.source;
	if (moduleName?.start === undefined || declaration.start === undefined) return;
	const clause = /\{\s*\}(?=\s*from\s*$)/.exec(source.slice(declaration.start, moduleName.start));
	if (!clause) return;
	const moduleNameStart = moduleName.start;
	const mapping = compiled.mappings.find(
		(candidate) =>
			candidate.sourceOffsets[0] <= moduleNameStart &&
			candidate.sourceOffsets[0] + candidate.lengths[0] > moduleNameStart,
	);
	if (!mapping) return;
	const sourceStart = declaration.start + clause.index;
	const generatedStart = sourceStart + mapping.generatedOffsets[0] - mapping.sourceOffsets[0];
	const length = clause[0].length;
	if (compiled.code.slice(generatedStart, generatedStart + length) !== clause[0]) return;
	compiled.mappings.push({
		sourceOffsets: [sourceStart],
		generatedOffsets: [generatedStart],
		lengths: [length],
		generatedLengths: [length],
		data: { ...typedConstructStartData, customData: {} },
	});
}

/**
 * A `<` that cannot open a tag is literal text in TSRX markup, but TSX has no such
 * rule and reads it as a malformed tag, so the emitted document would not parse.
 * Rewrite each one to the `&lt;` entity and move the mappings that follow along by
 * the three characters it adds - the same generated-code edit `restoreTypedMemberAccess`
 * makes for a dot. Returns where each one is in the authored source.
 */
function escapeMarkupTextLessThan(compiled: MarklessTsrxTypeServiceResult): number[] {
	const textSpans = markupTextSpans(compiled.sourceAst);
	if (textSpans.length === 0) return [];

	const positions = new Set<number>();
	const authored = new Set<number>();
	for (const mapping of compiled.mappings) {
		const sourceStart = mapping.sourceOffsets[0];
		const inText = textSpans.some(
			(span) => sourceStart >= span.start && sourceStart < span.end,
		);
		if (!inText) continue;
		const generatedStart = mapping.generatedOffsets[0];
		const generated = compiled.code.slice(
			generatedStart,
			generatedStart + mapping.generatedLengths[0],
		);
		let index = generated.indexOf('<');
		while (index !== -1) {
			positions.add(generatedStart + index);
			if (mapping.lengths[0] === mapping.generatedLengths[0]) authored.add(sourceStart + index);
			index = generated.indexOf('<', index + 1);
		}
	}

	for (const position of [...positions].sort((left, right) => right - left)) {
		compiled.code = `${compiled.code.slice(0, position)}&lt;${compiled.code.slice(position + 1)}`;
		for (const mapping of compiled.mappings) {
			const generatedStart = mapping.generatedOffsets[0];
			if (generatedStart > position) mapping.generatedOffsets[0] += 3;
			else if (generatedStart + mapping.generatedLengths[0] > position) {
				mapping.generatedLengths[0] += 3;
			}
		}
	}
	return [...authored];
}

/**
 * A `<` typed on its own names no tag yet, so the emitted markup holds none to complete. It maps to
 * the `<` of a tag after the module's code instead, where TypeScript offers the tag names in scope.
 */
function completeTagNameAt(compiled: MarklessTsrxTypeServiceResult, offset: number): void {
	const mappings: TsrxCodeMapping[] = [];
	for (const mapping of compiled.mappings) {
		const start = mapping.sourceOffsets[0];
		const end = start + mapping.lengths[0];
		if (!mapping.data.completion || start > offset + 1 || end <= offset) mappings.push(mapping);
		else mappings.push({ ...mapping, data: { ...mapping.data, completion: false } });
	}
	compiled.mappings = mappings;
	const tag = '\n;< b/>;';
	compiled.mappings.push({
		sourceOffsets: [offset],
		generatedOffsets: [compiled.code.length + tag.indexOf('<')],
		lengths: [1],
		generatedLengths: [1],
		data: { ...typedConstructStartData, customData: {} },
	});
	compiled.code += tag;
}

function moveTreeToAuthoredOffsets(
	tree: unknown,
	toAuthoredOffset: (offset: number) => number,
): void {
	const seen = new Set<unknown>();
	const visit = (node: unknown): void => {
		if (!node || typeof node !== 'object' || seen.has(node)) return;
		seen.add(node);
		if (Array.isArray(node)) {
			for (const entry of node) visit(entry);
			return;
		}
		const positioned = node as { start?: unknown; end?: unknown };
		if (typeof positioned.start === 'number')
			positioned.start = toAuthoredOffset(positioned.start);
		if (typeof positioned.end === 'number') positioned.end = toAuthoredOffset(positioned.end);
		for (const [key, value] of Object.entries(node)) {
			if (key !== 'loc' && key !== 'metadata') visit(value);
		}
	};
	visit(tree);
}

function markupTextSpans(sourceAst: unknown): Array<{ start: number; end: number }> {
	const spans: Array<{ start: number; end: number }> = [];
	const seen = new Set<unknown>();
	const visit = (node: unknown): void => {
		if (!node || typeof node !== 'object' || seen.has(node)) return;
		seen.add(node);
		if (Array.isArray(node)) {
			for (const entry of node) visit(entry);
			return;
		}
		const candidate = node as { type?: unknown; start?: unknown; end?: unknown };
		if (
			candidate.type === 'JSXText' &&
			typeof candidate.start === 'number' &&
			typeof candidate.end === 'number'
		) {
			spans.push({ start: candidate.start, end: candidate.end });
		}
		for (const [key, value] of Object.entries(node)) {
			if (key === 'loc' || key === 'metadata') continue;
			visit(value);
		}
	};
	visit(sourceAst);
	return spans;
}

type RecoveryEdit = {
	readonly offset: number;
	readonly deletedText: string;
	readonly replacement: string;
	/** The replacement is the closing tag of an element or fragment the author left open. */
	readonly closesAuthoredTag?: true;
	/** The replacement wraps a block's nodes in one fragment. */
	readonly wrapsBlock?: true;
};

type RecoveryCandidate = {
	readonly source: string;
	readonly edits: readonly RecoveryEdit[];
};

const isMemberAccessToken = (text: string): boolean => text === '.' || text === '?.';

// The parser reports one stop at a time, so each removal is reparsed until no member access stops it.
const unfinishedMemberAccessLimit = 16;

function removeDanglingMemberDots(
	candidate: RecoveryCandidate,
	originalSource: string,
	fileName: string,
): RecoveryCandidate {
	let recovered = withRecoveryEdits(
		candidate,
		originalSource,
		danglingMemberDotPositions(candidate.source).map((offset) => ({
			offset: selectedOffsetToOriginal(offset, candidate.edits),
			deletedText: '.',
			replacement: '',
		})),
	);
	for (let round = 0; round < unfinishedMemberAccessLimit; round++) {
		const edits = unfinishedMemberAccesses(recovered.source, fileName).map((span) => ({
			offset: selectedOffsetToOriginal(span.start, recovered.edits),
			deletedText: recovered.source.slice(span.start, span.end),
			replacement: '',
		}));
		if (edits.length === 0) break;
		recovered = withRecoveryEdits(recovered, originalSource, edits);
	}
	return recovered;
}

function replaceIncompleteConstructs(
	candidate: RecoveryCandidate,
	originalSource: string,
): RecoveryCandidate {
	const edits: RecoveryEdit[] = [];
	for (const match of candidate.source.matchAll(/@(?![\w{])/g)) {
		const offset = match.index;
		const lineStart = candidate.source.lastIndexOf('\n', offset - 1) + 1;
		const lineBefore = candidate.source.slice(lineStart, offset);
		const trimmedBefore = candidate.source.slice(Math.max(0, offset - 96), offset).trimEnd();
		let replacement = '@{}';
		const after = candidate.source.slice(offset + 1).trimStart();
		if (lineStart === offset) replacement = '0';
		// A lone `@` before the node a block renders holds no construct; a code block there would be a second node.
		else if (/^\s*$/.test(lineBefore) && (after.startsWith('<') || after.startsWith('@')))
			replacement = ' ';
		else if ('=+-*/%?:,('.includes(trimmedBefore.at(-1) ?? '')) replacement = '0';
		else if (/@try\b/.test(lineBefore)) replacement = '@pending {}';
		// After an @if or @for only its own clause can follow, so a code block there would be a second node.
		else if (/@(?:if|for)\b/.test(lineBefore) && trimmedBefore.endsWith('}')) replacement = ' ';
		else if (/@switch\b/.test(lineBefore)) replacement = '@default: {}';
		edits.push({
			offset: selectedOffsetToOriginal(offset, candidate.edits),
			deletedText: '@',
			replacement,
		});
	}
	return withRecoveryEdits(candidate, originalSource, edits);
}

// The parser reports one stop at a time, so each repair is made and the source reparsed.
const openTagRoundLimit = 32;

/**
 * Close each tag the author left open where the parser says it ends, and end an opening tag still
 * being typed (`<ui.`, `<ui.it`) as a self-closing one so its name completes. A closed tag that leaves a
 * block rendering two nodes, as the author's file will once the editor closes it, has the two
 * wrapped in a fragment so the rest of the file still compiles.
 */
function closeUnclosedTags(
	candidate: RecoveryCandidate,
	originalSource: string,
	fileName: string,
): RecoveryCandidate {
	let recovered = candidate;
	for (let round = 0; round < openTagRoundLimit; round++) {
		const stop = openTagStop(recovered.source, fileName);
		if (!stop) break;
		let edits = recovered.edits;
		if (stop.kind === 'nameless-tag') {
			const removal = { offset: selectedOffsetToOriginal(stop.offset, edits), deletedText: '<', replacement: ' ' };
			recovered = withRecoveryEdits(recovered, originalSource, [removal]);
			continue;
		}
		for (const insertion of stopInsertions(stop).toSorted((left, right) => right.at - left.at))
			edits = insertedAt(edits, insertion);
		recovered = withRecoveryEdits({ source: recovered.source, edits: [] }, originalSource, edits);
	}
	return recovered;
}

type Insertion = {
	readonly at: number;
	readonly replacement: string;
	readonly closesAuthoredTag?: true;
	readonly wrapsBlock?: true;
};

function stopInsertions(stop: Exclude<OpenTagStop, { kind: 'nameless-tag' }>): Insertion[] {
	switch (stop.kind) {
		case 'unended-opening-tag':
			return [{ at: stop.offset, replacement: '/>' }];
		case 'closing-brace':
			return [{ at: stop.offset, replacement: '}' }];
		case 'closing-tag':
			return [{ at: stop.offset, replacement: stop.closingTag, closesAuthoredTag: true }];
		case 'extra-block-node':
			return [
				{ at: stop.previousStart, replacement: '<>', wrapsBlock: true },
				{ at: stop.end, replacement: '</>', wrapsBlock: true },
			];
	}
}

// Several repairs can land at one authored offset (`/>`, `</>` and `}` at the end of a file), so an insertion keeps its place among them by its offset in the recovered source.
function insertedAt(edits: readonly RecoveryEdit[], { at, ...rest }: Insertion): RecoveryEdit[] {
	const index = selectedStarts(edits).findIndex((start) => start >= at);
	const edit: RecoveryEdit = { offset: selectedOffsetToOriginal(at, edits), deletedText: '', ...rest };
	return index < 0 ? [...edits, edit] : edits.toSpliced(index, 0, edit);
}

function withRecoveryEdits(
	candidate: RecoveryCandidate,
	originalSource: string,
	additional: readonly RecoveryEdit[],
): RecoveryCandidate {
	if (additional.length === 0) return candidate;
	const edits = [...candidate.edits, ...additional].sort(
		(left, right) =>
			left.offset - right.offset || left.deletedText.length - right.deletedText.length,
	);
	let recovered = originalSource;
	for (const edit of edits.toReversed()) {
		recovered = `${recovered.slice(0, edit.offset)}${edit.replacement}${recovered.slice(
			edit.offset + edit.deletedText.length,
		)}`;
	}
	return { source: recovered, edits };
}


/** Takes out the closing tags the repair added, and returns the repairs it took back. */
function removeInferredClosingTagsFromGenerated(
	compiled: MarklessTsrxTypeServiceResult,
	edits: readonly RecoveryEdit[],
	wrongClosingTags = false,
): RecoveryEdit[] {
	const reopened: RecoveryEdit[] = [];
	const starts = selectedStarts(edits);
	for (const [index, edit] of [...edits.entries()].toReversed()) {
		if (!edit.closesAuthoredTag) continue;
		const selectedStart = starts[index]!;
		const selectedEnd = selectedStart + edit.replacement.length;
		const syntheticMappings = compiled.mappings.filter((mapping) => {
			const mappingStart = mapping.sourceOffsets[0];
			const mappingEnd = mappingStart + mapping.lengths[0];
			return mappingStart >= selectedStart && mappingEnd <= selectedEnd;
		});
		if (syntheticMappings.length === 0) continue;
		const generatedStart = Math.min(
			...syntheticMappings.map((mapping) => mapping.generatedOffsets[0]),
		);
		const generatedEnd = Math.max(
			...syntheticMappings.map(
				(mapping) => mapping.generatedOffsets[0] + mapping.generatedLengths[0],
			),
		);
		// A fragment's `</` with no `>` is the only end TypeScript reports as missing and still reads on from.
		const isFragment = edit.replacement === '</>';
		const tag = !wrongClosingTags ? '' : isFragment ? '</' : `${edit.replacement.slice(0, -1)}_>`;
		compiled.code = `${compiled.code.slice(0, generatedStart)}${tag}${compiled.code.slice(
			generatedEnd,
		)}`;
		for (const mapping of [...compiled.mappings, ...compiled.cssMappings]) {
			if (mapping.generatedOffsets[0] >= generatedEnd) {
				mapping.generatedOffsets[0] -= generatedEnd - generatedStart - tag.length;
			}
		}
		reopened.push(edit);
		const openingName = tag && !isFragment && openingNameOf(compiled, selectedStart);
		if (!openingName) continue;
		// TypeScript reports the wrong name, which belongs to the tag the author left open.
		compiled.mappings.push({
			sourceOffsets: [openingName.start],
			generatedOffsets: [generatedStart + '</'.length],
			lengths: [openingName.end - openingName.start],
			generatedLengths: [tag.length - '</>'.length],
			data: wrongNameData,
		});
	}
	return reopened;
}

const wrongNameData: TsrxCodeMapping['data'] = {
	verification: true,
	completion: false,
	semantic: false,
	navigation: false,
	structure: false,
	format: false,
	customData: { wrongName: true },
};

function openingNameOf(compiled: MarklessTsrxTypeServiceResult, closingStart: number) {
	for (const node of findAll(compiled.sourceAst, 'JSXElement'))
		if (node.type === 'JSXElement' && node.closingElement?.start === closingStart)
			return node.openingElement.name;
}

// The TSRX tools read `unclosed` to tell a tag the author still has to close from one already closed.
function markClosedTagsUnclosed(
	compiled: MarklessTsrxTypeServiceResult,
	edits: readonly RecoveryEdit[],
): void {
	const starts = selectedStarts(edits);
	const insertedClosings = new Set(
		edits.flatMap((edit, index) => (edit.closesAuthoredTag ? [starts[index]!] : [])),
	);
	if (insertedClosings.size === 0) return;
	const seen = new Set<unknown>();
	const visit = (node: unknown): void => {
		if (!node || typeof node !== 'object' || seen.has(node)) return;
		seen.add(node);
		if (Array.isArray(node)) {
			for (const entry of node) visit(entry);
			return;
		}
		const element = node as {
			closingElement?: { start?: number } | null;
			closingFragment?: { start?: number } | null;
			unclosed?: boolean;
		};
		const closingStart = (element.closingElement ?? element.closingFragment)?.start;
		if (closingStart !== undefined && insertedClosings.has(closingStart))
			element.unclosed = true;
		for (const [key, value] of Object.entries(node)) {
			if (key === 'loc' || key === 'metadata') continue;
			visit(value);
		}
	};
	visit(compiled.sourceAst);
}

// Where each edit's replacement starts in the recovered source; edits at one offset stack in order.
function selectedStarts(edits: readonly RecoveryEdit[]): number[] {
	let shift = 0;
	return edits.map((edit) => {
		const start = edit.offset + shift;
		shift += edit.replacement.length - edit.deletedText.length;
		return start;
	});
}

function repairSelectedSourceMappings(
	compiled: MarklessTsrxTypeServiceResult,
	edits: readonly RecoveryEdit[],
): void {
	const authoredSegments = selectedAuthoredSegments(edits);
	compiled.mappings = translateMappings(compiled.mappings, authoredSegments);
	compiled.cssMappings = translateMappings(compiled.cssMappings, authoredSegments);
}

type AuthoredSegment = {
	readonly selectedStart: number;
	readonly selectedEnd: number;
	readonly originalStart: number;
};

function selectedAuthoredSegments(edits: readonly RecoveryEdit[]): AuthoredSegment[] {
	const segments: AuthoredSegment[] = [];
	let originalCursor = 0;
	let selectedCursor = 0;
	for (const edit of edits) {
		if (edit.offset > originalCursor) {
			const length = edit.offset - originalCursor;
			segments.push({
				selectedStart: selectedCursor,
				selectedEnd: selectedCursor + length,
				originalStart: originalCursor,
			});
			selectedCursor += length;
		}
		const authoredReplacementLength = Math.min(
			edit.deletedText.length,
			edit.replacement.length,
		);
		if (authoredReplacementLength > 0) {
			segments.push({
				selectedStart: selectedCursor,
				selectedEnd: selectedCursor + authoredReplacementLength,
				originalStart: edit.offset,
			});
		}
		selectedCursor += edit.replacement.length;
		originalCursor = edit.offset + edit.deletedText.length;
	}
	segments.push({
		selectedStart: selectedCursor,
		selectedEnd: Number.POSITIVE_INFINITY,
		originalStart: originalCursor,
	});
	return segments;
}

function translateMappings(
	mappings: readonly TsrxCodeMapping[],
	segments: readonly AuthoredSegment[],
): TsrxCodeMapping[] {
	const translated: TsrxCodeMapping[] = [];
	for (const mapping of mappings) {
		const sourceStart = mapping.sourceOffsets[0];
		const sourceEnd = sourceStart + mapping.lengths[0];
		for (const segment of segments) {
			const start = Math.max(sourceStart, segment.selectedStart);
			const end = Math.min(sourceEnd, segment.selectedEnd);
			if (end <= start) continue;
			const relativeStart = start - sourceStart;
			const relativeEnd = end - sourceStart;
			const generatedStart =
				mapping.generatedOffsets[0] + Math.min(relativeStart, mapping.generatedLengths[0]);
			const generatedEnd =
				mapping.generatedOffsets[0] + Math.min(relativeEnd, mapping.generatedLengths[0]);
			translated.push({
				sourceOffsets: [segment.originalStart + start - segment.selectedStart],
				generatedOffsets: [generatedStart],
				lengths: [end - start],
				generatedLengths: [Math.max(0, generatedEnd - generatedStart)],
				data: { ...mapping.data },
			});
		}
	}
	return translated;
}

function originalOffsetToSelected(offset: number, edits: readonly RecoveryEdit[]): number {
	let translated = offset;
	for (const edit of edits) {
		if (edit.offset >= offset) break;
		translated += edit.replacement.length - edit.deletedText.length;
	}
	return translated;
}

function selectedOffsetToOriginal(offset: number, edits: readonly RecoveryEdit[]): number {
	let shift = 0;
	for (const edit of edits) {
		const selectedStart = edit.offset + shift;
		const selectedEnd = selectedStart + edit.replacement.length;
		if (offset < selectedStart) break;
		if (offset <= selectedEnd) {
			return edit.offset + Math.min(offset - selectedStart, edit.deletedText.length);
		}
		shift += edit.replacement.length - edit.deletedText.length;
	}
	return offset - shift;
}

function danglingMemberDotPositions(source: string): number[] {
	const positions: number[] = [];
	const pattern = /[$#_\u200C\u200D\p{ID_Continue})\]}]\.(?=\s*(?:;|\n|$))/gu;
	for (const match of source.matchAll(pattern)) positions.push(match.index + match[0].length - 1);
	return positions;
}

const typedConstructStartData: TsrxCodeMapping['data'] = {
	verification: false,
	completion: true,
	semantic: false,
	navigation: false,
	structure: false,
	format: false,
	customData: {},
};

// The editor host offers construct snippets only where the cursor maps for completion, so a removed `@` returns inside a generated comment.
function mapRemovedConstructStart(compiled: MarklessTsrxTypeServiceResult, atOffset: number): void {
	let following: TsrxCodeMapping | undefined;
	for (const mapping of compiled.mappings) {
		if (mapping.sourceOffsets[0] <= atOffset) continue;
		if (
			!following ||
			mapping.sourceOffsets[0] < following.sourceOffsets[0] ||
			(mapping.sourceOffsets[0] === following.sourceOffsets[0] &&
				mapping.generatedOffsets[0] < following.generatedOffsets[0])
		) {
			following = mapping;
		}
	}
	const position = following?.generatedOffsets[0] ?? compiled.code.length;
	const comment = '/*@*/';
	compiled.code = `${compiled.code.slice(0, position)}${comment}${compiled.code.slice(position)}`;
	for (const mapping of [...compiled.mappings, ...compiled.cssMappings]) {
		const generatedStart = mapping.generatedOffsets[0];
		if (generatedStart >= position) mapping.generatedOffsets[0] += comment.length;
		else if (generatedStart + mapping.generatedLengths[0] > position) {
			mapping.generatedLengths[0] += comment.length;
		}
	}
	compiled.mappings.push({
		sourceOffsets: [atOffset],
		generatedOffsets: [position + comment.indexOf('@')],
		lengths: [1],
		generatedLengths: [1],
		data: { ...typedConstructStartData, customData: {} },
	});
}

function restoreTypedMemberAccess(
	compiled: MarklessTsrxTypeServiceResult,
	dotPosition: number,
	token: string,
	source: string,
): boolean {
	const dotMapping = compiled.mappings.find((mapping) => {
		if (!mapping.data.completion) return false;
		if (mapping.sourceOffsets[0] + mapping.lengths[0] !== dotPosition) return false;
		const recoveredToken = source.slice(mapping.sourceOffsets[0], dotPosition);
		const generated = compiled.code.slice(
			mapping.generatedOffsets[0],
			mapping.generatedOffsets[0] + mapping.generatedLengths[0],
		);
		return generated === recoveredToken;
	});
	if (!dotMapping) return false;

	const generatedPosition = dotMapping.generatedOffsets[0] + dotMapping.generatedLengths[0];
	compiled.code = `${compiled.code.slice(0, generatedPosition)}${token}${compiled.code.slice(generatedPosition)}`;
	const dotMappingIndex = compiled.mappings.indexOf(dotMapping);
	const insertedMapping: TsrxCodeMapping = {
		sourceOffsets: [dotPosition],
		generatedOffsets: [generatedPosition],
		lengths: [token.length],
		generatedLengths: [token.length],
		data: { ...dotMapping.data },
	};
	compiled.mappings.splice(dotMappingIndex + 1, 0, insertedMapping);

	for (const mapping of [...compiled.mappings, ...compiled.cssMappings]) {
		if (mapping === dotMapping || mapping === insertedMapping) continue;
		if (mapping.generatedOffsets[0] >= generatedPosition) {
			mapping.generatedOffsets[0] += token.length;
		}
	}
	return true;
}
