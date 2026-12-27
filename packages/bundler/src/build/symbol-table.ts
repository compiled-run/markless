import { dirname, join, normalize, relative } from 'pathe';
import { parsePath } from 'ufo';
import { DEBUGGING_PLAYBOOK_HINT, type JavaScriptAstNode } from '@markless/compiler';
import { rootRelativeId } from '../module-id.ts';
import { MARKLESS_VIRTUAL_PREFIX } from '../transform.ts';
import type { MarklessSymbolManifestEntry, MarklessTransformManifest } from '../types.ts';
import { parseChunkCode, spansAnyOffset, textOffsets } from './chunk-ast.ts';
import { childNodes, staticSpecifier } from './dynamic-import-scan.ts';
import { executionLogIdentityOffsets } from './execution-log-hooks.ts';
import { PACK_LOADER_PREFIX } from './pack-loader-names.ts';

type GeneratedChunk = {
	readonly type: 'chunk';
	readonly fileName: string;
	code: string;
	readonly moduleIds: readonly string[];
	readonly facadeModuleId?: string | null;
	readonly exports?: readonly string[];
	readonly imports?: readonly string[];
	readonly dynamicImports?: readonly string[];
	readonly modules?: Readonly<Record<string, { readonly renderedExports: readonly string[] }>>;
};

export type SymbolTableUrlRewriteResult = {
	readonly rewritten: number;
	readonly unresolved: readonly string[];
};

export type SymbolTableIntegrityError = {
	readonly symbolId: string;
	readonly claimedChunk: string;
	readonly reason: string;
};

export type SymbolTableIntegrityResult = {
	readonly verified: number;
	readonly errors: readonly SymbolTableIntegrityError[];
};

