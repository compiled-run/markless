import { protocolGlobalEvent } from '@markless/serializer/protocol-global-events';
import { factorRenderDataLiterals } from './render-data-literals.ts';
import { dirname, isAbsolute, resolve } from 'pathe';
import { transformSync } from 'rolldown/utils';
import { parse, walk, type Node, type Program } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { sourceForModuleId } from './module-id.ts';
import {
	artifactChildCandidates,
	collectTsrxModuleDiagnostics,
	compileTsrxModule,
	componentEdgeSymbolRoutes,
	emitSymbolResolverModule,
	importedNestedPartRows,
	importedRowArmMints,
	importedNestedRepeats,
	mapToAuthored,
	movedOrigin,
	printedOrigins,
	takeAuthoredMarks,
	type AuthoredPositions,
	type AuthoredSourceMap,
	importedNestedRowCollections,
	importedEmptyArmSlots,
	importedRowBranchMints,
	importedRowTextRuns,
	importedTextBesideRows,
	importedRowComponentMints,
	importedRowSlotReaders,
	importedRowTemplateMints,
	importedSymbolRoutes,
	linkedRenderDataBoundarySymbols,
	emitPageReloadRunnerModule,
	moduleInterfaceHash,
	prerenderInterfacesComplete,
	type BoundSymbolResolverRow,
	type CompilerDiagnostic,
	type CompileTsrxModuleInput,
	type CompileTsrxModuleResult,
	type RenderDataArtifact,
	type RuntimeDemandMapArtifact,
	type RuntimeDemandMapRecordKind,
	type SemanticModuleImport,
	type ServedRenderDataArtifact,
	isEventAttribute,
	normalizeEventName,
	type SemanticGraphArtifact,
	renderDataContentHash,
} from '@markless/compiler';
import {
	PROTOCOL_EVENT_ACTION_KIND,
	createStorageSeedMetadataFromGraphNodeId,
	jsonSourceWithNonFiniteNumbers,
	type ProtocolStatePayload,
	type ProtocolViewPayload,
	hasLiveSharedDefinitions,
} from '@markless/serializer';
import { compiledRecordSet, type CompiledRecordSource, type RecordSet } from '@markless/serializer/compiled-records';
import type { ProtocolStorageLookup } from '../../serializer/src/payload-script-texts.ts';
import type {
	MarklessTransformManifest,
	ModuleCompiledRecords,
	RenderDataForm,
	MarklessVirtualModule,
	TransformTsrxModuleInput,
	TransformTsrxModuleResult,
} from './types.ts';
import {
	MARKLESS_VIRTUAL_PREFIX,
	PLAIN_EXPORT_IMPORTS_META,
	SERVER_ONLY_PROP_READS_META,
	SMALL_SYMBOL_DIRECT_LOAD_LIMIT,
	demandsOverlay,
	emitOverlayLoaderInstall,
	behaviorsLoader,
	resumeModule,
	emitSettleModule,
	emitSourceModule,
	payloadModule,
	prerenderWakeVirtualModuleId,
	resumeVirtualModuleId,
	rewriteSymbolModuleExport,
	symbolModuleExportAt,
	scopedSymbolExportName,
	payloadAsyncPlanes,
	settleVirtualModuleId,
	symbolGroupVirtualModuleId,
	symbolVirtualModuleId,
	type BoundSymbolDescriptor,
	type BoundSymbolDescriptorMap,
	type SourceSymbolRow,
} from './source-module.ts';
import type { PrerenderSettleBoundMap } from '@markless/web/inline/resumer';
import { injectExecutionLogModuleHook, normalizeExecutionLogMode } from './execution-log.ts';
import { sharedInlineSourcesModuleId } from './shared-inline-sources.ts';
import {
	COMPILED_RECORDS_PREFIX,
	SERVED_RENDER_DATA_PREFIX,
	SHARED_RECORDS_PREFIX,
	servedRenderDataSourceReference,
} from './served-render-data.ts';
import {
	compileInlineResumerSources,
	compilePrerenderInlineResumerSources,
} from './inline-resumer.ts';
import { createCompileErrorPayload, MarklessCompileError } from './dev-error/index.ts';
import { modulePropFlow } from './prop-flow.ts';
import {
	emitPrerenderBoundaryRendererModule,
	prerenderRowBoundarySites,
	emitPrerenderTriggerGroupModule,
	planPrerenderTriggerGroups,
	planTriggerGroupHelpers,
	triggerGroupVirtualModuleId,
} from './trigger-groups.ts';
import { emitSymbolBundleModule, planSymbolBundles } from './build/symbol-bundles.ts';
import { planSymbolGroups, symbolGroupKey } from './build/symbol-groups.ts';

// Authored TS (param annotations, assertions, type aliases) survives compilation
// into emitted module code, but downstream consumers (Vite builtins, symbol
// virtual modules) parse it as JS. Strip types at emission — Rolldown-native.
// Each module is compiled once per query variant, so the same emitted code is stripped many times.
const STRIPPED_CODE_LIMIT = 4096;
const strippedCode = new Map<string, string>();

// Strips and fragment verdicts outlive the process through the host's store, so a warm build redoes neither.
let persistentStrippedCode:
	| { get(key: string): string | undefined; set(key: string, value: string): void }
	| undefined;

export function clearStrippedCode(): void {
	strippedCode.clear();
}

export function usePersistentStrippedCode(memo: typeof persistentStrippedCode): void {
	persistentStrippedCode = memo;
}

export async function stripEmittedTypes(
	code: string,
	moduleId: string,
	onlyRemoveTypeImports = false,
): Promise<string> {
	const key = `${onlyRemoveTypeImports ? 1 : 0}${code}`;
	const cached = strippedCode.get(key) ?? persistentStrippedCode?.get(key);
	if (cached !== undefined) {
		strippedCode.delete(key);
		strippedCode.set(key, cached);
		return cached;
	}
	const stripped = printWithoutTypes(code, moduleId, { onlyRemoveTypeImports }).code;
	persistentStrippedCode?.set(key, stripped);
	strippedCode.set(key, stripped);
	if (strippedCode.size > STRIPPED_CODE_LIMIT) {
		const oldest = strippedCode.keys().next();
		if (!oldest.done) strippedCode.delete(oldest.value);
	}
	return stripped;
}

// Returning the raw code on failure ships TypeScript to a JS parser, so every
// exit here is loud: a silent pass-through is the defect this guards.
function printWithoutTypes(
	code: string,
	moduleId: string,
	options: { readonly onlyRemoveTypeImports?: boolean; readonly sourcemap?: boolean },
): ReturnType<typeof transformSync> {
	let out: ReturnType<typeof transformSync>;
	try {
		out = transformSync('markless-emitted.ts', code, {
			...(options.onlyRemoveTypeImports ? { typescript: { onlyRemoveTypeImports: true } } : {}),
			...(options.sourcemap ? { sourcemap: true } : {}),
		});
	} catch (error) {
		throw typeStripError(moduleId, error instanceof Error ? error.message : String(error));
	}
	// transformSync reports failures via `errors` with empty output instead of throwing.
	const errors = out.errors ?? [];
	if (errors.length > 0 || !out.code) {
		throw typeStripError(
			moduleId,
			errors.map((error) => error.message).join('; ') || 'oxc produced no output.',
		);
	}
	return out;
}

/** Strips types as `stripEmittedTypes` does, and maps what comes out to the lines the author wrote. */
function stripPlacedTypes(
	positions: AuthoredPositions,
	moduleId: string,
	authored: { readonly filename: string; readonly source: string },
	above = '',
	otherwise?: number,
): { readonly source: string; readonly map: AuthoredSourceMap } {
	const { code, map } = printWithoutTypes(positions.code, moduleId, { sourcemap: true });
	return {
		source: above + code,
		map: mapToAuthored({
			mappings: map!.mappings,
			positions,
			filename: authored.filename,
			source: authored.source,
			linesAbove: above.split('\n').length - 1,
			...(otherwise === undefined ? {} : { otherwise }),
		}),
	};
}

// An authored slice spliced into generated code. Reprinting one that carries no
// TypeScript would inflate every module that has one, so the fragment is parsed
// as TypeScript and only a tree holding TypeScript-only syntax is rewritten.
// A JavaScript parse cannot answer this: `pick<Limit>(x)` is valid JavaScript
// with a different meaning — `(pick < Limit) > (x)` — so sniffing one shipped
// the generic call verbatim.
export async function stripEmittedTypesFromFragment(
	code: string,
	moduleId: string,
	onlyRemoveTypeImports = false,
): Promise<string> {
	if (!(await fragmentCarriesTypeScript(code))) return code;
	return (await stripEmittedTypes(code, moduleId, onlyRemoveTypeImports)).trim();
}

// An authored expression, not a statement: oxc prints it as one, so the
// statement terminator has to come back off before it is spliced into a record.
async function stripEmittedTypesFromExpression(source: string, moduleId: string): Promise<string> {
	const stripped = await stripEmittedTypesFromFragment(source, moduleId);
	return stripped.endsWith(';') ? stripped.slice(0, -1).trimEnd() : stripped;
}

// Every render-data variant of a source splices the same fragments, so each text is judged once.
const fragmentVerdicts = new Map<string, boolean>();
const FRAGMENT_VERDICT_LIMIT = 4096;

async function fragmentCarriesTypeScript(code: string): Promise<boolean> {
	const known = fragmentVerdicts.get(code);
	if (known !== undefined) return known;
	const stored = persistentStrippedCode?.get(`t${code}`);
	const verdict =
		stored === undefined ? await fragmentCarriesTypeScriptUncached(code) : stored === 'true';
	if (stored === undefined) persistentStrippedCode?.set(`t${code}`, String(verdict));
	if (fragmentVerdicts.size >= FRAGMENT_VERDICT_LIMIT)
		fragmentVerdicts.delete(fragmentVerdicts.keys().next().value!);
	fragmentVerdicts.set(code, verdict);
	return verdict;
}

// A tree that will not parse as TypeScript is answered `true`, not `false`: the
// verdict then belongs to the fail-closed strip, never to a silent pass-through.
async function fragmentCarriesTypeScriptUncached(code: string): Promise<boolean> {
	const { program, diagnostics } = parse(code, { lang: 'ts' });
	return diagnostics.some(({ severity }) => severity === 'error') || carriesTypeScript(program);
}

function carriesTypeScript(program: Program): boolean {
	let found = false;
	walk(program, {
		enter(node, context) {
			if (!isTypeScript(node)) return;
			found = true;
			context.stop();
		},
	});
	return found;
}

function isTypeScript(node: Node): boolean {
	if (node.type.startsWith('TS')) return true;
	switch (node.type) {
		case 'ImportDeclaration':
		case 'ImportSpecifier':
			return node.importKind === 'type';
		case 'ExportNamedDeclaration':
		case 'ExportAllDeclaration':
		case 'ExportSpecifier':
			return node.exportKind === 'type';
		case 'VariableDeclaration':
			return !!node.declare;
		case 'VariableDeclarator':
			return !!node.definite;
		case 'ClassDeclaration':
		case 'ClassExpression':
			return !!(node.abstract || node.declare || node.implements?.length);
		case 'MethodDefinition':
			return !!(node.override || node.optional || node.accessibility);
		case 'PropertyDefinition':
		case 'AccessorProperty':
			return !!(
				node.declare ||
				node.override ||
				node.optional ||
				node.definite ||
				node.readonly ||
				node.accessibility
			);
		case 'Identifier':
		case 'ObjectPattern':
		case 'ArrayPattern':
		case 'AssignmentPattern':
			return 'optional' in node && !!node.optional;
		default:
			return is.Function(node) && 'declare' in node && !!node.declare;
	}
}

function typeStripError(moduleId: string, message: string): MarklessCompileError {
	return new MarklessCompileError(
		createCompileErrorPayload({
			filename: moduleId,
			sourceOf: () => undefined,
			diagnostics: [],
			details: `MARKLESS_TYPE_STRIP_FAILED: ${moduleId} could not have its TypeScript syntax stripped. ${message}`,
		}),
	);
}

export {
	MARKLESS_VIRTUAL_PREFIX,
	prerenderWakeVirtualModuleId,
	resumeVirtualModuleId,
} from './source-module.ts';

export async function transformTsrxModule(
	input: TransformTsrxModuleInput,
): Promise<TransformTsrxModuleResult> {
	return transformTsrxModuleWithPrerenderWakeClosure(input, false);
}

// Reads back the owner of `virtual:markless:<kind>:<encoded source>[:<detail>]`,
// the shape every generated id above is minted in; style ids append `.css`.
function servedRenderDataId(encodedModuleId: string): string {
	return `${SERVED_RENDER_DATA_PREFIX}${encodedModuleId}`;
}

export function renderDataModuleId(moduleId: string): string {
	return `${MARKLESS_VIRTUAL_PREFIX}render-data:${encodeURIComponent(moduleId)}`;
}

export function servedRenderDataEntryId(encodedModuleId: string): string {
	return `${MARKLESS_VIRTUAL_PREFIX}render-data-served-entry:${encodedModuleId}`;
}

// A page with prerender records hands its component rows this whole render data instead of the served one.
export function lazyRenderDataEntryId(encodedModuleId: string): string {
	return `${MARKLESS_VIRTUAL_PREFIX}render-data-entry:${encodedModuleId}`;
}

// What a client render of a server-rendered app's module imports on demand: only `render()` runs it.
export function clientRenderDataEntryId(encodedModuleId: string): string {
	return `${MARKLESS_VIRTUAL_PREFIX}${CLIENT_RENDER_DATA_ENTRY_KIND}:${encodedModuleId}`;
}

export const CLIENT_RENDER_DATA_ENTRY_KIND = 'render-data-csr-entry';

// The served spelling of a child's render-data import, whichever form the import takes.
function servedRenderDataReference(reference: string): string {
	const canonical = `${MARKLESS_VIRTUAL_PREFIX}render-data:`;
	return reference.startsWith(canonical)
		? servedRenderDataId(reference.slice(canonical.length))
		: servedRenderDataSourceReference(reference);
}

// The payload, render-data and style ids encode the owner's module id, which
// reads back to a file only through `root`; the rest encode the file itself.
// Accepts rolldown-resolved ids (leading `\0`); null when the id carries no source.
export function marklessVirtualModuleSourceFile(moduleId: string, root?: string): string | null {
	const bare = moduleId.startsWith('\0') ? moduleId.slice(1) : moduleId;
	if (!bare.startsWith(MARKLESS_VIRTUAL_PREFIX)) return null;
	const rest = bare.slice(MARKLESS_VIRTUAL_PREFIX.length);
	const kindEnd = rest.indexOf(':');
	if (kindEnd <= 0) return null;
	const encoded = rest
		.slice(kindEnd + 1)
		.split(':')[0]
		.replace(/\.css$/, '');
	if (!encoded) return null;
	try {
		return sourceForModuleId(decodeURIComponent(encoded), root);
	} catch {
		return null;
	}
}