const SYMBOL_VIRTUAL_PREFIX = `${MARKLESS_VIRTUAL_PREFIX}symbol:`;
// OXC can emit long string arrays as comma-separated strings followed by split().
const PACKED_SYMBOL_VIRTUAL_LIST_RE =
	/(["'`])((?:virtual:markless:symbol:)[^"'`]+)\1\.split\(\s*(["'`]),\3\s*\)/g;
const SYMBOL_VIRTUAL_STRING_RE = /(["'`])((?:virtual:markless:symbol:)[^"'`]+)\1/g;
const STRING_LIST_SOURCE = String.raw`(?:\[[^\]]*\]|["'\x60][^"'\x60]*["'\x60]\.split\(\s*["'\x60][^"'\x60]*["'\x60]\s*\))`;
const SYMBOL_MANIFEST_TUPLE_RE = new RegExp(
	String.raw`(\[1,(?:null|["'\x60][^"'\x60]*["'\x60]),(?:null|["'\x60][^"'\x60]*["'\x60]),)(${STRING_LIST_SOURCE}),(${STRING_LIST_SOURCE}),(\{[^}]*\})(\])`,
	'g',
);
const STRING_LITERAL_RE = /(["'`])([^"'`]*)\1/g;
// The minifier prints round indexes in exponent form: 1000 as 1e3.
const SYMBOL_ROW_RE = /((?:["'`][^"'`]*["'`])\s*:\s*\[)(\d+(?:e\d+)?)(,\s*\d+(?:e\d+)?\])/g;
const SYMBOL_ROW_CAPTURE_RE = /(["'`])([^"'`]*)\1\s*:\s*\[(\d+(?:e\d+)?),\s*(\d+(?:e\d+)?)\]/g;

export function rewriteGeneratedSymbolTableUrls(
	bundle: Record<string, unknown>,
): SymbolTableUrlRewriteResult {
	const chunks = collectChunks(bundle);
	const symbolFiles = collectGeneratedSymbolFiles(chunks);
	let rewritten = 0;
	const unresolved = new Set<string>();

	for (const chunk of chunks.values()) {
		if (!chunk.code.includes(SYMBOL_VIRTUAL_PREFIX)) continue;
		const result = rewriteSymbolVirtualStrings(chunk, symbolFiles);
		chunk.code = result.code;
		rewritten += result.rewritten;
		for (const id of result.unresolved) unresolved.add(id);
	}

	return { rewritten, unresolved: [...unresolved].sort() };
}

// Computed table imports are absent from the bundler's dynamic-import metadata.
export function scanGeneratedSymbolTableImports(code: string, chunkFileName: string): string[] {
	const imports = new Set<string>();
	for (const match of code.matchAll(SYMBOL_MANIFEST_TUPLE_RE)) {
		for (const specifier of parseStringList(match[2]!) ?? []) {
			if (specifier.startsWith('.')) {
				imports.add(resolveChunkSpecifier(chunkFileName, specifier));
			}
		}
	}
	return [...imports];
}

export function verifyGeneratedSymbolTableRoutes(
	bundle: Record<string, unknown>,
	manifests: Iterable<MarklessTransformManifest>,
	root?: string,
): SymbolTableIntegrityResult {
	const chunks = collectChunks(bundle);
	const errors: SymbolTableIntegrityError[] = [];
	let verified = 0;

	for (const manifest of manifests) {
		if (manifest.symbols.length === 0) continue;
		const resolverChunk = findResolverRouteChunk(
			chunks,
			manifest.resolver.virtualModuleId,
			manifest.symbols,
			root,
		);
		const routeChunk = resolverChunk ?? findSourceChunk(chunks, manifest.source);
		if (!routeChunk) {
			for (const symbol of manifest.symbols) {
				errors.push({
					symbolId: symbol.symbolId,
					claimedChunk: '<missing route chunk>',
					reason: `neither compiler resolver ${manifest.resolver.virtualModuleId} nor source ${manifest.source} was emitted`,
				});
			}
			continue;
		}

		const table = resolverChunk
			? findSymbolTable(
					routeChunk,
					manifest.symbols,
					manifest.resolver.virtualModuleId,
					root,
				)
			: undefined;
		for (const symbol of manifest.symbols) {
			if (!table) {
				const routes = resolverChunk
					? [routeChunk]
					: [routeChunk, ...sourceVariantChunks(chunks, manifest.source, routeChunk)];
				const checked = routes.map((route) => verifyDirectRoute(chunks, route, symbol));
				const directRoute = checked.find((route) => !route.reason) ?? checked[0]!;
				if (directRoute.reason) {
					errors.push({
						symbolId: symbol.symbolId,
						claimedChunk: directRoute.claimedChunk,
						reason: directRoute.reason,
					});
				} else {
					verified++;
				}
				continue;
			}

			const claimedChunk =
				table.literalLoads && table.moduleUrls.length === 0
					? literalTableClaim(table, symbol, routeChunk, errors)
					: tableRouteClaim(table, symbol, routeChunk.fileName, errors);
			if (!claimedChunk) continue;
			const reason =
				table.literalLoads &&
				literalLoadReaches(chunks, routeChunk, table, claimedChunk, symbol)
					? undefined
					: routeTerminationError(chunks, routeChunk, claimedChunk, symbol);
			if (reason) {
				errors.push({ symbolId: symbol.symbolId, claimedChunk, reason });
			} else {
				verified++;
			}
		}
	}

	return { verified, errors };
}

function collectChunks(bundle: Record<string, unknown>): Map<string, GeneratedChunk> {
	const chunks = new Map<string, GeneratedChunk>();
	for (const output of Object.values(bundle)) {
		if (isGeneratedChunk(output)) chunks.set(output.fileName, output);
	}
	return chunks;
}

function collectGeneratedSymbolFiles(
	chunks: ReadonlyMap<string, GeneratedChunk>,
): Map<string, string> {
	const symbolFiles = new Map<string, string>();
	// Retained entry facades own public names that can differ from internal chunk aliases.
	for (const chunk of chunks.values()) {
		const facadeId = chunk.facadeModuleId
			? normalizeVirtualId(chunk.facadeModuleId)
			: undefined;
		if (facadeId?.startsWith(SYMBOL_VIRTUAL_PREFIX)) {
			symbolFiles.set(facadeId, chunk.fileName);
		}
	}
	for (const chunk of chunks.values()) {
		for (const [rawId, module] of Object.entries(chunk.modules ?? {})) {
			const id = normalizeVirtualId(rawId);
			if (!id.startsWith(SYMBOL_VIRTUAL_PREFIX) || symbolFiles.has(id)) continue;
			const exporter = aliasedSymbolExporter(chunks, chunk, module.renderedExports);
			if (exporter) symbolFiles.set(id, exporter.fileName);
		}
		for (const id of chunk.moduleIds.map(normalizeVirtualId)) {
			if (id.startsWith(SYMBOL_VIRTUAL_PREFIX) && !symbolFiles.has(id)) {
				symbolFiles.set(id, chunk.fileName);
			}
		}
	}
	return symbolFiles;
}

// A bundled symbol Rolldown moved into a shared chunk is exported there under an
// internal alias; its public name lives on the chunk that imports and re-exports it.
function aliasedSymbolExporter(
	chunks: ReadonlyMap<string, GeneratedChunk>,
	holder: GeneratedChunk,
	renderedExports: readonly string[],
): GeneratedChunk | undefined {
	if (renderedExports.every((name) => (holder.exports ?? []).includes(name))) return undefined;
	return [...chunks.values()].find(
		(candidate) =>
			candidate !== holder &&
			(candidate.imports ?? []).includes(holder.fileName) &&
			renderedExports.every((name) => (candidate.exports ?? []).includes(name)),
	);
}

type ParsedSymbolTable = {
	// Only packed resolvers name themselves in the table, and they load every row through a literal import.
	readonly literalLoads: boolean;
	readonly identity: string | undefined;
	readonly moduleUrls: readonly string[];
	readonly exportNames: readonly string[];
	readonly exportNameSet: ReadonlySet<string>;
	readonly rows: ReadonlyMap<string, readonly [moduleIndex: number, exportIndex: number]>;
	readonly end: number;
};

function findSymbolTable(
	chunk: GeneratedChunk,
	symbols: readonly MarklessSymbolManifestEntry[],
	resolverId?: string,
	root?: string,
): ParsedSymbolTable | undefined {
	let bestMatch: ParsedSymbolTable | undefined;
	let bestScore = 0;
	const wanted =
		resolverId === undefined ? undefined : rootRelativeId(normalizeVirtualId(resolverId), root);
	for (const table of symbolTables(chunk)) {
		if (
			table.identity !== undefined &&
			wanted !== undefined &&
			rootRelativeId(normalizeVirtualId(table.identity), root) !== wanted
		)
			continue;
		const score = symbols.filter((symbol) => table.exportNameSet.has(symbol.exportName)).length;
		if (score > bestScore) {
			bestMatch = table;
			bestScore = score;
		}
	}
	return bestMatch;
}

// Every resolver packed into a chunk asks for its table, so the chunk's text is searched once for all of them.
const symbolTablesByChunk = new WeakMap<
	GeneratedChunk,
	{ readonly code: string; readonly tables: readonly ParsedSymbolTable[] }
>();

function symbolTables(chunk: GeneratedChunk): readonly ParsedSymbolTable[] {
	const { code } = chunk;
	const known = symbolTablesByChunk.get(chunk);
	if (known?.code === code) return known.tables;
	const tables: ParsedSymbolTable[] = [];
	for (const match of code.matchAll(SYMBOL_MANIFEST_TUPLE_RE)) {
		const identity = match[1]!.match(/,(null|(["'`])([^"'`]*)\2),$/)?.[3];
		const moduleUrls = parseStringList(match[2]!);
		const exportNames = parseStringList(match[3]!);
		if (!moduleUrls || !exportNames) continue;

		const rows = new Map<string, readonly [number, number]>();
		for (const row of match[4]!.matchAll(SYMBOL_ROW_CAPTURE_RE)) {
			rows.set(row[2]!, [Number(row[3]), Number(row[4])]);
		}
		if (rows.size === 0) continue;
		tables.push({
			literalLoads: identity !== undefined,
			identity,
			moduleUrls,
			exportNames,
			exportNameSet: new Set(exportNames),
			rows,
			end: (match.index ?? 0) + match[0].length,
		});
	}
	symbolTablesByChunk.set(chunk, { code, tables });
	return tables;
}

function tableRow(
	table: ParsedSymbolTable,
	symbol: MarklessSymbolManifestEntry,
	resolverFileName: string,
	errors: SymbolTableIntegrityError[],
): readonly [number, number] | undefined {
	const row = table.rows.get(symbol.symbolId);
	if (!row)
		errors.push({
			symbolId: symbol.symbolId,
			claimedChunk: resolverFileName,
			reason: 'emitted symbol table has no row for this compiler symbol',
		});
	return row;
}

function literalTableClaim(
	table: ParsedSymbolTable,
	symbol: MarklessSymbolManifestEntry,
	resolverChunk: GeneratedChunk,
	errors: SymbolTableIntegrityError[],
): string | undefined {
	const row = tableRow(table, symbol, resolverChunk.fileName, errors);
	if (!row) return undefined;
	const claimedChunk = tableLoaderTargets(resolverChunk, table)?.get(symbol.symbolId);
	const exportName = table.exportNames[row[1]];
	if (claimedChunk && exportName === symbol.exportName) return claimedChunk;
	errors.push({
		symbolId: symbol.symbolId,
		claimedChunk: claimedChunk ?? resolverChunk.fileName,
		reason: claimedChunk
			? `emitted symbol table claims export ${exportName ?? `<missing index ${row[1]}>`} instead of ${symbol.exportName}`
			: 'emitted resolver has no loader for this compiler symbol',
	});
	return undefined;
}

type LoaderObject = { readonly start: number; readonly targets: ReadonlyMap<string, string> };
const loaderObjectsByChunk = new WeakMap<
	GeneratedChunk,
	{ code: string; objects: LoaderObject[] }
>();

// A packed resolver loads each symbol through `"<symbol id>": () => import("<chunk>")`, possibly behind Vite's
// preload helper; a loader with no import() reads a module Rolldown placed in the resolver's own chunk.
// Several resolvers can share a chunk and their symbol ids, so a table owns the first loader object after it.
function tableLoaderTargets(
	chunk: GeneratedChunk,
	table: ParsedSymbolTable,
): ReadonlyMap<string, string> | undefined {
	const known = loaderTargetsByTable.get(table);
	if (known) return known.targets;
	const ids = [...table.rows.keys()];
	const targets = loaderObjects(chunk).find(
		(object) => object.start >= table.end && ids.every((id) => object.targets.has(id)),
	)?.targets;
	loaderTargetsByTable.set(table, { targets });
	return targets;
}

// A table belongs to one chunk's exact code, so what it owns never goes stale.
const loaderTargetsByTable = new WeakMap<
	ParsedSymbolTable,
	{ readonly targets: ReadonlyMap<string, string> | undefined }
>();

function loaderObjects(chunk: GeneratedChunk): LoaderObject[] {
	const known = loaderObjectsByChunk.get(chunk);
	if (known?.code === chunk.code) return known.objects;
	const objects: LoaderObject[] = [];
	const parsed = parseChunkCode(chunk.fileName, chunk.code);
	const imports = textOffsets(chunk.code, 'import');
	const arrows = textOffsets(chunk.code, '=>');
	const firstImport = (node: JavaScriptAstNode): string | undefined => {
		if (node.type === 'ImportExpression')
			return staticSpecifier((node as { source?: unknown }).source);
		for (const child of childNodes(node))
			if (spansAnyOffset(imports, child)) {
				const found = firstImport(child);
				if (found !== undefined) return found;
			}
		return undefined;
	};
	const loaderTarget = (property: unknown): [string, string] | undefined => {
		const { type, key, value } = property as {
			type: string;
			key?: { type: string; value?: unknown };
			value?: JavaScriptAstNode & { params?: readonly unknown[] };
		};
		if (
			type !== 'Property' ||
			key?.type !== 'Literal' ||
			typeof key.value !== 'string' ||
			value?.type !== 'ArrowFunctionExpression' ||
			value.params?.length !== 0
		)
			return undefined;
		const specifier = firstImport(value);
		return [
			key.value,
			specifier === undefined
				? chunk.fileName
				: resolveChunkSpecifier(chunk.fileName, specifier),
		];
	};
	const visit = (node: JavaScriptAstNode): void => {
		if (node.type === 'ObjectExpression') {
			const targets = new Map<string, string>();
			for (const property of (node as { properties?: readonly unknown[] }).properties ?? []) {
				const target = loaderTarget(property);
				if (target) targets.set(...target);
			}
			if (targets.size) objects.push({ start: (node as { start: number }).start, targets });
		}
		for (const child of childNodes(node)) if (spansAnyOffset(arrows, child)) visit(child);
	};
	if (!parsed.errors.length) visit(parsed.program as unknown as JavaScriptAstNode);
	objects.sort((a, b) => a.start - b.start);
	loaderObjectsByChunk.set(chunk, { code: chunk.code, objects });
	return objects;
}

function tableRouteClaim(
	table: ParsedSymbolTable,
	symbol: MarklessSymbolManifestEntry,
	resolverFileName: string,
	errors: SymbolTableIntegrityError[],
): string | undefined {
	const row = tableRow(table, symbol, resolverFileName, errors);
	if (!row) return undefined;

	const specifier = table.moduleUrls[row[0]];
	if (!specifier) {
		errors.push({
			symbolId: symbol.symbolId,
			claimedChunk: resolverFileName,
			reason: `emitted symbol table references missing module URL index ${row[0]}`,
		});
		return undefined;
	}
	const exportName = table.exportNames[row[1]];
	if (exportName !== symbol.exportName) {
		errors.push({
			symbolId: symbol.symbolId,
			claimedChunk: resolveChunkSpecifier(resolverFileName, specifier),
			reason: `emitted symbol table claims export ${exportName ?? `<missing index ${row[1]}>`} instead of ${symbol.exportName}`,
		});
		return undefined;
	}
	return resolveChunkSpecifier(resolverFileName, specifier);
}

function verifyDirectRoute(
	chunks: ReadonlyMap<string, GeneratedChunk>,
	routeChunk: GeneratedChunk,
	symbol: MarklessSymbolManifestEntry,
): { readonly claimedChunk: string; readonly reason?: string } {
	const target = findChunkForVirtualId(chunks, symbol.virtualModuleId);
	if (!target) {
		return {
			claimedChunk: '<missing symbol chunk>',
			reason: `generated symbol module ${symbol.virtualModuleId} was not emitted`,
		};
	}
	if (
		target.fileName === routeChunk.fileName &&
		Object.entries(target.modules ?? {}).some(
			([id, module]) =>
				normalizeVirtualId(id) === normalizeVirtualId(symbol.virtualModuleId) &&
				module.renderedExports.includes(symbol.exportName),
		)
	)
		return { claimedChunk: target.fileName };
	if (
		!(target.exports ?? []).includes(symbol.exportName) &&
		!namespacePickReaches(routeChunk, target, symbol) &&
		!packLoaderReaches(routeChunk, target, symbol)
	) {
		return {
			claimedChunk: target.fileName,
			reason: `claimed chunk does not export ${symbol.exportName}`,
		};
	}
	if (
		!dynamicRouteReachesChunk(chunks, routeChunk, target.fileName) &&
		!rewrittenSpecifierRoutesTo(routeChunk, target.fileName)
	) {
		return {
			claimedChunk: target.fileName,
			reason: `source chunk ${routeChunk.fileName} has no emitted dynamic route to the claimed chunk`,
		};
	}
	return { claimedChunk: target.fileName };
}

// A symbol module packed into another chunk is reached as that module's namespace object: the loader must pick it off the import.
function namespacePickReaches(
	routeChunk: GeneratedChunk,
	target: GeneratedChunk,
	symbol: MarklessSymbolManifestEntry,
): boolean {
	if (
		!symbolRenderedExports(target, normalizeVirtualId(symbol.virtualModuleId)).includes(
			symbol.exportName,
		)
	)
		return false;
	const specifier = escapeRegExp(relativeChunkSpecifier(routeChunk.fileName, target.fileName));
	return new RegExp(
		String.raw`import\(\s*(["'\x60])${specifier}\1\s*\)\.then\(\s*\(?\s*([$\w]+)\s*\)?\s*=>\s*\(?\s*(?:\2\.[$\w]+\(\s*\)\s*,\s*)*\2\.[$\w]+\s*\)?\s*\)`,
	).test(routeChunk.code);
}

// A lazy load the facade pass collapsed reads the symbol through a loader the pack exports, not a chunk export.
function packLoaderReaches(
	routeChunk: GeneratedChunk,
	target: GeneratedChunk,
	symbol: MarklessSymbolManifestEntry,
): boolean {
	if (
		!symbolRenderedExports(target, normalizeVirtualId(symbol.virtualModuleId)).includes(
			symbol.exportName,
		) ||
		!new RegExp(String.raw`get\s*(["'\x60]?)${escapeRegExp(symbol.exportName)}\1\s*\(\)`).test(
			target.code,
		) ||
		!routeChunk.code.includes(relativeChunkSpecifier(routeChunk.fileName, target.fileName))
	)
		return false;
	const loader = new RegExp(String.raw`${escapeRegExp(PACK_LOADER_PREFIX)}[\w$]+`, 'g');
	return [...new Set(routeChunk.code.match(loader))].some((name) =>
		target.code.includes(`export function ${name}(`),
	);
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Rolldown's dynamicImports metadata cannot see routes this plugin itself
// creates: the resolver-table rewrite replaces virtual specifiers with final
// chunk URLs AFTER bundling, and facade cleanup removes the chunks that
// carried the metadata edges. The rewritten string in the route chunk's code
// - in exactly the form relativeChunkSpecifier emitted - IS the route.
function rewrittenSpecifierRoutesTo(routeChunk: GeneratedChunk, targetFileName: string): boolean {
	const specifier = relativeChunkSpecifier(routeChunk.fileName, targetFileName);
	return (
		routeChunk.code.includes(JSON.stringify(specifier)) ||
		routeChunk.code.includes(`'${specifier}'`) ||
		routeChunk.code.includes(`\`${specifier}\``)
	);
}

function dynamicRouteReachesChunk(
	chunks: ReadonlyMap<string, GeneratedChunk>,
	start: GeneratedChunk,
	targetFileName: string,
): boolean {
	if (start.fileName === targetFileName) return true;
	if (chunks.has(targetFileName) && (start.dynamicImports ?? []).includes(targetFileName))
		return true;
	let byStart = reachedByChunks.get(chunks);
	if (!byStart) reachedByChunks.set(chunks, (byStart = new Map()));
	let reached = byStart.get(start.fileName);
	if (!reached) byStart.set(start.fileName, (reached = dynamicallyReached(chunks, start)));
	return reached.has(targetFileName);
}

// The symbols of one route chunk all start from it, so what it reaches is walked once per check.
const reachedByChunks = new WeakMap<object, Map<string, ReadonlySet<string>>>();

function dynamicallyReached(
	chunks: ReadonlyMap<string, GeneratedChunk>,
	start: GeneratedChunk,
): ReadonlySet<string> {
	const reached = new Set([start.fileName]);
	const pending = [start];
	for (const chunk of pending)
		for (const fileName of chunk.dynamicImports ?? []) {
			const imported = chunks.get(fileName);
			if (!imported || reached.has(fileName)) continue;
			reached.add(fileName);
			pending.push(imported);
		}
	return reached;
}

function routeTerminationError(
	chunks: ReadonlyMap<string, GeneratedChunk>,
	routeChunk: GeneratedChunk,
	claimedChunk: string,
	symbol: MarklessSymbolManifestEntry,
): string | undefined {
	const target = chunks.get(claimedChunk);
	if (!target) {
		return `claimed chunk was not emitted. ${DEBUGGING_PLAYBOOK_HINT}`;
	}

	const symbolVirtualId = normalizeVirtualId(symbol.virtualModuleId);
	if (!chunkOrReexportChainContainsSymbol(chunks, target, symbolVirtualId, symbol.exportName)) {
		return `claimed chunk does not contain its generated symbol module ${symbol.virtualModuleId} or a live re-export chain to it. ${DEBUGGING_PLAYBOOK_HINT}`;
	}
	if (
		!(target.exports ?? []).includes(symbol.exportName) &&
		!packLoaderReaches(routeChunk, target, symbol)
	) {
		return `claimed chunk does not export ${symbol.exportName}. ${DEBUGGING_PLAYBOOK_HINT}`;
	}
	return undefined;
}

function chunkOrReexportChainContainsSymbol(
	chunks: ReadonlyMap<string, GeneratedChunk>,
	start: GeneratedChunk,
	virtualId: string,
	exportName: string,
): boolean {
	const pending = [start];
	const visited = new Set<string>();
	while (pending.length > 0) {
		const chunk = pending.shift()!;
		if (visited.has(chunk.fileName)) continue;
		visited.add(chunk.fileName);
		if (namesVirtualId(chunk, virtualId) && (chunk.exports ?? []).includes(exportName)) {
			return true;
		}
		if (!(chunk.exports ?? []).includes(exportName)) continue;
		for (const importedFileName of chunk.imports ?? []) {
			const imported = chunks.get(importedFileName);
			if (!imported) continue;
			if (
				aliasedSymbolExporter(
					chunks,
					imported,
					symbolRenderedExports(imported, virtualId),
				) === chunk
			)
				return true;
			if ((imported.exports ?? []).includes(exportName)) pending.push(imported);
		}
	}
	return false;
}

// Every symbol of every resolver asks its chunks again, so each chunk's ids are normalized once.
const renderedExportsByModules = new WeakMap<object, Map<string, readonly string[]>>();
const normalizedIdsByModuleIds = new WeakMap<readonly string[], ReadonlySet<string>>();

function symbolRenderedExports(chunk: GeneratedChunk, virtualId: string): readonly string[] {
	if (!chunk.modules) return [];
	let byId = renderedExportsByModules.get(chunk.modules);
	if (!byId) {
		byId = new Map();
		for (const [rawId, module] of Object.entries(chunk.modules)) {
			const id = normalizeVirtualId(rawId);
			if (!byId.has(id)) byId.set(id, module.renderedExports);
		}
		renderedExportsByModules.set(chunk.modules, byId);
	}
	return byId.get(virtualId) ?? [];
}

function holdsModule(chunk: GeneratedChunk, normalizedId: string): boolean {
	let ids = normalizedIdsByModuleIds.get(chunk.moduleIds);
	if (!ids) {
		ids = new Set(chunk.moduleIds.map(normalizeVirtualId));
		normalizedIdsByModuleIds.set(chunk.moduleIds, ids);
	}
	return ids.has(normalizedId);
}

// Rolldown leaves a pure re-export facade for an entry it packed into another chunk; the route is the chunk holding it.
function findSourceChunk(
	chunks: ReadonlyMap<string, GeneratedChunk>,
	source: string,
): GeneratedChunk | undefined {
	const chunk = findChunkForVirtualId(chunks, source);
	const normalized = normalizeVirtualId(source);
	if (!chunk || holdsModule(chunk, normalized)) return chunk;
	return chunksByModule(chunks).holders.get(normalized)?.[0] ?? chunk;
}

// `page.tsui?markless-symbols` loads the symbols where the page's own module is left with none to load.
function sourceVariantChunks(
	chunks: ReadonlyMap<string, GeneratedChunk>,
	source: string,
	except: GeneratedChunk,
): GeneratedChunk[] {
	const normalized = normalizeVirtualId(source);
	return [...chunks.values()].filter(
		(chunk) =>
			chunk !== except &&
			Object.keys(chunk.modules ?? {}).some(
				(id) => parsePath(normalizeVirtualId(id)).pathname === normalized,
			),
	);
}

function literalLoadReaches(
	chunks: ReadonlyMap<string, GeneratedChunk>,
	resolverChunk: GeneratedChunk,
	table: ParsedSymbolTable,
	claimedChunk: string,
	symbol: MarklessSymbolManifestEntry,
): boolean {
	const target = chunks.get(claimedChunk);
	if (!target || !tableLoaderTargets(resolverChunk, table)?.has(symbol.symbolId)) return false;
	return (
		symbolRenderedExports(target, normalizeVirtualId(symbol.virtualModuleId)).includes(
			symbol.exportName,
		) &&
		(target === resolverChunk || dynamicRouteReachesChunk(chunks, resolverChunk, claimedChunk))
	);
}

function findChunkForVirtualId(
	chunks: ReadonlyMap<string, GeneratedChunk>,
	virtualId: string,
): GeneratedChunk | undefined {
	const normalized = normalizeVirtualId(virtualId);
	const { facades, holders } = chunksByModule(chunks);
	return facades.get(normalized)?.[0] ?? holders.get(normalized)?.[0];
}

type ChunksByModule = {
	readonly facades: ReadonlyMap<string, readonly GeneratedChunk[]>;
	readonly holders: ReadonlyMap<string, readonly GeneratedChunk[]>;
	/** Facade or holder, in the bundle's order. */
	readonly naming: ReadonlyMap<string, readonly GeneratedChunk[]>;
};
const modulesByChunks = new WeakMap<object, ChunksByModule>();

// One check moves no module between chunks, so where each module landed is indexed once for all its symbols.
function chunksByModule(chunks: ReadonlyMap<string, GeneratedChunk>): ChunksByModule {
	const known = modulesByChunks.get(chunks);
	if (known) return known;
	const facades = new Map<string, GeneratedChunk[]>();
	const holders = new Map<string, GeneratedChunk[]>();
	const naming = new Map<string, GeneratedChunk[]>();
	const add = (index: Map<string, GeneratedChunk[]>, id: string, chunk: GeneratedChunk) => {
		const list = index.get(id);
		if (list) list.push(chunk);
		else index.set(id, [chunk]);
	};
	for (const chunk of chunks.values()) {
		const held = new Set(chunk.moduleIds.map(normalizeVirtualId));
		for (const id of held) add(holders, id, chunk);
		const facade = chunk.facadeModuleId ? normalizeVirtualId(chunk.facadeModuleId) : undefined;
		if (facade !== undefined) add(facades, facade, chunk);
		for (const id of facade === undefined ? held : new Set([...held, facade]))
			add(naming, id, chunk);
	}
	const index = { facades, holders, naming };
	modulesByChunks.set(chunks, index);
	return index;
}

function findResolverRouteChunk(
	chunks: ReadonlyMap<string, GeneratedChunk>,
	virtualId: string,
	symbols: readonly MarklessSymbolManifestEntry[],
	root: string | undefined,
): GeneratedChunk | undefined {
	const normalized = normalizeVirtualId(virtualId);
	const candidates = chunksByModule(chunks).naming.get(normalized) ?? [];
	return (
		candidates.find((chunk) => !!findSymbolTable(chunk, symbols, virtualId, root)) ??
		candidates.find((chunk) => holdsModule(chunk, normalized)) ??
		candidates[0]
	);
}

function resolveChunkSpecifier(importerFileName: string, specifier: string): string {
	if (!specifier.startsWith('.')) return normalize(specifier);
	return normalize(join(dirname(importerFileName), specifier));
}

function namesVirtualId(chunk: GeneratedChunk, normalizedId: string): boolean {
	return (
		(!!chunk.facadeModuleId && normalizeVirtualId(chunk.facadeModuleId) === normalizedId) ||
		holdsModule(chunk, normalizedId)
	);
}

function rewriteSymbolVirtualStrings(
	chunk: GeneratedChunk,
	symbolFiles: ReadonlyMap<string, string>,
): {
	readonly code: string;
	readonly rewritten: number;
	readonly unresolved: readonly string[];
} {
	let rewritten = 0;
	const unresolved = new Set<string>();
	const expanded = chunk.code.replace(
		PACKED_SYMBOL_VIRTUAL_LIST_RE,
		(match, _quote: string, packedVirtualIds: string) => {
			const ids = packedVirtualIds.split(',');
			if (ids.length < 2 || ids.some((id) => !id.startsWith(SYMBOL_VIRTUAL_PREFIX)))
				return match;
			return JSON.stringify(ids);
		},
	);
	const executionIdentities = executionLogIdentityOffsets(expanded, chunk.fileName);
	const code = compactSymbolManifestTables(
		expanded.replace(
			SYMBOL_VIRTUAL_STRING_RE,
			(match, _quote: string, virtualId: string, offset: number) => {
				if (executionIdentities.has(offset)) return match;
				const fileName = symbolFiles.get(virtualId);
				if (!fileName) {
					unresolved.add(virtualId);
					return match;
				}

				rewritten++;
				return JSON.stringify(relativeChunkSpecifier(chunk.fileName, fileName));
			},
		),
	);

	return { code, rewritten, unresolved: [...unresolved] };
}

function compactSymbolManifestTables(code: string): string {
	return code.replace(
		SYMBOL_MANIFEST_TUPLE_RE,
		(
			match,
			prefix: string,
			moduleUrlsSource: string,
			exportNamesSource: string,
			symbolRowsSource: string,
			suffix: string,
		) => {
			const moduleUrls = parseStringArray(moduleUrlsSource);
			if (!moduleUrls) return match;

			const nextModuleUrls: string[] = [];
			const moduleIndexMap = new Map<number, number>();
			const seen = new Map<string, number>();
			for (const [index, moduleUrl] of moduleUrls.entries()) {
				let nextIndex = seen.get(moduleUrl);
				if (nextIndex === undefined) {
					nextIndex = nextModuleUrls.length;
					seen.set(moduleUrl, nextIndex);
					nextModuleUrls.push(moduleUrl);
				}
				moduleIndexMap.set(index, nextIndex);
			}
			if (nextModuleUrls.length === moduleUrls.length) return match;

			const nextSymbolRows = symbolRowsSource.replace(
				SYMBOL_ROW_RE,
				(rowMatch, rowPrefix: string, moduleIndexSource: string, rowSuffix: string) => {
					const moduleIndex = Number(moduleIndexSource);
					const nextModuleIndex = moduleIndexMap.get(moduleIndex);
					if (nextModuleIndex === undefined) return rowMatch;
					return `${rowPrefix}${nextModuleIndex}${rowSuffix}`;
				},
			);

			return `${prefix}${JSON.stringify(nextModuleUrls)},${exportNamesSource},${nextSymbolRows}${suffix}`;
		},
	);
}

function parseStringArray(source: string): string[] | undefined {
	const values: string[] = [];
	let end = 1;
	for (const match of source.matchAll(STRING_LITERAL_RE)) {
		values.push(match[2]!);
		end = (match.index ?? 0) + match[0].length;
	}

	if (source.slice(end).trim() !== ']') return undefined;
	return values;
}

function parseStringList(source: string): string[] | undefined {
	if (source.startsWith('[')) return parseStringArray(source);
	const packed = source.match(/^(["'`])([^"'`]*)\1\.split\(\s*(["'`])([^"'`]*)\3\s*\)$/);
	return packed ? packed[2]!.split(packed[4]!) : undefined;
}

function relativeChunkSpecifier(importerFileName: string, targetFileName: string): string {
	const value = relative(dirname(importerFileName), targetFileName).replaceAll('\\', '/');
	return value.startsWith('.') ? value : `./${value}`;
}

function isGeneratedChunk(value: unknown): value is GeneratedChunk {
	if (!value || typeof value !== 'object') return false;
	const chunk = value as Partial<GeneratedChunk> & { readonly type?: unknown };
	return (
		chunk.type === 'chunk' &&
		typeof chunk.fileName === 'string' &&
		typeof chunk.code === 'string' &&
		Array.isArray(chunk.moduleIds)
	);
}

function normalizeVirtualId(id: string): string {
	return id.startsWith('\0') ? id.slice(1) : id;
}