// Rolldown owns linked child manifests. Keep their capability closure internal
// instead of adding it to the consumer-facing transform input contract.
export async function transformTsrxModuleWithPrerenderWakeClosure(
	input: TransformTsrxModuleInput,
	linkedChildHasBrowserTriggers: boolean,
): Promise<TransformTsrxModuleResult> {
	const encodedFilename = encodeURIComponent(input.filename);
	const encodedModuleId = encodeURIComponent(input.moduleId ?? input.filename);
	const payloadId = `${MARKLESS_VIRTUAL_PREFIX}payload:${encodedModuleId}`;
	const renderDataId = renderDataModuleId(input.moduleId ?? input.filename);
	const resolverId = `${MARKLESS_VIRTUAL_PREFIX}resolver:${encodedFilename}`;
	const resumeId = resumeVirtualModuleId(input.filename);
	const prerenderWakeId = prerenderWakeVirtualModuleId(input.filename);
	const settleId = settleVirtualModuleId(input.filename);
	const {
		compiled: compiledForAllClasses,
		blockingDiagnostics,
		warnings: compilerWarnings,
	} = await compileWithBlockingDiagnostics(input);
	const linkPendingDiagnostics = linkPendingRefusals(
		input,
		compiledForAllClasses,
		blockingDiagnostics,
	);
	await throwIfBlocked(
		input,
		blockingDiagnostics.filter((diagnostic) => !linkPendingDiagnostics.includes(diagnostic)),
	);
	const runtimeDemandClass = input.runtimeDemandClass ?? 'prerender';
	const servedScalarPlans =
		input.servedScalarPlans === true && runtimeDemandClass === 'prerender' && !input.prerenderRecords
			? compiledForAllClasses.runtimeDemandMaps?.['plain-ssr']
			: undefined;
	const classDemandMap =
		compiledForAllClasses.runtimeDemandMaps?.[runtimeDemandClass] ??
		compiledForAllClasses.runtimeDemandMap;
	// Only the client build passes server module imports, so only its compile names before-shown symbols.
	const beforeShown = new Set(compiledForAllClasses.serverModuleReach.beforeShownSymbolIds);
	const pageReloads = new Map(
		compiledForAllClasses.serverModuleReach.pageReloads.map((reload) => [reload.symbolId, reload] as const),
	);
	const compiled = {
		...compiledForAllClasses,
		runtimeDemandMap: servedScalarPlans
			? withServedScalarDemand(classDemandMap, servedScalarPlans)
			: classDemandMap,
		// Code that runs only before the page is shown and reaches a server module ships in no browser chunk; an async
		// value's runner ships as a request for its value from the page's own address.
		...((beforeShown.size > 0 || pageReloads.size > 0) && {
			symbolModules: {
				...compiledForAllClasses.symbolModules,
				modules: compiledForAllClasses.symbolModules.modules.flatMap((module) => {
					if (beforeShown.has(module.symbolId)) return [];
					const reload = pageReloads.get(module.symbolId);
					return reload
						? [{ ...module, written: undefined, source: emitPageReloadRunnerModule(reload.symbolId, reload.graphNodeId) }]
						: [module];
				}),
			},
		}),
	};
	const browserRunSites = new Map(
		compiled.serverModuleReach.browserRunSites.map((site) => [site.symbolId, site] as const),
	);
	const executionLogModuleHookMode =
		input.executionLogModuleHooks === false ? 'never' : input.executionLog;
	const symbolExportNames = compiled.symbolModules.modules.map((module) =>
		scopedSymbolExportName(input.moduleId ?? input.filename, module.exportName),
	);
	const siblingSymbolImports = (module: (typeof compiled.symbolModules.modules)[number]) =>
		(module.symbolImports ?? [])
			.map(({ symbolId, localName }) => {
				const index = compiled.symbolModules.modules.findIndex(
					(candidate) => candidate.symbolId === symbolId,
				);
				return `import { ${symbolExportNames[index]} as ${localName} } from ${JSON.stringify(symbolVirtualModuleId(input.filename, symbolId))};\n`;
			})
			.join('');
	const symbolModuleSource = async (
		module: (typeof compiled.symbolModules.modules)[number],
	): Promise<Pick<MarklessVirtualModule, 'source' | 'map'>> => {
		const exportName = scopedSymbolExportName(input.moduleId ?? input.filename, module.exportName);
		const renamed = rewriteSymbolModuleExport(module.source, module.exportName, exportName);
		const moduleId = symbolVirtualModuleId(input.filename, module.symbolId);
		const above = injectExecutionLogModuleHook(
			siblingSymbolImports(module),
			`symbol:${module.symbolId}`,
			executionLogModuleHookMode,
		);
		const planned = compiled.symbolResolver.symbols.find(({ id }) => id === module.symbolId);
		const source =
			above +
			(await orAuthoredError(input, compiled, stripEmittedTypes(renamed, moduleId), () =>
				(compiled.semanticGraph.awaitedInBody ?? []).filter(
					({ stateName }) => planned?.kind === 'state-initializer' && stateName === planned.name,
				),
			));
		const { written } = module;
		if (!written) return { source };
		const map = () => {
			const renamedAt = symbolModuleExportAt(module.source, module.exportName);
			const origins = printedOrigins(module.source, written).map((origin) =>
				origin.from > renamedAt
					? movedOrigin(origin, renamed.length - module.source.length)
					: origin,
			);
			return stripPlacedTypes({ code: renamed, origins }, moduleId, input, above).map;
		};
		return { source, map };
	};
	const symbolSources = await Promise.all(compiled.symbolModules.modules.map(symbolModuleSource));
	const childServerReads = new Map(
		await Promise.all(
			(input.dev ? compiledForAllClasses.symbolModules.modules : []).flatMap((module) => {
				const reload = pageReloads.get(module.symbolId);
				return reload?.needs
					? [
							symbolModuleSource(module).then(
								({ source: browserSource }) =>
									[module.symbolId, { source: input.filename, graphNodeId: reload.graphNodeId, browserSource }] as const,
							),
						]
					: [];
			}),
		),
	);
	const groupsSymbols =
		input.experimentalNativePacking &&
		normalizeExecutionLogMode(executionLogModuleHookMode) === 'never';
	const handlerComponents = groupsSymbols ? componentsOfHandlers(compiled) : undefined;
	// A symbol a sibling imports keeps a module of its own to import from.
	const importedSiblings = new Set(
		compiled.symbolModules.modules.flatMap((module) =>
			(module.symbolImports ?? []).map(({ symbolId }) => symbolId),
		),
	);
	const symbolGroups = groupsSymbols
		? planSymbolGroups(
				compiled.symbolModules.modules.map((module, index) => ({
					symbolId: module.symbolId,
					kind: module.kind,
					source: symbolSources[index]!.source,
					component: handlerComponents?.get(module.symbolId),
				})),
				(member) =>
					importedSiblings.has(member.symbolId)
						? undefined
						: symbolGroupKey(member.symbolId, member.kind, compiled.runtimeDemandMap),
			)
		: [];
	const symbolModuleIds = new Map<string, string>();
	for (const group of symbolGroups)
		for (const symbolId of group.symbolIds)
			symbolModuleIds.set(symbolId, symbolGroupVirtualModuleId(input.filename, group.groupId));
	const symbolModuleIdOf = (symbolId: string) =>
		symbolModuleIds.get(symbolId) ?? symbolVirtualModuleId(input.filename, symbolId);
	const compilerSymbolRows = compiled.symbolModules.modules.map((module, index) => ({
		id: module.symbolId,
		chunk: symbolModuleIdOf(module.symbolId),
		exportName: symbolExportNames[index]!,
	}));
	const linkInput = withServedRenderData(
		linkedSymbolInput(compiled, input, renderDataId, resolverId, input.environment === 'client'),
		servedRenderDataEntryId(encodedModuleId),
		input.prerenderRecords === true,
	);
	const linkedBoundarySymbols = linkedRenderDataBoundarySymbols(linkInput);
	const symbolRows = [
		...compilerSymbolRows,
		...linkedBoundarySymbols.map((symbol) => symbol.row),
	];
	const behaviorSymbolIds = new Set(
		(compiled.protocolView.behaviors ?? []).flatMap((behavior) =>
			behavior.symbolId ? [behavior.symbolId] : [],
		),
	);
	const behaviorSymbols = compilerSymbolRows.filter((symbol) => behaviorSymbolIds.has(symbol.id));
	const importedBoundRows = compiled.boundSymbolResolver.rows.map((row) =>
		row.loaderSymbolId ? { ...row, baseSymbolId: row.loaderSymbolId } : row,
	);
	const boundSymbolDescriptors = perBoundaryBoundSymbolDescriptors(
		compiled.renderData,
		importedBoundRows,
	);
	const resolverSymbols = uniqueSymbolsById([...(input.symbols ?? []), ...symbolRows]);
	const resolverSource = emitSymbolResolverModule({
		literalImports: input.experimentalNativePacking,
		bundlerVisibleImports: input.experimentalNativePacking,
		resolverId: input.experimentalNativePacking
			? `${MARKLESS_VIRTUAL_PREFIX}resolver:${encodedModuleId}`
			: undefined,
		buildId: input.buildId,
		symbols: resolverSymbols,
		boundSymbols: importedBoundRows,
		importedCaptureRows: importedBoundRows.some((row) => row.loaderSymbolId !== undefined || row.behavior === true),
	});
	const symbolRoutes = componentEdgeSymbolRoutes(compiled, input.artifactChildMaterializations);
	const ownerFilePathSymbols = linkedBoundarySymbols.flatMap((symbol) =>
		symbol.takesOwnerFilePath ? [symbol.row.id] : [],
	);
	// Plan lookups follow only the edges whose module can answer one.
	const closurePlanRoutes = symbolRoutes.filter(
		(route) =>
			!('importSource' in route) ||
			answersClosurePlans(
				'selfRecursive' in route && route.selfRecursive
					? compiled.moduleGraphInterface
					: input.importedModuleInterfaces?.[route.importSource],
				compiled.moduleGraphInterface.asyncPlanes?.async === true,
			),
	);
	const symbolManifestEntries = [
		...compiled.symbolModules.modules.map((module, index) => ({
			symbolId: module.symbolId,
			kind: module.kind,
			exportName: compilerSymbolRows[index]!.exportName,
			virtualModuleId: symbolModuleIdOf(module.symbolId),
		})),
		...linkedBoundarySymbols.map((symbol) => symbol.manifest),
	];
	const prerenderTriggerGroups =
		input.prerenderRecordData && input.prerenderWakeVariant
			? planPrerenderTriggerGroups({
					filename: input.filename,
					...input.prerenderRecordData,
					completeView: containerScopedResumeView(compiled.protocolView),
					triggerGroups: compiled.triggerGroups,
					symbolResolver: compiled.symbolResolver,
					boundRows: importedBoundRows,
					componentEdges: compiled.semanticGraph.componentEdges,
					graphBindings: compiled.semanticGraph.graphBindings,
					branchSites: compiled.semanticGraph.branchSites,
					renderData: compiled.renderData,
				})
			: [];
	const triggerGroupSymbols = uniqueSymbolsById([...(input.symbols ?? []), ...symbolRows]);
	const triggerGroupHelpers = planTriggerGroupHelpers({
		filename: input.filename,
		groups: prerenderTriggerGroups,
		symbols: triggerGroupSymbols,
		boundRows: importedBoundRows,
		literalImports: input.experimentalNativePacking,
	});
	const selfWakeArmRendererId = prerenderTriggerGroups.some((group) => group.id === 'self-wake')
		? triggerGroupVirtualModuleId(input.filename, prerenderTriggerGroups.length)
		: undefined;
	// The prerender wake closure is the richer wake set when a page has one; the
	// compiler's trigger groups answer for every other page.
	const symbolBundles =
		!input.experimentalNativePacking && symbolRows.length > SMALL_SYMBOL_DIRECT_LOAD_LIMIT
			? planSymbolBundles({
					filename: input.filename,
					// Render data imports derives statically, so no interaction set owns them alone.
					symbols: compiled.symbolModules.modules
						.filter((module) => module.kind !== 'sync-computed-derive')
						.map((module) => ({
							symbolId: module.symbolId,
							moduleId: symbolVirtualModuleId(input.filename, module.symbolId),
						})),
					interactions:
						prerenderTriggerGroups.length > 0
							? prerenderTriggerGroups
							: compiled.triggerGroups.groups,
				})
			: [];
	// Scoped <style> CSS ships through the bundler's CSS pipeline: a virtual
	// .css module imported by the transformed module, never inline JS.
	// Every scope in the plan ships; taking only the first would drop CSS silently.
	const styleCss = compiled.publicRenderPlan.styleScopes.map((scope) => scope.cssText).join('\n');
	const styleId =
		compiled.publicRenderPlan.styleScopes.length > 0
			? `${MARKLESS_VIRTUAL_PREFIX}style:${encodedModuleId}.css`
			: null;
	const asyncPlanes = payloadAsyncPlanes(
		compiled.payloadScripts.state,
		compiled.moduleGraphInterface.asyncPlanes,
		compiled.payloadScripts.view,
	);
	const knowsShared = (compiled.payloadScripts.state.sharedDefinitions?.length ?? 0) > 0;
	const holdsShared = knowsShared || compiled.moduleGraphInterface.holdsShared === true;
	const hasLiveSharedState =
		hasLiveSharedDefinitions(compiled.payloadScripts.state) ||
		compiled.moduleGraphInterface.liveShared === true;
	const rosterDerivation = compiled.moduleGraphInterface.render.components.some(
		(component) => component.rosterDerivation === true,
	);
	const storageCells = compiled.moduleGraphInterface.render.components.some(
		(component) => component.storageCells === true,
	);
	// A page updated in place writes its url into the graph, which only the full runtime holds.
	const pageNeedsFullResume =
		compiled.semanticGraph.pageQueryInPlace === true ||
		needsFullResume(compiled.protocolState, compiled.protocolView, compiled.runtimeDemandMap);
	const prerenderClosureNeedsWake =
		pageNeedsFullResume || (input.prerenderRecords === true && linkedChildHasBrowserTriggers);
	const emitsPrerenderWakeVariant =
		input.prerenderWakeVariant === true &&
		compiled.publicRenderModule.renderDataModuleSource !== undefined &&
		prerenderInterfacesComplete(compiled, input) &&
		prerenderClosureNeedsWake;
	const emitsPrerenderWakeFacade =
		input.prerenderWakeFacade === true &&
		input.prerenderWakeVariant === true &&
		compiled.publicRenderModule.renderDataModuleSource !== undefined &&
		prerenderInterfacesComplete(compiled, input) &&
		prerenderClosureNeedsWake;
	// The per-page wake facade owns wake-shaped symbol routes.
	const manifestOwnsSymbolRoutes =
		input.prerenderWakeVariant !== true ||
		input.preserveWakeSiblingClaims === true ||
		emitsPrerenderWakeFacade;
	const manifest: MarklessTransformManifest = {
		source: input.filename,
		captureMetadata: compiled.captureAnalysis,
		symbolRoutes: importedSymbolRoutes(symbolRoutes),
		payload: { virtualModuleId: payloadId },
		resolver: {
			virtualModuleId: emitsPrerenderWakeFacade ? prerenderWakeId : resolverId,
		},
		symbols: manifestOwnsSymbolRoutes ? symbolManifestEntries : [],
		runtimeDemandMap: compiled.runtimeDemandMap,
		...(symbolGroups.length
			? {
					symbolGroups: Object.fromEntries(
						symbolGroups.flatMap((group) =>
							group.symbolIds.map((symbolId) => [symbolId, group.groupId]),
						),
					),
				}
			: {}),
		...(input.directCsr === true && compiled.publicRenderModule.moduleSource
			? { directCsr: true }
			: {}),
		...(compiled.publicRenderModule.plainExports
			? {
					plainExports: compiled.publicRenderModule.plainExports.names.map(
						(entry) => entry.exportName,
					),
				}
			: {}),
	};
	// The settle module and the fill plan travel together: both exist only for a
	// prerendered page whose wake variant is emitted, so a page that never ships
	// a plan never ships a settle module either.
	const settlePlan = planSettleModule({
		boundaries: compiled.renderData?.boundaries,
		asyncRunners: compiled.protocolView.asyncRunners,
		descriptors: boundSymbolDescriptors,
		// Imported children's base symbols reach this page through the resolver's
		// symbol inputs, not through this page's own rows.
		symbols: resolverSymbols,
	});
	const prerenderBootVariants =
		input.environment === 'server' ? await compilePrerenderInlineResumerSources() : undefined;
	const prerenderBoot = prerenderBootVariants
		? {
				...prerenderBootVariants,
				...(input.settleModuleUrl && settlePlan
					? {
							settle: {
								moduleUrl: input.settleModuleUrl,
								boot: prerenderBootVariants.prerenderSettle,
								bound: settlePlan.bound,
							},
						}
					: {}),
			}
		: undefined;
	// Keep ordinary client render-data modules recursively linkable.
	const linkedClientRenderData = input.environment === 'client' && !input.prerenderRecords;
	const canonicalRenderData =
		(input.prerenderRecords || linkedClientRenderData) &&
		prerenderInterfacesComplete(compiled, input);
	const lazyRenderDataId =
		canonicalRenderData && compiled.publicRenderModule.renderDataModuleSource
			? lazyRenderDataEntryId(encodedModuleId)
			: undefined;
	const refersToRecords =
		linkedClientRenderData && input.pagesNameRecords === true && !!linkInput.servedRenderDataId;
	const servedRenderData = linkInput.servedRenderDataId
		? compiled.publicRenderModule.servedRenderData
		: undefined;
	const compiledRecords =
		refersToRecords && servedRenderData
			? moduleCompiledRecords(compiled, servedRenderData, input)
			: undefined;
	const recordsModule =
		compiledRecords && input.routeModule === true
			? routeRecordsModule(compiledRecords, encodedModuleId, input.linkedCompiledRecords)
			: undefined;
	const resume = resumeModule({
		payloadId,
		resolverId,
		payloadState: compiled.payloadScripts.state,
		asyncPlanes,
		holdsShared,
		payloadView: containerScopedResumeView(compiled.payloadScripts.view),
		hasIdleEvents: compiled.moduleGraphInterface.idleRecords === true,
		handlesEdits: compiled.moduleGraphInterface.editRecords === true,
		rendersOverlay: compiled.moduleGraphInterface.overlayRecords === true,
		rendersBehaviors: compiled.moduleGraphInterface.behaviorRecords === true,
		rendersRowBehaviors: compiled.moduleGraphInterface.rowBehaviors === true,
		behaviorCallbacks: compiled.moduleGraphInterface.behaviorCallbacks === true,
		updateMoments: compiled.moduleGraphInterface.updateMoments === true,
		blockCancels: compiled.moduleGraphInterface.blockCancels,
		placedBlocks: compiled.moduleGraphInterface.placedBlocks === true,
		streamsArms: compiled.moduleGraphInterface.pendingArms === true,
		runtimeDemandMap: compiled.runtimeDemandMap,
		servedScalarPlans,
		executionLog: input.executionLog,
		// The capability closure (page + linked children) decides the wake;
		// the variant is ADDITIVE: CSR prerender pages boot through this
		// regular resume module, so suppressing its records mode when a
		// variant also exists strands them on the payload path. Ineligible
		// pages (artifact-shaped package children) emit ordinary render
		// data, so records mode must not import from it.
		needsFullResume: prerenderClosureNeedsWake,
		followsPageUrl: compiled.semanticGraph.pageQueryInPlace === true,
		// Trigger groups are the staged FIRST choice, not a replacement:
		// the unmatched-interaction fallback derives from the render-data
		// surface, so staged modules keep their prerenderDataId.
		prerenderDataId:
			input.prerenderRecords && prerenderInterfacesComplete(compiled, input)
				? renderDataId
				: undefined,
		lazyRenderDataId,
		...(recordsModule ? { compiledRecordsId: recordsModule.id } : {}),
		...(servedRenderData
			? { servedRenderDataId: servedRenderDataEntryId(encodedModuleId) }
			: {}),
		// Only the canonical emission exports `marklessPrerenderData`, so a page
		// without one has no surface a component row could be minted against.
		renderDataId:
			canonicalRenderData && compiled.publicRenderModule.renderDataModuleSource
				? renderDataId
				: undefined,
		linkedRowSlotReaders: importedRowSlotReaders(input.importedModuleInterfaces),
		linkedRowComponents: importedRowComponentMints(input.importedModuleInterfaces),
		linkedRowTemplates: importedRowTemplateMints(input.importedModuleInterfaces),
		linkedNestedRepeats: importedNestedRepeats(input.importedModuleInterfaces),
		linkedNestedPartRows: importedNestedPartRows(input.importedModuleInterfaces),
		linkedRowArms: importedRowArmMints(input.importedModuleInterfaces),
		linkedNestedRowCollections: importedNestedRowCollections(input.importedModuleInterfaces),
		linkedRowBranches: importedRowBranchMints(input.importedModuleInterfaces),
		linkedRowTextRuns: importedRowTextRuns(input.importedModuleInterfaces),
		linkedTextBesideRows: importedTextBesideRows(input.importedModuleInterfaces),
		linkedEmptyArmSlots: importedEmptyArmSlots(input.importedModuleInterfaces),
		rosterDerivation,
		hasLiveSharedState,
		storageCells,
		hasBoundSymbols: compiled.boundSymbolResolver.rows.length > 0,
		boundSymbolDescriptors,
		symbols: symbolRows,
		symbolRoutes,
		ownerFilePathSymbols,
		closurePlanRoutes,
	});
	// Only a route's own resume module loads its served form; when it does not, there is no second copy to save.
	const sharedRecords =
		compiledRecords && (input.routeModule !== true || resume.loadsServedRenderData)
			? sharedRecordsModule(compiled, encodedModuleId)
			: undefined;
	const virtualModules: MarklessVirtualModule[] = [
		...(compiled.publicRenderModule.renderDataModuleSource
			? [
					{
						id: renderDataId,
						type: 'render-data' as const,
						...(canonicalRenderData ? { canonicalRenderData: true } : {}),
						wiring: moduleWiring(compiled, input),
						...(canonicalRenderData ? { renderDataChildren: childRenderDataSources(compiled, input) } : {}),
						// Prerender emission requires every imported child's linked
						// render-data interface. An incomplete set is an ELIGIBILITY
						// boundary, not a failure: the pre-link pass defers to the
						// linked pass, and pages composing artifact-shaped package
						// children (e.g. the router's Link) stay on the payload
						// container until artifact-child prerender lands.
						source: canonicalRenderData
							? await prerenderDataModuleSource(
									compiled,
									input.environment,
									input.importedModuleInterfaces,
									input.renderDataImportSources,
									input.artifactChildMaterializations,
									input.filename,
									input.moduleId ?? input.filename,
									input,
									undefined,
									sharedRecords,
								)
							: renderDataModuleSourceFor(compiled, input.environment),
					},
				]
			: []),
		...(lazyRenderDataId
			? [
					{
						id: lazyRenderDataId,
						type: 'render-data-entry' as const,
						source: `export * from ${JSON.stringify(renderDataId)};`,
					},
				]
			: []),
		...(servedRenderData
			? [
					{
						id: servedRenderDataId(encodedModuleId),
						type: 'render-data-served' as const,
						canonicalRenderData: true,
						renderDataChildren: childRenderDataSources(compiled, input, servedRenderData),
						source: await prerenderDataModuleSource(
							compiled,
							input.environment,
							input.importedModuleInterfaces,
							input.renderDataImportSources,
							input.artifactChildMaterializations,
							input.filename,
							input.moduleId ?? input.filename,
							input,
							servedRenderData,
							sharedRecords,
						),
					},
					...(sharedRecords ? [sharedRecords.module] : []),
					...(recordsModule ? [recordsModule] : []),
					{
						id: servedRenderDataEntryId(encodedModuleId),
						type: 'render-data-entry' as const,
						source: `export * from ${JSON.stringify(servedRenderDataId(encodedModuleId))};`,
					},
					{
						id: clientRenderDataEntryId(encodedModuleId),
						type: 'render-data-entry' as const,
						source: `export * from ${JSON.stringify(renderDataId)};`,
					},
				]
			: []),
		...(styleId ? [{ id: styleId, type: 'style' as const, source: styleCss }] : []),
		{
			id: payloadId,
			type: 'payload',
			source: payloadModule({
				...compiled.payloadScripts,
				// Only a server render reads them: it fills in a prerendered page's saved storage() values.
				...(input.environment === 'server' && {
					state: withStorageLookups(compiled.payloadScripts.state, compiled.semanticGraph.graphBindings),
				}),
				runtimeDemandMap: compiled.runtimeDemandMap,
			}),
		},
		{
			id: resolverId,
			type: 'resolver',
			source: resolverSource,
			symbolClaims: [
				...new Set([
					...resolverSymbols.map((symbol) => symbol.id),
					...importedBoundRows.map((symbol) => symbol.id),
				]),
			],
		},
		{
			id: resumeId,
			type: 'resume',
			source: resume.source,
		},
		...(emitsPrerenderWakeVariant
			? [
					{
						id: prerenderWakeId,
						type: 'prerender-wake' as const,
						source: resumeModule({
							payloadId,
							resolverId,
							payloadState: compiled.payloadScripts.state,
							asyncPlanes,
							holdsShared,
							payloadView: containerScopedResumeView(compiled.payloadScripts.view),
							hasIdleEvents: compiled.moduleGraphInterface.idleRecords === true,
							handlesEdits: compiled.moduleGraphInterface.editRecords === true,
							rendersOverlay: compiled.moduleGraphInterface.overlayRecords === true,
							rendersBehaviors: compiled.moduleGraphInterface.behaviorRecords === true,
							rendersRowBehaviors: compiled.moduleGraphInterface.rowBehaviors === true,
							behaviorCallbacks: compiled.moduleGraphInterface.behaviorCallbacks === true,
							updateMoments: compiled.moduleGraphInterface.updateMoments === true,
							blockCancels: compiled.moduleGraphInterface.blockCancels,
							placedBlocks: compiled.moduleGraphInterface.placedBlocks === true,
							runtimeDemandMap: compiled.runtimeDemandMap,
							executionLog: input.executionLog,
							needsFullResume: prerenderClosureNeedsWake,
							prerenderDataId: renderDataId,
							lazyRenderDataId,
							...(servedRenderData
								? { servedRenderDataId: servedRenderDataEntryId(encodedModuleId) }
								: {}),
							renderDataId: canonicalRenderData ? renderDataId : undefined,
							linkedRowSlotReaders: importedRowSlotReaders(input.importedModuleInterfaces),
							linkedRowComponents: importedRowComponentMints(input.importedModuleInterfaces),
							linkedRowTemplates: importedRowTemplateMints(input.importedModuleInterfaces),
							linkedNestedRepeats: importedNestedRepeats(input.importedModuleInterfaces),
							linkedNestedPartRows: importedNestedPartRows(input.importedModuleInterfaces),
							linkedRowArms: importedRowArmMints(input.importedModuleInterfaces),
							linkedNestedRowCollections: importedNestedRowCollections(input.importedModuleInterfaces),
							linkedRowBranches: importedRowBranchMints(input.importedModuleInterfaces),
							linkedRowTextRuns: importedRowTextRuns(input.importedModuleInterfaces),
							linkedTextBesideRows: importedTextBesideRows(input.importedModuleInterfaces),
							linkedEmptyArmSlots: importedEmptyArmSlots(input.importedModuleInterfaces),
							prerenderTriggerGroups: prerenderTriggerGroups.map((group, index) => ({
								...group,
								moduleId: triggerGroupVirtualModuleId(input.filename, index),
							})),
							rosterDerivation,
							hasLiveSharedState,
							storageCells,
							installResumeSummary: true,
							recordsOnly: true,
							hasBoundSymbols: compiled.boundSymbolResolver.rows.length > 0,
							boundSymbolDescriptors,
							symbols: symbolRows,
							symbolRoutes,
							ownerFilePathSymbols,
						}).source,
					},
				]
			: []),
		...(emitsPrerenderWakeVariant && settlePlan
			? [
					{
						id: settleId,
						type: 'settle' as const,
						source: emitSettleModule(settlePlan),
					},
				]
			: []),
		...(input.prerenderWakeVariant ? prerenderTriggerGroups : []).map(
			(group, index): MarklessVirtualModule => ({
				id: triggerGroupVirtualModuleId(input.filename, index),
				type: 'trigger-group',
				source: emitPrerenderTriggerGroupModule({
					group,
					symbols: triggerGroupSymbols,
					boundRows: importedBoundRows,
					helpersModuleId: triggerGroupHelpers.helpersModuleIds[index],
					// Every route, not just the ones naming a child module: a
					// prerendered page owns same-module children the same way a CSR one
					// does. Only the MANIFEST is import-source-only.
					symbolRoutes,
					ownerFilePathSymbols,
					armRendererModuleId:
						group.id === 'self-wake' ? selfWakeArmRendererId : undefined,
					literalImports: input.experimentalNativePacking,
				}),
			}),
		),
		...(input.prerenderWakeVariant ? triggerGroupHelpers.modules : []).map(
			(module): MarklessVirtualModule => ({ ...module, type: 'trigger-group-helpers' }),
		),
		...(selfWakeArmRendererId
			? [
					{
						id: selfWakeArmRendererId,
						type: 'trigger-group' as const,
						source: emitPrerenderBoundaryRendererModule(
							renderDataId,
							prerenderRowBoundarySites(
								containerScopedResumeView(compiled.protocolView),
								input.prerenderRecordData?.boundarySites,
							),
						),
					},
				]
			: []),
		...symbolBundles.map(
			(bundle): MarklessVirtualModule => ({
				id: bundle.id,
				type: 'symbol-bundle',
				source: emitSymbolBundleModule(bundle.symbolModuleIds),
				bundledSymbolModuleIds: bundle.symbolModuleIds,
			}),
		),
		...linkedBoundarySymbols.map((symbol) => symbol.module),
		...compiled.symbolModules.modules.flatMap((module, index): MarklessVirtualModule[] =>
			symbolModuleIds.has(module.symbolId)
				? []
				: [
						{
							id: symbolVirtualModuleId(input.filename, module.symbolId),
							type: 'symbol',
							symbolId: module.symbolId,
							exportName: symbolExportNames[index]!,
							...symbolSources[index]!,
							...(browserRunSites.has(module.symbolId) && {
								browserRunSite: browserRunSites.get(module.symbolId),
							}),
							...(childServerReads.has(module.symbolId) && {
								childServerRead: childServerReads.get(module.symbolId),
							}),
						},
					],
		),
		...symbolGroups.map(
			(group): MarklessVirtualModule => ({
				id: symbolGroupVirtualModuleId(input.filename, group.groupId),
				type: 'symbol',
				source: group.source,
				groupedSymbolIds: group.symbolIds,
			}),
		),
	];

	const resolvedStylesheets = await resolvedStylesheetImports(
		compiled.publicRenderPlan.stylesheetImports,
		input.resolveStylesheetImport,
	);
	const stylesheetImports = [...new Set(resolvedStylesheets.values())];
	const importOrder = (compiled.semanticGraph.importOrder ?? []).map((specifier) => {
		const stylesheet = resolvedStylesheets.get(specifier);
		return stylesheet === undefined ? { specifier } : { stylesheet };
	});
	const styleImport = [...stylesheetImports, ...(styleId ? [styleId] : [])]
		.map((id) => `import ${JSON.stringify(id)};\n`)
		.join('');
	const inlineResumerSources =
		(input.environment ?? 'lib') === 'client'
			? undefined
			: await compileInlineResumerSources({
					debug: input.inlineResumerDebug === true,
					executionLog: input.executionLog ?? 'never',
				});
	// Dev links the children's scoped styles too, so the SSR HTML is styled before any island's JS.
	const styleModuleIds = [
		...new Set([
			...stylesheetImports,
			...(styleId ? [styleId] : []),
			...(input.linkedStyleModuleIds ?? []),
		]),
	];
	const styleModuleUrl = input.styleModuleUrl;
	const headInjections = [
		...(input.headInjections ?? []),
		...(styleModuleUrl
			? styleModuleIds.map((id) => ({
					tag: 'link',
					location: 'head' as const,
					attributes: { rel: 'stylesheet', href: styleModuleUrl(id) },
				}))
			: []),
	];
	const storageSeeds = compiled.payloadArena.state.storage.map((storage) => {
		const binding = compiled.semanticGraph.graphBindings.find(
			(candidate) => candidate.id === storage.graphNodeId,
		);
		if (typeof binding?.initialValue !== 'string') {
			throw new Error(
				`MARKLESS_STORAGE_SEED_FALLBACK_MISSING: ${storage.graphNodeId} has no static string fallback.`,
			);
		}
		return createStorageSeedMetadataFromGraphNodeId(
			storage.graphNodeId,
			storage.key,
			binding.initialValue,
		);
	});
	const serverOnlyPropReads = compiled.semanticGraph.serverOnlyProps?.flatMap(
		({ propName, reads, wholeRead, watchedCall }) =>
			reads.length > 0 || wholeRead
				? [{ propName, reads, ...(wholeRead && { wholeRead }), ...(watchedCall && { watchedCall }) }]
				: [],
	);
	const plainExportImports = compiled.publicRenderModule.plainExports?.importSources;
	const emittedSource = emitSourceModule({
		filename: input.filename,
		dev: input.dev,
		payloadId,
		resolverId,
		renderDataId,
		environment: input.environment ?? 'lib',
		rendersBehaviors: compiled.moduleGraphInterface.behaviorRecords === true,
		rendersRowBehaviors: compiled.moduleGraphInterface.rowBehaviors === true,
		behaviorCallbacks: compiled.moduleGraphInterface.behaviorCallbacks === true,
		blockCancels: compiled.moduleGraphInterface.blockCancels,
		linkedRowSlotReaders: importedRowSlotReaders(input.importedModuleInterfaces),
		linkedRowComponents: importedRowComponentMints(input.importedModuleInterfaces),
		linkedRowTemplates: importedRowTemplateMints(input.importedModuleInterfaces),
		linkedNestedRepeats: importedNestedRepeats(input.importedModuleInterfaces),
		linkedNestedPartRows: importedNestedPartRows(input.importedModuleInterfaces),
		linkedRowArms: importedRowArmMints(input.importedModuleInterfaces),
		linkedNestedRowCollections: importedNestedRowCollections(input.importedModuleInterfaces),
		linkedRowBranches: importedRowBranchMints(input.importedModuleInterfaces),
		linkedRowTextRuns: importedRowTextRuns(input.importedModuleInterfaces),
		linkedTextBesideRows: importedTextBesideRows(input.importedModuleInterfaces),
		linkedEmptyArmSlots: importedEmptyArmSlots(input.importedModuleInterfaces),
		clientOutput: input.clientOutput ?? 'full',
		executionLog: input.executionLog,
		headInjections: headInjections.length > 0 ? headInjections : undefined,
		storageSeeds: storageSeeds.length > 0 ? storageSeeds : undefined,
		serverOnlyPropReads,
		storageSeedImports: importedStorageSeedSources(
			compiled.semanticGraph.componentEdges,
			input.importedModuleInterfaces,
		),
		inlineResumerSources,
		prerenderBoot,
		...(input.environment === 'server'
			? {
					sharedInlineSourcesModuleId: sharedInlineSourcesModuleId({
						debug: input.inlineResumerDebug === true,
						executionLog: input.executionLog ?? 'never',
					}),
				}
			: {}),
		devResumeReexport: input.devResumeReexport === true,
		// The container-event route serves linked children too, so the
		// closure verdict, not the page-only one, decides its emission.
		needsFullResume: prerenderClosureNeedsWake,
		prerenderRecords: input.prerenderRecords,
		directCsr: input.directCsr,
		placedBlocks: compiled.moduleGraphInterface.placedBlocks === true,
		hasComputedState: compiled.payloadScripts.state.computed.length > 0,
		rosterDerivation,
		asyncPlanes,
		// A page drawn in the browser builds its graph before a child that knows the definition has loaded; a served page's resume module installs the code.
		holdsShared: input.directCsr === true ? holdsShared : knowsShared,
		hasOverlayMarks: compiled.runtimeDemandMap.payloadRecords.some(
			(record) => record.kind === 'overlay',
		),
		hasLiveSharedState,
		storageCells,
		rootWakesAtIdle: compiled.moduleGraphInterface.render.components.some(
			(component) => component.componentName === compiled.renderData.root?.componentName && component.idleRecords === true,
		),
		globalEventNames: moduleGlobalEventNames(compiled.semanticGraph),
		fieldReads: moduleFieldReads(compiled.semanticGraph),
		runtimeDemandMap: compiled.runtimeDemandMap,
		resumeModuleUrl: input.resumeModuleUrl,
		scalarActions: input.includeScalarActionPlans
			? compiled.runtimeDemandMaps?.['plain-ssr'].actions
			: undefined,
		closureActions: (
			servedScalarPlans ?? (runtimeDemandClass === 'plain-ssr' ? classDemandMap : undefined)
		)?.actions,
		prerenderWakeModuleUrl: input.prerenderWakeModuleUrl,
		publicRenderModuleSource: compiled.publicRenderModule.moduleSource,
		publicRenderRootExportName: compiled.publicRenderModule.rootExportName,
		publicSsrModuleSource: compiled.publicRenderModule.ssrModuleSource,
		publicRenderSsrExportName: compiled.publicRenderModule.ssrExportName,
		publicRenderSsrComponentExports:
			compiled.publicRenderModule.ssrComponentExports,
		canonicalRenderData: prerenderInterfacesComplete(compiled, input),
		...(servedRenderData && input.serverRenderedPages && !input.dev
			? { lazyFullRenderDataId: clientRenderDataEntryId(encodedModuleId) }
			: {}),
		// The interface publishes exactly the shared definitions this
		// module owns AND exports, each under the name it exports it as,
		// so the emitted module keeps the binding a `.ts` barrel links.
		sharedDefinitionExports: compiled.moduleGraphInterface?.sharedDefinitions?.map(
			(published) => published.exportName,
		),
		plainExports: compiled.publicRenderModule.plainExports,
		hasBoundSymbols: compiled.boundSymbolResolver.rows.length > 0,
		symbols: symbolRows,
		behaviorSymbols,
		symbolRoutes,
		ownerFilePathSymbols,
		closurePlanRoutes,
	});
	const positions = input.authoredPositions ? takeAuthoredMarks(emittedSource) : undefined;
	const strip = async (): Promise<{ readonly source: string; readonly map: AuthoredSourceMap | null }> =>
		positions && positions.origins.length > 0
			? stripPlacedTypes(
					positions,
					input.filename,
					input,
					styleImport,
					// The page's component is emitted last; the code around it runs for it.
					positions.origins.findLast((origin) => !origin.copied)?.start,
				)
			: { source: styleImport + (await stripEmittedTypes(emittedSource, input.filename)), map: null };
	const { source: code, map } = await orAuthoredError(input, compiled, strip());
	return {
		code,
		map,
		...(plainExportImports?.length || serverOnlyPropReads?.length
			? {
					meta: {
						...(plainExportImports?.length && { [PLAIN_EXPORT_IMPORTS_META]: plainExportImports }),
						...(serverOnlyPropReads?.length && { [SERVER_ONLY_PROP_READS_META]: serverOnlyPropReads }),
					},
				}
			: {}),
		virtualModules,
		manifest,
		compilerWarnings,
		moduleGraphInterface: compiled.moduleGraphInterface,
		interfaceHash: moduleInterfaceHash(compiled.moduleGraphInterface),
		...(compiledRecords ? { compiledRecords } : {}),
		moduleImports: compiled.semanticGraph.moduleImports,
		...(compiled.serverModuleReach.drawnInBrowser ? {} : { drawnInBrowser: false as const }),
		stylesheetImports,
		importOrder,
		artifactChildren: artifactChildCandidates(compiled),
		propFlow: modulePropFlow(
			compiled,
			moduleDiagnostics(compiled),
			input.source,
			input.serverReadFacts?.(compiled, input.source, input.pageAddressProps),
		),
		importedConstantRequests: compiled.semanticGraph.componentEdges.flatMap((edge) =>
			edge.props.flatMap((prop) =>
				'importedConstants' in prop ? (prop.importedConstants ?? []) : [],
			),
		),
		...(compiled.semanticGraph.importedFunctionWriteRequests?.length
			? {
					importedFunctionWriteRequests:
						compiled.semanticGraph.importedFunctionWriteRequests,
				}
			: {}),
		...(linkPendingDiagnostics.length > 0 ? { linkPendingDiagnostics } : {}),
	};
}

// An imported component with no interface yet counts as an unknown number of elements, so an
// element beside it is refused until a compile with every component's interface decides it.
function linkPendingRefusals(
	input: TransformTsrxModuleInput,
	compiled: CompileTsrxModuleResult,
	blockingDiagnostics: readonly CompilerDiagnostic[],
): readonly CompilerDiagnostic[] {
	if (input.linkPending !== true || prerenderInterfacesComplete(compiled, input)) return [];
	return blockingDiagnostics.filter(
		(diagnostic) => diagnostic.code === 'MARKLESS_ELEMENT_UNADDRESSABLE',
	);
}

/** Throws the refusals a `linkPending` compile held when no compile against linked imports replaced it. */
export async function throwIfLinkPending(
	input: BlockedInput,
	result: Pick<TransformTsrxModuleResult, 'linkPendingDiagnostics'>,
): Promise<void> {
	await throwIfBlocked(input, result.linkPendingDiagnostics ?? []);
}

// A relative specifier in the render-data virtual module would resolve against
// the virtual id, not the authored file that wrote it, so it is rebound here.
function resolveAuthoredSpecifier(specifier: string, sourceFilename: string): string {
	if (!specifier.startsWith('.')) return specifier;
	if (!isAbsolute(sourceFilename)) {
		throw new Error(
			`MARKLESS_RENDER_DATA_READER_SPECIFIER_UNRESOLVABLE: ${JSON.stringify(specifier)} needs an absolute module filename, got ${JSON.stringify(sourceFilename)}.`,
		);
	}
	return resolve(dirname(sourceFilename), specifier);
}

type InitializerDefinition = {
	readonly initialValues?: RenderDataArtifact['initialValues'];
	readonly initializerResidues?: Readonly<Record<string, string>>;
};

// The initializer symbol a component's render data imports for one initial value, if any.
function renderDataInitializerSymbolId(
	definition: InitializerDefinition,
	initial: NonNullable<RenderDataArtifact['initialValues']>[number],
	initializerSymbolIds: ReadonlySet<string>,
): string | undefined {
	if (initial.value.kind !== 'symbol-function') return undefined;
	const symbolId = initial.value.symbolId;
	if (definition.initializerResidues?.[symbolId] || !initializerSymbolIds.has(symbolId))
		return undefined;
	return symbolId;
}

function initializerModuleSymbolIds(compiled: CompileTsrxModuleResult): Set<string> {
	return new Set(
		compiled.symbolModules.modules
			.filter(
				(module) =>
					module.kind === 'state-initializer' || module.kind === 'sync-computed-derive',
			)
			.map((module) => module.symbolId),
	);
}

// A served page evaluates a component only where the browser renders part of it; one it merely walks
// through to reach a row needs its edges and hosts, not its records. No served path reads a definition's chunks.
const UNEVALUATED_DEFINITION_FIELDS = [
	'state',
	'stateCellIndexes',
	'stateComputedIndexes',
	'stateSharedSeedIndexes',
	'servedComputedIndexes',
	'pageCellIds',
	'view',
	'initialValues',
	'initialValueKinds',
	'initializerResidues',
	'stateGraphNodeIds',
];

// A render reads neither a placed child's authored markup, which only the link step compares, nor the authored text of a prop whose value stands beside it.
function withRenderReadEdges(record: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> {
	const edges = record.edges as ReadonlyArray<ShippedEdge> | undefined;
	if (!edges) return record;
	return {
		...record,
		edges: edges.map(({ projection: _projection, ...edge }) => ({
			...edge,
			props: edge.props.map((prop) => {
				if (prop.kind !== 'serializable' || !('value' in prop)) return prop;
				const { source: _source, ...valued } = prop;
				return valued;
			}),
		})),
	};
}

type ShippedEdge = {
	readonly projection?: unknown;
	readonly props: ReadonlyArray<{ readonly kind: string; readonly value?: unknown; readonly source?: string }>;
};

function servedDefinition(
	record: Readonly<Record<string, unknown>>,
	served: ServedRenderDataArtifact,
	rootsWidget: unknown,
): Readonly<Record<string, unknown>> {
	const { chunks: _chunks, ...rest } = record;
	const seeds = Object.values(
		(record.initialValueKinds as Readonly<Record<string, string>> | undefined) ?? {},
	).includes('shared-seed');
	if (served.evaluatedComponents.includes(String(record.name)) || rootsWidget === true || seeds)
		return rest;
	return Object.fromEntries(
		Object.entries(rest).filter(([field]) => !UNEVALUATED_DEFINITION_FIELDS.includes(field)),
	);
}

// Imported children whose linked interface says their tree serves storage() cells; each child's artifact carries its own collected seeds.
function withStorageLookups(
	state: ProtocolStatePayload,
	bindings: ReadonlyArray<{ readonly id: string; readonly kind: string; readonly storageLookup?: unknown }>,
): ProtocolStatePayload {
	const lookups = new Map(
		bindings.flatMap((binding) =>
			binding.kind === 'computed' && binding.storageLookup ? [[binding.id, binding.storageLookup] as const] : [],
		),
	);
	if (lookups.size === 0) return state;
	return {
		...state,
		computed: state.computed.map((computed) =>
			lookups.has(computed.graphNodeId)
				? { ...computed, storageLookup: lookups.get(computed.graphNodeId) as ProtocolStorageLookup }
				: computed,
		),
	};
}

function importedStorageSeedSources(
	edges: CompileTsrxModuleResult['semanticGraph']['componentEdges'],
	importedModuleInterfaces: TransformTsrxModuleInput['importedModuleInterfaces'],
): ReadonlyArray<string> {
	const sources = new Set<string>();
	for (const edge of edges) {
		if (!edge.importSource) continue;
		const reachesStorage = importedModuleInterfaces?.[edge.importSource]?.render.components.some(
			(component) =>
				component.componentName === (edge.importedName ?? edge.childComponentName) &&
				component.storageCells === true,
		);
		if (reachesStorage) sources.add(edge.importSource);
	}
	return [...sources];
}

// A client module whose linked render data is canonical also ships the served subset a component-row build reads.
function withServedRenderData<T extends ReturnType<typeof linkedSymbolInput>>(
	linkInput: T,
	servedRenderDataId: string,
	prerenderRecords: boolean,
): T & { readonly servedRenderDataId?: string } {
	const { compiled, link } = linkInput;
	const serves =
		linkInput.clientLink &&
		!prerenderRecords &&
		!!compiled.publicRenderModule.renderDataModuleSource &&
		!!compiled.publicRenderModule.servedRenderData &&
		prerenderInterfacesComplete(compiled, link);
	return serves ? { ...linkInput, servedRenderDataId } : linkInput;
}

// A page that mounts this module from its render data alone still needs the behavior runtime loader.
function clientBehaviorsLoader(compiled: CompileTsrxModuleResult): string[] {
	const line = behaviorsLoader(
		compiled.runtimeDemandMap,
		compiled.moduleGraphInterface.behaviorRecords === true,
		compiled.moduleGraphInterface.behaviorCallbacks === true,
	);
	return line ? [line] : [];
}

function renderDataModuleSourceFor(
	compiled: CompileTsrxModuleResult,
	environment: TransformTsrxModuleInput['environment'],
): string {
	const module = compiled.publicRenderModule;
	return (environment === 'client' && module.browserRenderDataModuleSource) || module.renderDataModuleSource;
}

// Each composes a component's keyed rows; only a component whose rows need one names it.
const ROW_HOST_MODULES = {
	marklessRowHosts: 'row-composition',
	marklessRowValues: 'row-value-arms',
	marklessRowValueHosts: 'row-value-hosts',
} as const;

/** The render data a module's own imports of each child, keyed by import source: two modules can declare a same-named component. */
function childRenderData(
	compiled: CompileTsrxModuleResult,
	input: Pick<
		TransformTsrxModuleInput,
		'importedModuleInterfaces' | 'renderDataImportSources' | 'artifactChildMaterializations'
	>,
	served?: ServedRenderDataArtifact,
): Map<string, { readonly source: string; readonly moduleId: string; readonly form: RenderDataForm }> {
	const children = new Map<
		string,
		{ readonly source: string; readonly moduleId: string; readonly form: RenderDataForm }
	>();
	// A child the browser may render whole ships its full render data; every other child only its served part.
	const browserRenderedChildren = served
		? new Set(
				compiled.semanticGraph.componentEdges.flatMap((edge) =>
					served.browserRenderedEdgeIds.includes(edge.id) && edge.importSource
						? [edge.importSource]
						: [],
				),
			)
		: undefined;
	for (const edge of compiled.semanticGraph.componentEdges) {
		if (!edge.importSource || children.has(edge.importSource)) continue;
		if (input.artifactChildMaterializations?.[edge.id]) continue;
		const linked = input.importedModuleInterfaces?.[edge.importSource];
		if (!linked) {
			throw new Error(
				`MARKLESS_PRERENDER_RENDER_DATA_MISSING: Imported child ${JSON.stringify(edge.childComponentName)} from ${JSON.stringify(edge.importSource)} has no linked render-data artifact.`,
			);
		}
		const moduleId = linked.moduleId ?? linked.filename;
		const full =
			input.renderDataImportSources?.[edge.importSource] ??
			`${MARKLESS_VIRTUAL_PREFIX}render-data:${encodeURIComponent(moduleId)}`;
		const form =
			browserRenderedChildren && !browserRenderedChildren.has(edge.importSource) ? 'served' : 'full';
		children.set(edge.importSource, {
			source: form === 'served' ? servedRenderDataReference(full) : full,
			moduleId,
			form,
		});
	}
	return children;
}

const childRenderDataSources = (...of: Parameters<typeof childRenderData>) =>
	[...childRenderData(...of).values()].map(({ source }) => source);

type RowSurroundings = Readonly<Record<string, readonly [writtenInto: string, ...edgeIds: string[]]>>;
const ROOTS_WITHIN = 'rootsWithin:marklessRootsWithin';

/** What a component needs to find the widgets around a part of them that the browser draws later. */
function laterPartFunctions(partsDrawnLater: ReadonlyArray<string> | undefined, rowSurroundings: RowSurroundings = {}): string[] {
	return [
		...(partsDrawnLater ? ["standsIn:()=>import('@markless/web/fns/stands-in')"] : []),
		...(Object.values(rowSurroundings).some(([writtenInto]) => writtenInto !== '') ? [ROOTS_WITHIN] : []),
	];
}

async function prerenderDataModuleSource(
	compiled: CompileTsrxModuleResult,
	environment: TransformTsrxModuleInput['environment'],
	importedModuleInterfaces: TransformTsrxModuleInput['importedModuleInterfaces'],
	renderDataImportSources: TransformTsrxModuleInput['renderDataImportSources'],
	artifactChildMaterializations: TransformTsrxModuleInput['artifactChildMaterializations'],
	sourceFilename: string,
	moduleId: string,
	authored: BlockedInput,
	served?: ServedRenderDataArtifact,
	shared?: SharedRecordsModule,
): Promise<string> {
	const importedComponents = new Map(
		[
			...childRenderData(
				compiled,
				{ importedModuleInterfaces, renderDataImportSources, artifactChildMaterializations },
				served,
			),
		].map(([importSource, { source }], at) => [importSource, { source, local: `marklessPrerenderImport${at}` }]),
	);
	// The authored-expression reader is compiled code, not data: it is spliced
	// into the component record instead of travelling through JSON.stringify.
	// Its module-scope needs travel structurally so relative specifiers can be
	// rebound to the authored file — this virtual module is not its neighbour.
	//
	// These three fields are the only authored slices in this module, so they are
	// the only ones the type stripper touches: reprinting the whole emission grows
	// the JSON blob and breaks the CSS entries beside it.
	const renderDataId = renderDataModuleId(moduleId);
	const readerImports = new Map<string, string>();
	const readerDeclarations = new Map<string, string>();
	const initializerImports = new Map<string, { readonly local: string; readonly line: string }>();
	const initializerSymbolIds = initializerModuleSymbolIds(compiled);
	const initializerModules = new Map(
		compiled.symbolModules.modules
			.filter((module) => initializerSymbolIds.has(module.symbolId))
			.map((module) => [module.symbolId, module]),
	);
	const componentEntries: Array<{ name: string; data: string; functions: string[] }> = [];
	const rowHostImports = new Set<keyof typeof ROW_HOST_MODULES>();
	let namesAttributes = false;
	let matchesOptions = false;
	let routesSpreads = false;
	let filesRowSpreads = false;
	let filesOwnIds = false;
	let findsRoots = false;
	let readsShared = false;
	for (const definition of compiled.publicRenderModule.componentDefinitions) {
		const {
			residueReaderSource,
			residueReaderImports,
			residueReaderDeclarations,
			// A build-time gate answer, not render data: stripped here so widening the
			// gate adds no payload byte to the modules it turns the pass on for.
			rootsWidget,
			projectsIntoRows,
			passesRowValues,
			spreadsAttributes,
			drawsSelectOptions,
			spreadsProps,
			spreadsInRows,
			partsDrawnLater,
			...record
		} = definition as Readonly<Record<string, unknown>> & {
			readonly projectsIntoRows?: boolean;
			readonly passesRowValues?: boolean;
			readonly spreadsAttributes?: boolean;
			readonly drawsSelectOptions?: boolean;
			readonly spreadsProps?: boolean;
			readonly spreadsInRows?: boolean;
			readonly partsDrawnLater?: ReadonlyArray<string>;
			readonly residueReaderSource?: string;
			readonly residueReaderImports?: ReadonlyArray<{
				readonly source: string;
				readonly line: string;
			}>;
			readonly residueReaderDeclarations?: ReadonlyArray<string>;
			readonly rootsWidget?: boolean;
			readonly edges?: ReadonlyArray<{ readonly ownIds?: unknown }>;
			readonly rowSurroundings?: RowSurroundings;
			readonly initialValues?: RenderDataArtifact['initialValues'];
			readonly initializerResidues?: Readonly<Record<string, string>>;
		};
		const readerSource = served ? served.readers[String(definition.name)] : residueReaderSource;
		const initializers = new Map<string, string>();
		const initialized =
			!served || served.browserRenderedComponents.includes(String(definition.name));
		for (const initial of initialized ? (record.initialValues ?? []) : []) {
			const symbolId = renderDataInitializerSymbolId(record, initial, initializerSymbolIds);
			if (!symbolId) continue;
			const module = initializerModules.get(symbolId)!;
			let imported = initializerImports.get(symbolId);
			if (!imported) {
				const local = `marklessRenderInitializer${initializerImports.size}`;
				imported = {
					local,
					line: `import { ${scopedSymbolExportName(moduleId, module.exportName)} as ${local} } from ${JSON.stringify(symbolVirtualModuleId(sourceFilename, symbolId))};`,
				};
				initializerImports.set(symbolId, imported);
			}
			initializers.set(symbolId, imported.local);
		}
		for (const entry of (served ? served.imports : residueReaderImports) ?? []) {
			if (readerImports.has(entry.line)) continue;
			const rebound = entry.line.replace(
				JSON.stringify(entry.source),
				JSON.stringify(resolveAuthoredSpecifier(entry.source, sourceFilename)),
			);
			// A lone import statement has no use site here, so the stripper must not
			// be allowed to treat it as unused and delete it.
			readerImports.set(
				entry.line,
				await stripEmittedTypesFromFragment(rebound, `${renderDataId}:reader-import`, true),
			);
		}
		for (const line of (served ? served.declarations : residueReaderDeclarations) ?? []) {
			if (readerDeclarations.has(line)) continue;
			readerDeclarations.set(
				line,
				await orAuthoredError(
					authored,
					compiled,
					stripEmittedTypesFromFragment(line, `${renderDataId}:reader-declaration`),
				),
			);
		}
		const read = withRenderReadEdges(record);
		const shipped = served ? servedDefinition(read, served, rootsWidget) : read;
		const place = 'view' in shipped ? shared?.places.get(String(definition.name)) : undefined;
		readsShared ||= place !== undefined;
		const { state: _state, view: _view, ...own } = shipped;
		const data = jsonSourceWithNonFiniteNumbers(place === undefined ? shipped : own) ?? 'undefined';
		const reader = readerSource
			? await orAuthoredError(
					authored,
					compiled,
					stripEmittedTypesFromExpression(
						readerSource,
						`${renderDataId}:reader:${String(definition.name)}`,
					),
					() =>
						(compiled.semanticGraph.awaitedInBody ?? []).filter(
							({ componentName }) => componentName === definition.name,
						),
				)
			: undefined;
		const rowHosts = passesRowValues
			? projectsIntoRows
				? 'marklessRowValueHosts'
				: 'marklessRowValues'
			: projectsIntoRows && 'marklessRowHosts';
		if (rowHosts) rowHostImports.add(rowHosts);
		if (spreadsAttributes) namesAttributes = true;
		if (drawsSelectOptions) matchesOptions = true;
		if (spreadsProps) routesSpreads = true;
		if (spreadsInRows) filesRowSpreads = true;
		const givesOwnIds = record.edges?.some((edge) => edge.ownIds) === true;
		if (givesOwnIds) filesOwnIds = true;
		const laterParts = environment === 'client' ? laterPartFunctions(partsDrawnLater, record.rowSurroundings) : [];
		if (laterParts.includes(ROOTS_WITHIN)) findsRoots = true;
		const functions = [
			...(place === undefined
				? []
				: [`state:marklessSharedRecords[${place[0]}]`, `view:marklessSharedRecords[${place[1]}]`]),
			...(reader ? [`readResidue:${reader}`] : []),
			...(rowHosts ? [`rowHosts:${rowHosts}`] : []),
			...(spreadsAttributes ? ['attributeName:marklessAttributeName'] : []),
			...(drawsSelectOptions ? ['selectOptions:marklessSelectOptions'] : []),
			...(spreadsProps ? ['spreadRoutes:marklessSpreadRoutes'] : []),
			...(spreadsInRows ? ['rowSpreads:marklessRowSpreads'] : []),
			...(givesOwnIds ? ['fileOwnIds:marklessFileOwnIds'] : []),
			...laterParts,
			...(initializers.size
				? [
						`initializers:{${[...initializers].map(([id, local]) => `${JSON.stringify(id)}:${local}`).join(',')}}`,
					]
				: []),
		];
		componentEntries.push({ name: JSON.stringify(String(definition.name)), data, functions });
	}
	const preludes = [...initializerImports.values()]
		.map((entry) => entry.line)
		.concat([...readerImports.values(), ...readerDeclarations.values()]);
	const factored = factorRenderDataLiterals(
		componentEntries.map((entry) => entry.data),
		preludes
			.concat(
				componentEntries.map(
					(entry) => `const marklessLiteralReaderScope = {${entry.functions.join(',')}};`,
				),
			)
			.join('\n'),
	);
	// Pay-per-use gate: this module's render data is loaded by exactly the pages
	// that compose it, so a build that needs nothing from the pass never loads it.
	//
	// Two facts turn it on, because the pass does two jobs. It RUNS a widget
	// root's shared seeds, which a module with a `shared-seed` symbol needs; and
	// it FILES the widget-instance token every `shared()` element() handle mints
	// its id from, which a module that roots a subtree-scoped family needs whether
	// or not that family plans a seed. A family of element() handles over constant
	// state plans no seed symbol at all, so gating on seeds alone left its parts
	// minting against a token nobody had filed (MARKLESS_ELEMENT_HANDLE_WIDGET_
	// INSTANCE_MISSING on CSR, while SSR's own marker answered). `rootsWidget` is
	// the compiler's `widgetRootComponents` answer for this module — the same fact
	// the SSR `marklessWidgetRoots` marker publishes — and it is stripped from the
	// record above, so a module the gate turns on pays only the two lines below.
	const seedsShared = compiled.publicRenderModule.componentDefinitions.some((definition) => {
		const record = definition as {
			readonly initialValueKinds?: Readonly<Record<string, string>>;
			readonly rootsWidget?: boolean;
		};
		return (
			record.rootsWidget === true ||
			Object.values(record.initialValueKinds ?? {}).includes('shared-seed')
		);
	});
	return [
		...(environment === 'client' && demandsOverlay(compiled.runtimeDemandMap)
			? [emitOverlayLoaderInstall()]
			: []),
		...(environment === 'client' ? clientBehaviorsLoader(compiled) : []),
		...(seedsShared
			? [
					"import { installMarklessSharedSeedPass } from '@markless/web/fns/shared-seed';",
					'installMarklessSharedSeedPass();',
				]
			: []),
		...[...importedComponents.values()].map(
			(entry) =>
				`import { marklessPrerenderData as ${entry.local} } from ${JSON.stringify(entry.source)};`,
		),
		...[...rowHostImports].map(
			(name) => `import { ${name} } from '@markless/web/fns/${ROW_HOST_MODULES[name]}';`,
		),
		...(namesAttributes
			? ["import { marklessAttributeName } from '@markless/web/fns/attribute-name';"]
			: []),
		...(matchesOptions ? ["import { marklessSelectOptions } from '@markless/web/fns/select-options';"] : []),
		...(filesRowSpreads ? ["import { marklessRowSpreads } from '@markless/web/fns/row-spreads';"] : []),
		...(filesOwnIds ? ["import { marklessFileOwnIds } from '@markless/web/fns/own-ids';"] : []),
		...(findsRoots ? ["import { marklessRootsWithin } from '@markless/web/fns/roots-within';"] : []),
		...(routesSpreads
			? ["import { marklessSpreadRoutes } from '@markless/web/fns/spread-routes';"]
			: []),
		...preludes,
		served ? served.renderDataModuleSource : renderDataModuleSourceFor(compiled, environment),
		...factored.factories,
		...(readsShared
			? [`import { marklessSharedRecords } from ${JSON.stringify(shared!.module.id)};`]
			: []),
		`const marklessPrerenderComponents = {${componentEntries
			.map(
				(entry, index) =>
					`${entry.name}:${entry.functions.length ? `{...${factored.records[index]},${entry.functions.join(',')}}` : factored.records[index]}`,
			)
			.join(',')}};`,
		'export const marklessPrerenderData = {',
		`\trootComponentName: ${JSON.stringify(compiled.renderData.root?.componentName ?? null)},`,
		'\trenderData: marklessRenderData,',
		'\tcomponents: marklessPrerenderComponents,',
		`\timports: {${[...importedComponents].map(([name, entry]) => `${JSON.stringify(name)}:${entry.local}`).join(',')}},`,
		'};',
	].join('\n');
}

type SharedRecordsModule = {
	readonly module: MarklessVirtualModule;
	readonly places: ReadonlyMap<string, readonly [state: number, view: number]>;
};

function moduleWiring(
	compiled: CompileTsrxModuleResult,
	input: TransformTsrxModuleInput,
): NonNullable<MarklessVirtualModule['wiring']> {
	const records = compiled.publicRenderModule.componentDefinitions.map((definition) => {
		const { state, view } = definition as Readonly<Record<string, unknown>>;
		return [state, view];
	});
	const children = new Set<string>();
	for (const { importSource } of compiled.semanticGraph.componentEdges) {
		const linked = importSource && input.importedModuleInterfaces?.[importSource];
		if (linked) children.add(renderDataModuleId(linked.moduleId ?? linked.filename));
	}
	return {
		key: renderDataContentHash(JSON.stringify(records)),
		children: [...children],
		asksPage: compiled.moduleGraphInterface.render.components.some((component) => component.asksPage === true),
	};
}

// Compression already hides a small second copy beside the first; below this a module of its own costs more than it saves.
const MIN_SHARED_RECORD_CHARS = 8_192;

function sharedRecordsModule(
	compiled: CompileTsrxModuleResult,
	encodedModuleId: string,
): SharedRecordsModule | undefined {
	const texts = new Map<string, number>();
	const places = new Map<string, readonly [state: number, view: number]>();
	const placeOf = (text: string) => {
		if (!texts.has(text)) texts.set(text, texts.size);
		return texts.get(text)!;
	};
	for (const definition of compiled.publicRenderModule.componentDefinitions) {
		const record = definition as Readonly<Record<string, unknown>>;
		const [state, view] = [record.state, record.view].map((set) => jsonSourceWithNonFiniteNumbers(set));
		if (state && view) places.set(String(record.name), [placeOf(state), placeOf(view)]);
	}
	if ([...texts.keys()].reduce((sum, text) => sum + text.length, 0) < MIN_SHARED_RECORD_CHARS) return undefined;
	return {
		places,
		module: {
			id: `${SHARED_RECORDS_PREFIX}${encodedModuleId}`,
			type: 'render-data-shared',
			canonicalRenderData: true,
			source: `export const marklessSharedRecords = [${[...texts.keys()].join()}];`,
		},
	};
}

function moduleCompiledRecords(
	compiled: CompileTsrxModuleResult,
	served: ServedRenderDataArtifact,
	input: TransformTsrxModuleInput,
): ModuleCompiledRecords {
	const sets: RecordSet[] = [];
	const unheld: Record<RenderDataForm, number[]> = { served: [], full: [] };
	for (const definition of compiled.publicRenderModule.componentDefinitions) {
		const record = definition as Readonly<Record<string, unknown>>;
		const shipped = servedDefinition(record, served, record.rootsWidget);
		for (const field of ['state', 'view']) {
			const set = record[field] as RecordSet | undefined;
			// JSON text cannot carry a non-finite number, so a page is served such records whole.
			const listed = set && jsonSourceWithNonFiniteNumbers(set) === JSON.stringify(set);
			if (!listed) unheld.full.push(sets.length);
			if (!listed || !(field in shipped)) unheld.served.push(sets.length);
			sets.push(listed ? compiledRecordSet(set) : {});
		}
	}
	const childrenOf = (from?: ServedRenderDataArtifact) =>
		[...childRenderData(compiled, input, from).values()].map(({ moduleId, form }) => ({ moduleId, form }));
	return {
		key: renderDataContentHash(JSON.stringify(sets)).slice('mrd1-'.length),
		sets,
		children: { served: childrenOf(served), full: childrenOf() },
		unheld,
	};
}

// Naming a route's records costs its visitors 2 to 4 KB of code once. The interaction benchmark's records page holds 10,112
// characters of them and saves 1.5 KB an answer; the Epic port's note page holds 56,494 and saves 3.3 KB.
const MIN_NAMED_RECORD_CHARS = 16_384;

/** Where the route's render data holds every record its pages may name, or nothing when naming them would not pay. */
function routeRecordsModule(
	route: ModuleCompiledRecords,
	encodedModuleId: string,
	linked: TransformTsrxModuleInput['linkedCompiledRecords'],
): MarklessVirtualModule | undefined {
	const listed = new Map<string, CompiledRecordSource>();
	const visited = new Set<string>();
	const entries: Array<[key: string, parent: number, place: number, unheld?: Record<number, RecordSet>]> = [];
	const visit = (records: ModuleCompiledRecords, form: RenderDataForm, parent: number, place: number): boolean => {
		const at = entries.length;
		const { key, sets } = records;
		listed.set(key, { key, sets });
		const unheld = records.unheld[form];
		entries.push([key, parent, place]);
		if (unheld.length)
			entries[at]!.push(Object.fromEntries(unheld.map((index) => [index, sets[index]!])));
		return records.children[form].every((child, index) => {
			if (visited.has(child.moduleId)) return true;
			visited.add(child.moduleId);
			const next = linked?.(child.moduleId);
			return next !== undefined && visit(next, child.form, at, index);
		});
	};
	if (!visit(route, 'served', -1, 0)) return undefined;
	const compiledRecords = [...listed.values()];
	const chars = compiledRecords.reduce((sum, { sets }) => sum + JSON.stringify(sets).length, 0);
	if (chars < MIN_NAMED_RECORD_CHARS) return undefined;
	return {
		id: `${COMPILED_RECORDS_PREFIX}${encodedModuleId}`,
		type: 'render-data-records',
		canonicalRenderData: true,
		source: [
			`import { marklessPrerenderData } from ${JSON.stringify(servedRenderDataId(encodedModuleId))};`,
			`export const marklessRecords = { renderData: marklessPrerenderData, modules: ${JSON.stringify(entries)} };`,
		].join('\n'),
		compiledRecords,
	};
}

export async function preflightTsrxModuleDiagnostics(
	input: CompiledTransformInput,
	// The imports the linked facts in `input` were resolved for.
	linkedImports?: ReadonlyArray<SemanticModuleImport>,
): Promise<void> {
	const { compiled, blockingDiagnostics } = await compileWithBlockingDiagnostics(input);
	// Children linked for other imports cannot judge text that parsed; the compile that resolves its own imports will.
	if (
		linkedImports &&
		!blockingDiagnostics.some((diagnostic) => diagnostic.phase === 'parse') &&
		!sameModuleImports(linkedImports, compiled.semanticGraph.moduleImports)
	)
		return;
	await throwIfBlocked(input, blockingDiagnostics);
}

export function sameModuleImports(
	left: ReadonlyArray<SemanticModuleImport>,
	right: ReadonlyArray<SemanticModuleImport>,
): boolean {
	const key = (imports: ReadonlyArray<SemanticModuleImport>) =>
		imports
			.map((entry) =>
				[
					entry.source,
					entry.kind,
					entry.importedName ?? '',
					entry.localName,
					entry.typeOnly === true,
				].join('\0'),
			)
			.sort()
			.join('\n');
	return key(left) === key(right);
}

// The naming closures that decide what this bundler links.
function linkedSymbolInput(
	compiled: CompileTsrxModuleResult,
	input: Pick<
		TransformTsrxModuleInput,
		'filename' | 'moduleId' | 'importedModuleInterfaces' | 'artifactChildMaterializations'
	>,
	renderDataId: string,
	resolverId: string,
	clientLink: boolean,
) {
	return {
		compiled,
		link: input,
		clientLink,
		renderDataId,
		resolverId,
		symbolModuleId: (symbolId: string) => symbolVirtualModuleId(input.filename, symbolId),
		boundaryExportName: (index: number) =>
			scopedSymbolExportName(input.moduleId ?? input.filename, `marklessLinkedBoundaryUpdate${index}`),
		branchExportName: (index: number) =>
			scopedSymbolExportName(input.moduleId ?? input.filename, `marklessLinkedBranchUpdate${index}`),
	} satisfies Parameters<typeof linkedRenderDataBoundarySymbols>[0];
}

type CompiledTransformInput = Pick<
	TransformTsrxModuleInput,
	| 'filename'
	| 'moduleId'
	| 'source'
	| 'textOf'
	| 'buildId'
	| 'symbols'
	| 'importedModuleInterfaces'
	| 'importedModuleConstants'
	| 'importedFunctionWrites'
	| 'artifactChildMaterializations'
	| 'executionLog'
	| 'serverOnlyProps'
	| 'pageAddressProps'
	| 'serverModuleImports'
	| 'childServerReads'
	| 'elementOnlyAttributes'
	| 'deviceTargetFacts'
	| 'routeRoot'
	| 'documentTitle'
	| 'scriptRenderedExports'
	| 'changingProps'
	| 'routeModule'
	| 'buildResults'
	| 'dev'
	| 'authoredPositions'
>;

/** The compiler input a transform compiles; anything else that only needs a module's interface asks for the same one. */
export function transformCompileInput(input: CompiledTransformInput): CompileTsrxModuleInput {
	return {
		filename: input.filename,
		moduleId: input.moduleId,
		source: input.source,
		...(input.serverOnlyProps?.length ? { serverOnlyProps: input.serverOnlyProps } : {}),
		...(input.pageAddressProps?.length ? { pageAddressProps: input.pageAddressProps } : {}),
		...(input.serverModuleImports?.length
			? { serverModuleImports: input.serverModuleImports }
			: {}),
		...(input.childServerReads && input.serverModuleImports?.length
			? { childServerReads: input.childServerReads }
			: {}),
		...(input.elementOnlyAttributes?.length
			? { elementOnlyAttributes: input.elementOnlyAttributes }
			: {}),
		...(input.routeRoot ? { routeRoot: true } : {}),
		...(input.documentTitle ? { documentTitle: true } : {}),
		...(input.scriptRenderedExports ? { scriptRenderedExports: input.scriptRenderedExports } : {}),
		...(input.changingProps ? { changingProps: input.changingProps } : {}),
		...(input.deviceTargetFacts ? { deviceTargetFacts: input.deviceTargetFacts } : {}),
		...(input.buildResults ? { buildResults: input.buildResults } : {}),
		buildId: input.buildId,
		resolverId: `${MARKLESS_VIRTUAL_PREFIX}resolver:${encodeURIComponent(input.filename)}`,
		symbols: input.symbols ?? [],
		importedModuleInterfaces: input.importedModuleInterfaces,
		importedModuleConstants: input.importedModuleConstants,
		importedFunctionWrites: input.importedFunctionWrites,
		artifactChildMaterializations: input.artifactChildMaterializations,
		// 'never' is the consumer posture (MARKLESS_CONSUMER_BUILD); the lab
		// default 'auto' keeps the authored-source strings for dev tooling.
		omitAuthoredSource: normalizeExecutionLogMode(input.executionLog) === 'never',
		...(input.authoredPositions ? { authoredPositions: true } : {}),
	};
}

async function compileWithBlockingDiagnostics(input: CompiledTransformInput) {
	const compiled = await compileTsrxModule(transformCompileInput(input));
	return {
		compiled,
		warnings: moduleDiagnostics(compiled).filter(
			(diagnostic) =>
				diagnostic.severity === 'warning' &&
				diagnostic.suppressed !== true &&
				// A build fails at bundle time on a caller that can change these props, so what it ships is proven fixed.
				!(diagnostic.decidedByProps &&
					(compiled.symbolModules.propDecidedBranches?.some(
						(branch) => branch.symbolId === diagnostic.symbolId && branch.browserRender === 'linked',
					) ||
						routerRendered(input, compiled, diagnostic.decidedByProps.componentName) ||
						(!diagnostic.decidedByProps.readsGlobals &&
							(input.dev !== true ||
								diagnostic.decidedByProps.atCallers === true ||
								diagnostic.decidedByProps.props.length === 0)))),
		),
		blockingDiagnostics: moduleDiagnostics(compiled).filter(
			(diagnostic) => diagnostic.severity === 'error',
		),
	};
}

// The router renders a page anew rather than changing its props, when no module renders it as a child and a query-only navigation does not update it in place.
function routerRendered(
	input: CompiledTransformInput,
	compiled: Awaited<ReturnType<typeof compileTsrxModule>>,
	componentName: string,
): boolean {
	return (
		input.routeRoot === true &&
		compiled.semanticGraph.pageQueryInPlace !== true &&
		compiled.semanticGraph.components?.some(
			(component) => component.name === componentName && component.exportName === 'default',
		) === true
	);
}

// A memoized compile hands every request the same result; walking its whole graph again finds nothing new.
const diagnosticsByCompile = new WeakMap<object, readonly CompilerDiagnostic[]>();

function moduleDiagnostics(compiled: Parameters<typeof collectTsrxModuleDiagnostics>[0]) {
	let diagnostics = diagnosticsByCompile.get(compiled);
	if (!diagnostics) diagnosticsByCompile.set(compiled, (diagnostics = collectTsrxModuleDiagnostics(compiled)));
	return diagnostics;
}

type BlockedInput = Pick<TransformTsrxModuleInput, 'filename' | 'source' | 'textOf'>;

// Emitted code that waits outside an async function, or holds elements outside a component, does not parse; the author gets the code they wrote, not the emitted text.
async function orAuthoredError<T>(
	input: BlockedInput,
	compiled: { readonly semanticGraph: SemanticGraphArtifact },
	stripped: Promise<T>,
	awaited?: () => NonNullable<SemanticGraphArtifact['awaitedInBody']>,
): Promise<T> {
	try {
		return await stripped;
	} catch (error) {
		await throwIfBlocked(input, awaited?.().map(({ diagnostic }) => diagnostic) ?? []);
		await throwIfBlocked(input, compiled.semanticGraph.markupOutsideComponents ?? []);
		throw error;
	}
}

export async function throwIfBlocked(
	input: BlockedInput,
	blockingDiagnostics: readonly CompilerDiagnostic[],
): Promise<void> {
	if (blockingDiagnostics.length === 0) return;
	const sourceOf = await diagnosticSources(input, blockingDiagnostics);
	const details = formatBlockedCompileError(input.filename, sourceOf, blockingDiagnostics);
	throw new MarklessCompileError(
		createCompileErrorPayload({
			filename: input.filename,
			sourceOf,
			diagnostics: blockingDiagnostics,
			details,
		}),
	);
}

// A page's compile can refuse code in a component it renders, whose span counts in that component's file.
async function diagnosticSources(
	{ filename, source, textOf }: BlockedInput,
	diagnostics: readonly CompilerDiagnostic[],
) {
	const sources = new Map<string, string | undefined>([[filename, source]]);
	for (const { primarySpan } of diagnostics)
		if (primarySpan && !sources.has(primarySpan.filename))
			// Without the text the message names the file alone.
			sources.set(
				primarySpan.filename,
				await textOf?.(primarySpan.filename).catch(() => undefined),
			);
	return (file: string) => sources.get(file);
}

function formatBlockedCompileError(
	filename: string,
	sourceOf: (filename: string) => string | undefined,
	diagnostics: readonly CompilerDiagnostic[],
): string {
	const summary = `MARKLESS_COMPILE_BLOCKED: ${filename} has ${diagnostics.length} compiler error(s).`;
	const blocks = diagnostics.map((diagnostic) => {
		const span = diagnostic.primarySpan;
		const source = span && sourceOf(span.filename);
		const position =
			source === undefined ? undefined : formatSourcePosition(source, span!.start);
		const location = position
			? ` (${span!.filename}:${position.line}:${position.column})`
			: span
				? ` (${span.filename})`
				: '';
		return [
			`${diagnostic.code}: ${diagnostic.message}${location}`,
			diagnostic.why,
			diagnostic.suggestions[0]?.message,
			diagnostic.docsUrl,
		]
			.filter((line): line is string => Boolean(line))
			.join('\n');
	});
	return [summary, ...blocks].join('\n\n');
}

function formatSourcePosition(
	source: string,
	start: number,
): { readonly line: number; readonly column: number } {
	const sourceBeforeSpan = source.slice(0, start);
	const lastLineBreak = sourceBeforeSpan.lastIndexOf('\n');
	return {
		line: sourceBeforeSpan.split('\n').length,
		column: sourceBeforeSpan.length - lastLineBreak,
	};
}

function uniqueSymbolsById<T extends { readonly id: string }>(symbols: ReadonlyArray<T>): T[] {
	return [...new Map(symbols.map((symbol) => [symbol.id, symbol])).values()];
}

// Imported child modules were compiled before their parent edges were known, so
// their symbol code still reads the legacy prop graph cell. Bound rows carry the
// parent-proven routes; this adapter makes those reads edge-specific at load time.
function containerScopedResumeView(view: ProtocolViewPayload): ProtocolViewPayload {
	return {
		...view,
		// Match the markless/view locator table served by renderToString().
		locators: (view.locators ?? []).map((locator) => ({
			...locator,
			index: locator.index + 1,
		})),
	};
}

// Planned actions may run lean or fall back to full resume, so their records demand both.
function answersClosurePlans(
	moduleInterface: CompileTsrxModuleResult['moduleGraphInterface'] | undefined,
	loadsValues: boolean,
): boolean {
	const components = moduleInterface?.render.components ?? [];
	// The save watch installs only from full resume's start, which a closure never reaches.
	if (loadsValues && components.some((component) => component.sendingClosureActions)) return false;
	return components.some((component) => component.closureActions);
}

function withServedScalarDemand(
	map: RuntimeDemandMapArtifact,
	served: RuntimeDemandMapArtifact,
): RuntimeDemandMapArtifact {
	const planned = served.actions.filter(
		(action) => action.plan?.kind === 'scalar' || action.plan?.kind === 'closure',
	);
	if (planned.length === 0) return map;
	const union = (left: ReadonlyArray<string>, right: ReadonlyArray<string>) =>
		[...new Set([...left, ...right])].sort();
	const servedRecords = new Map(served.payloadRecords.map((record) => [record.recordId, record]));
	const plannedRecordIds = new Set(planned.flatMap((action) => action.payloadRecordIds));
	return {
		...map,
		payloadRecords: map.payloadRecords.map((record) => {
			const lean = plannedRecordIds.has(record.recordId)
				? servedRecords.get(record.recordId)
				: undefined;
			return lean
				? { ...record, runtimeModuleIds: union(record.runtimeModuleIds, lean.runtimeModuleIds) }
				: record;
		}),
		actions: map.actions.map((action) => {
			const lean = planned.find(
				(candidate) =>
					candidate.hostNodeId === action.hostNodeId &&
					candidate.eventName === action.eventName &&
					candidate.recordKind === action.recordKind,
			);
			if (!lean) return action;
			return {
				...action,
				runtimeModuleIds: union(action.runtimeModuleIds, lean.runtimeModuleIds),
				// The full runtime runs only when the lean path escalates, so first use is the lean path's.
				...(lean.firstUse ? { firstUse: lean.firstUse } : {}),
				...(lean.plan?.kind === 'closure' ? { plan: lean.plan } : {}),
			};
		}),
	};
}

function needsFullResume(
	state: ProtocolStatePayload,
	_view: ProtocolViewPayload,
	runtimeDemandMap: RuntimeDemandMapArtifact,
): boolean {
	if ((state.storage?.length ?? 0) > 0) return true;
	return runtimeDemandMap.payloadRecords.some((record) =>
		RECORD_NEEDS_FULL_RESUME[record.kind](runtimeDemandMap),
	);
}

const RECORD_NEEDS_FULL_RESUME = {
	'async-boundary': () => true,
	behavior: () => false,
	branch: () => true,
	'dom-update': () => false,
	'element-handle': () => true,
	[PROTOCOL_EVENT_ACTION_KIND.event]: () => false,
	[PROTOCOL_EVENT_ACTION_KIND.externalDelegate]: () => false,
	'keyed-repeat': (runtimeDemandMap) => !recordKindReplaced(runtimeDemandMap, 'keyed-repeat'),
	// The overlay behaviour installs from the resume runtime's start, which no lean
	// tier reaches. A marked app on a lean tier would emit the chunk and never run
	// it, so the mark forces the tier that can honour it.
	overlay: () => true,
} satisfies Record<
	RuntimeDemandMapRecordKind,
	(runtimeDemandMap: RuntimeDemandMapArtifact) => boolean
>;

function recordKindReplaced(
	runtimeDemandMap: RuntimeDemandMapArtifact,
	kind: RuntimeDemandMapRecordKind,
): boolean {
	return runtimeDemandMap.recordKinds.some(
		(record) => record.kind === kind && record.replaced === true,
	);
}

/**
 * What the settle module must import, and what the document must carry to use
 * it. Fails closed: a boundary whose runner symbol or whose bound base symbol
 * is not in this page's symbol rows produces no settle module at all, so the
 * page keeps the self-wake path rather than half a settle.
 */
export function planSettleModule(input: {
	readonly boundaries: RenderDataArtifact['boundaries'] | undefined;
	readonly asyncRunners?: Readonly<Record<string, string>>;
	readonly descriptors?: BoundSymbolDescriptorMap;
	readonly symbols: ReadonlyArray<SourceSymbolRow>;
}):
	| {
			readonly runners: ReadonlyArray<{
				readonly node: string;
				readonly symbol: SourceSymbolRow;
			}>;
			readonly derives: ReadonlyArray<{
				readonly id: string;
				readonly symbol: SourceSymbolRow;
			}>;
			readonly bound: PrerenderSettleBoundMap;
	  }
	| undefined {
	const symbolById = new Map(input.symbols.map((symbol) => [symbol.id, symbol]));
	const runners: Array<{ node: string; symbol: SourceSymbolRow }> = [];
	const derives: Array<{ id: string; symbol: SourceSymbolRow }> = [];
	const bound: PrerenderSettleBoundMap = {};
	// No render data means no settled arms to describe, not a build failure.
	for (const boundary of input.boundaries ?? []) {
		const node = boundary.runnerGraphNodeId;
		if (!node) continue;
		const runner = symbolById.get(input.asyncRunners?.[node] ?? '');
		if (!runner) continue;
		const descriptors = input.descriptors?.[boundary.boundaryId] ?? [];
		const rows = descriptors.map((descriptor) => ({
			descriptor,
			symbol: symbolById.get(descriptor.base),
		}));
		// One unresolvable derive symbol means the arm's derived hole could never
		// be filled, so this boundary contributes nothing.
		if (rows.some((row) => !row.symbol)) continue;
		runners.push({ node, symbol: runner });
		for (const row of rows) {
			derives.push({ id: row.descriptor.id, symbol: row.symbol! });
			bound[boundary.boundaryId] = {
				...bound[boundary.boundaryId],
				[row.descriptor.id]: Object.fromEntries(
					row.descriptor.slots.map((slot) => [
						`${slot[0]}|${slot[1].join('.')}`,
						[slot[2], slot[3]] as const,
					]),
				),
			};
		}
	}
	return runners.length > 0 ? { runners, derives, bound } : undefined;
}

// A settled arm filled without the generic resolver still needs to CALL the
// child's compiled derive symbol, which reads the legacy prop cell. Each
// descriptor carries the base symbol the loader resolves plus the parent routes
// those legacy reads map onto — only for the bound symbols reachable from that
// boundary's own arm chunks, so the emission stays a boundary-sized fact.
export function perBoundaryBoundSymbolDescriptors(
	renderData: RenderDataArtifact,
	boundRows: ReadonlyArray<BoundSymbolResolverRow>,
): BoundSymbolDescriptorMap | undefined {
	if (boundRows.length === 0) return undefined;
	const chunks = new Map(renderData.chunks.map((chunk) => [chunk.id, chunk]));
	const descriptors: Record<string, ReadonlyArray<BoundSymbolDescriptor>> = {};
	for (const boundary of renderData.boundaries) {
		const edges = componentEdgesReachableFrom(chunks, boundary.armChunkIds.try);
		const rows = boundRows.filter((row) =>
			row.ancestry.some((step) => edges.has(step.componentEdgeId)),
		);
		if (rows.length === 0) continue;
		descriptors[boundary.boundaryId] = rows.map((row) => ({
			id: row.id,
			base: row.baseSymbolId,
			slots: row.captureSlots.flatMap((slot) =>
				slot.legacyGraphRead && slot.route.kind === 'graph-reference'
					? [
							[
								slot.legacyGraphRead.graphNodeId,
								slot.legacyGraphRead.path,
								slot.route.graphNodeId,
								slot.route.path,
							] as const,
						]
					: [],
			),
		}));
	}
	return Object.keys(descriptors).length > 0 ? descriptors : undefined;
}

function componentEdgesReachableFrom(
	chunks: ReadonlyMap<string, RenderDataArtifact['chunks'][number]>,
	rootChunkId: string,
): ReadonlySet<string> {
	const edges = new Set<string>();
	const pending = [rootChunkId];
	const visited = new Set<string>();
	while (pending.length > 0) {
		const id = pending.pop()!;
		if (visited.has(id)) continue;
		visited.add(id);
		for (const slot of chunks.get(id)?.slots ?? []) {
			if (slot.kind === 'child-component') {
				edges.add(slot.componentEdgeId);
				pending.push(slot.childTemplateId);
				if (slot.projectionChunkId) pending.push(slot.projectionChunkId);
			} else if (slot.kind === 'repeat') {
				pending.push(slot.rowTemplateId);
				if (slot.emptyTemplateId) pending.push(slot.emptyTemplateId);
			} else if (slot.kind === 'branch') {
				pending.push(...slot.armTemplateIds);
			}
		}
	}
	return edges;
}

// The component whose markup wrote each event handler and callback prop.
function componentsOfHandlers(compiled: Pick<CompileTsrxModuleResult, 'semanticGraph' | 'symbolResolver'>) {
	const ofHost = new Map(
		compiled.semanticGraph.events.map((event) => [event.hostNodeId, event.componentName]),
	);
	const ofEdge = new Map(
		compiled.semanticGraph.componentEdges.map((edge) => [edge.id, edge.parentComponentName]),
	);
	return new Map(
		compiled.symbolResolver.symbols.flatMap((symbol) =>
			symbol.kind === 'event-handler'
				? [[symbol.id, ofHost.get(symbol.hostNodeId)] as const]
				: symbol.kind === 'callback-prop'
					? [[symbol.id, ofEdge.get(symbol.componentEdgeId)] as const]
					: [],
		),
	);
}

// A callback prop named like an event may be spread onto the child's element, where it is that event's handler.
function moduleFieldReads(graph: SemanticGraphArtifact) {
	const reading = [
		...graph.events,
		...graph.componentEdges.flatMap((edge) =>
			edge.props.flatMap((prop) =>
				prop.kind === 'callback' && isEventAttribute(prop.name)
					? [{ eventName: normalizeEventName(prop.name), fieldReads: prop.fieldReads }]
					: [],
			),
		),
	].filter((event) => event.fieldReads?.length);
	return reading.length
		? {
				eventNames: [...new Set(reading.map((event) => event.eventName))],
				properties: [...new Set(reading.flatMap((event) => event.fieldReads!))].sort(),
			}
		: undefined;
}

// A client-rendered mount wakes its runtime at idle from the module whose own records, arms and rows included, name idle.
function moduleGlobalEventNames(graph: {
	readonly events: ReadonlyArray<{ readonly eventName: string }>;
}): ReadonlyArray<string> {
	return [
		...new Set(
			graph.events.flatMap((event) => (protocolGlobalEvent(event.eventName) ? [event.eventName] : [])),
		),
	];
}

async function resolvedStylesheetImports(
	requests: ReadonlyArray<string>,
	resolve: TransformTsrxModuleInput['resolveStylesheetImport'],
): Promise<ReadonlyMap<string, string>> {
	return new Map(
		await Promise.all(
			requests.map(async (request) => [request, (await resolve?.(request)) ?? request] as const),
		),
	);
}
