import type { MarklessClientOutput, MarklessEnvironment } from './types.ts';
import { MARKLESS_EXECUTION_LOG_MODULE_ID } from './execution-log.ts';
import { SHARED_INLINE_RESUMER_SOURCES, SHARED_PRERENDER_BOOT } from './shared-inline-sources.ts';
import type { MarklessExecutionLogMode } from './types.ts';
import type {
	InlineResumerSourceVariants,
	PrerenderBootArtifact,
} from '@markless/web/inline/resumer';
import { MARKLESS_COMPONENT_PART_BRAND } from '@markless/web/render-to-string';
import type { StorageSeedMetadata } from '@markless/serializer';
import { ASYNC_PROTOCOL_VERSION, hasLiveSharedDefinitions } from '@markless/serializer';
import { COMPILED_RECORDS_MARK } from '../../serializer/src/protocol/constants.ts';
import { PAGE_URL_FOLLOW_EXPORT } from '../../serializer/src/page-url-follow.ts';
import type {
	PlainExportsArtifact,
	RuntimeDemandMapArtifact,
	SemanticGraphArtifact,
	SsrComponentValue,
} from '@markless/compiler';
import { emitScalarPlanLoader } from './scalar-plan-loader.ts';
import { scalarPlanSourceReference } from './scalar-plan-source.ts';
import { RESIDENT_LOAD_MODULE, emitSymbolRouteTable } from './rebound-symbol-route.ts';
import { MARKLESS_VIRTUAL_PREFIX, symbolVirtualModuleId } from './symbol-module-id.ts';

export {
	MARKLESS_VIRTUAL_PREFIX,
	symbolVirtualModuleId,
	symbolVirtualModuleSourceFile,
} from './symbol-module-id.ts';

export const PLAIN_EXPORT_IMPORTS_META = 'marklessPlainExportImports';
/** What a page's code reads of its host's server-only props, for the host's own build steps. */
export const SERVER_ONLY_PROP_READS_META = 'marklessServerOnlyPropReads';

/** On a symbol module that runs in the browser and reaches a server module import: what it is and what runs it. */
export const BROWSER_RUN_SITE_META = 'marklessBrowserRunSite';

// At or below this count the loader spells one literal `import()` per symbol, so
// those symbol modules are dynamic-import roots and cannot be coalesced.
export const SMALL_SYMBOL_DIRECT_LOAD_LIMIT = 8;

export type SourceSymbolRow = {
	readonly id: string;
	readonly chunk: string;
	readonly exportName: string;
};

export type SourceSymbolRoute = {
	readonly prefix: string;
	readonly importSource: string;
	readonly boundSymbols?: Readonly<Record<string, string>>;
	readonly forwardedSymbols?: Readonly<Record<string, string>>;
	readonly selfRecursive?: true;
};

// A child declared in the SAME module carries an instance path like any other
// composed child, but its symbols live in this module's own resolver: strip the
// path and answer locally instead of importing a child module.
export type SourceSelfSymbolRoute = {
	readonly prefix: string;
	readonly self: true;
	readonly boundSymbols?: Readonly<Record<string, string>>;
};

export type SourceLazySymbolRoute = SourceSymbolRoute | SourceSelfSymbolRoute;

/**
 * What a settle path needs to call ONE bound symbol without the generic
 * resolver: the base symbol the loader resolves, and the legacy prop reads the
 * child's compiled code performs, each paired with the parent route that
 * answers it. `slots` entries are `[readNode, readPath, routeNode, routePath]`
 * — positional because this ships in the emitted module and every key costs
 * document bytes.
 */
export type BoundSymbolDescriptor = {
	readonly id: string;
	readonly base: string;
	readonly slots: ReadonlyArray<
		readonly [string, ReadonlyArray<string>, string, ReadonlyArray<string>]
	>;
};

export type BoundSymbolDescriptorMap = Readonly<
	Record<string, ReadonlyArray<BoundSymbolDescriptor>>
>;

export const MARKLESS_BOUND_SYMBOLS_EXPORT = 'marklessBoundSymbols';

// The two resume entries emitted code imports. Dev has to pre-bundle both or the
// first interaction discovers one and Vite re-optimizes mid-session.
export const RESUME_ENTRY_SPECIFIER = '@markless/core/web/resume';
export const STORAGE_FREE_RESUME_ENTRY_SPECIFIER = '@markless/core/web/resume-storage-free';

/** One module holding several of a source's symbols; it reads back as a symbol module of that source. */
export function symbolGroupVirtualModuleId(filename: string, groupId: string) {
	return symbolVirtualModuleId(filename, groupId);
}

export function encodedSymbolSource(filename: string): string {
	return encodeURIComponent(filename);
}

export function resumeVirtualModuleId(filename: string) {
	return `${MARKLESS_VIRTUAL_PREFIX}resume:${encodeURIComponent(filename)}`;
}

export function prerenderWakeVirtualModuleId(filename: string) {
	return `${MARKLESS_VIRTUAL_PREFIX}prerender-wake:${encodeURIComponent(filename)}`;
}

export function settleVirtualModuleId(filename: string) {
	return `${MARKLESS_VIRTUAL_PREFIX}settle:${encodeURIComponent(filename)}`;
}

/**
 * The settle module: import targets and data, no logic. It carries the DOM
 * filler, each boundary's async runner keyed by graph node, and each bound
 * symbol's compiled derive function keyed by the id the fill plan references.
 * Rolldown resolves the real chunk urls, so nothing here is a url the document
 * has to carry, and a page that never settles an arm never loads it.
 */
export function emitSettleModule(input: {
	readonly runners: ReadonlyArray<{ readonly node: string; readonly symbol: SourceSymbolRow }>;
	readonly derives: ReadonlyArray<{ readonly id: string; readonly symbol: SourceSymbolRow }>;
}): string {
	const imports = [...input.runners, ...input.derives].map((entry) => entry.symbol);
	const seen = new Map<string, string>();
	const lines: string[] = [
		"export { marklessApplySettlePlan as f } from '@markless/web/fns/settle-plan';",
	];
	for (const symbol of imports) {
		if (seen.has(symbol.id)) continue;
		seen.set(symbol.id, symbol.exportName);
		lines.push(`import { ${symbol.exportName} } from ${JSON.stringify(symbol.chunk)};`);
	}
	const entries = (rows: ReadonlyArray<{ readonly key: string; readonly symbolId: string }>) =>
		`{${rows.map((row) => `${JSON.stringify(row.key)}: ${seen.get(row.symbolId)}`).join(',')}}`;
	lines.push(
		`export const r = ${entries(input.runners.map((entry) => ({ key: entry.node, symbolId: entry.symbol.id })))};`,
	);
	lines.push(
		`export const d = ${entries(input.derives.map((entry) => ({ key: entry.id, symbolId: entry.symbol.id })))};`,
	);
	return `${lines.join('\n')}\n`;
}

export function prerenderWakeVirtualModuleSourceFile(moduleId: string): string | null {
	const bare = moduleId.startsWith('\0') ? moduleId.slice(1) : moduleId;
	const prefix = `${MARKLESS_VIRTUAL_PREFIX}prerender-wake:`;
	if (!bare.startsWith(prefix)) return null;
	try {
		return decodeURIComponent(bare.slice(prefix.length));
	} catch {
		return null;
	}
}

export function scopedSymbolExportName(moduleId: string, exportName: string) {
	return `${exportName}_${stringHash(moduleId)}`;
}

export function rewriteSymbolModuleExport(
	source: string,
	fromExportName: string,
	toExportName: string,
) {
	const at = symbolModuleExportAt(source, fromExportName);
	return at < 0 ? source : source.slice(0, at) + toExportName + source.slice(at + fromExportName.length);
}

/** Where a symbol module writes the name it exports, or -1. */
export function symbolModuleExportAt(source: string, exportName: string): number {
	for (const form of ['export function ', 'export async function ', 'export const ']) {
		const at = source.indexOf(form + exportName);
		if (at >= 0) return at + form.length;
	}
	return -1;
}

export function payloadModule(payload: {
	readonly state: unknown;
	readonly runtimeDemandMap?: unknown;
	readonly view: unknown;
}) {
	return [
		`export const state = ${JSON.stringify(payload.state, null, '\t')};`,
		`export const runtimeDemandMap = ${JSON.stringify(withoutFirstUse(payload.runtimeDemandMap), null, '\t')};`,
		`export const view = ${JSON.stringify(payload.view, null, '\t')};`,
		'',
	].join('\n');
}

// Only the build-time pack planner reads first-use demand; no runtime path does.
export function withoutFirstUse(runtimeDemandMap: unknown): unknown {
	const map = runtimeDemandMap as
		| {
				readonly actions?: ReadonlyArray<object>;
				readonly armActions?: unknown;
				readonly firstUsePage?: unknown;
				readonly propDecidedRows?: unknown;
				readonly rowStandIns?: unknown;
		  }
		| undefined;
	if (
		!map?.actions?.some((action) => 'firstUse' in action) &&
		!(map && ('firstUsePage' in map || 'armActions' in map || 'propDecidedRows' in map || 'rowStandIns' in map))
	)
		return runtimeDemandMap;
	const { firstUsePage: _firstUsePage, armActions: _armActions, propDecidedRows: _propDecidedRows, rowStandIns: _rowStandIns, ...rest } = map;
	return {
		...rest,
		...(map.actions
			? {
					actions: map.actions.map((action) => {
						const { firstUse: _firstUse, ...fields } = action as {
							readonly firstUse?: unknown;
						};
						return fields;
					}),
				}
			: {}),
	};
}

/** The module-local name a direct-CSR module's root renders under. */
function csrRootLocalName(rootExportName: string): string {
	return `marklessCsr${rootExportName}`;
}

// The direct-CSR module declares its root as `export function <Root>()`. This
// module publishes ONE binding per component name (see emitComponentExports),
// so that declaration becomes module-local and the published name is the merged
// surface instead. Leaving both would be a duplicate declaration - a SyntaxError
// in every variant that carries the direct module and the SSR module at once.
function emitPublicRenderModule(
	source: string,
	input: { readonly executionLogEnabled: boolean; readonly rootExportName: string | null },
): string {
	if (!input.rootExportName) return source;
	const declaration = `export function ${input.rootExportName}()`;
	if (!source.includes(declaration)) {
		throw new Error(`MARKLESS_CSR_ROOT_DECLARATION_MISSING: ${input.rootExportName}`);
	}
	const localName = csrRootLocalName(input.rootExportName);
	if (!input.executionLogEnabled) {
		return source.replace(declaration, `function ${localName}()`);
	}
	const implementationName = `marklessRender${input.rootExportName}`;
	return [
		source.replace(declaration, `function ${implementationName}()`),
		`function ${localName}() {`,
		`\tconst output = ${implementationName}();`,
		'\tif (globalThis.__mxLog) globalThis.__mxLoadLog().then(log => log.logMarklessRenderSummary());',
		'\treturn output;',
		'}',
	].join('\n');
}

/** A server-only prop's members the page's code reads, as the server page artifact carries them for its host. */
export type ServerOnlyPropReads = Omit<
	NonNullable<SemanticGraphArtifact['serverOnlyProps']>[number],
	'componentName'
>;

export function emitSourceModule(input: {
	readonly filename: string;
	readonly payloadId: string;
	readonly resolverId: string;
	readonly environment: MarklessEnvironment;
	readonly clientOutput: MarklessClientOutput;
	readonly resumeModuleUrl?: string;
	readonly prerenderWakeModuleUrl?: string;
	readonly headInjections?: ReadonlyArray<{
		readonly tag: string;
		readonly attributes?: Record<string, string>;
		readonly children?: string;
		readonly location: 'head' | 'body';
	}>;
	readonly storageSeeds?: ReadonlyArray<StorageSeedMetadata>;
	readonly storageSeedImports?: ReadonlyArray<string>;
	readonly serverOnlyPropReads?: ReadonlyArray<ServerOnlyPropReads>;
	readonly executionLog?: MarklessExecutionLogMode;
	readonly inlineResumerSources?: InlineResumerSourceVariants;
	readonly prerenderBoot?: PrerenderBootArtifact;
	/** Server modules read the inline boot sources from this one module rather than each carrying a copy. */
	readonly sharedInlineSourcesModuleId?: string;
	readonly needsFullResume?: boolean;
	readonly dev?: boolean;
	readonly devResumeReexport?: boolean;
	readonly publicRenderModuleSource: string;
	readonly publicRenderRootExportName: string | null;
	readonly publicSsrModuleSource: string;
	readonly publicRenderSsrExportName: string | null;
	/** SSR entry per exported component, for a module that serves more than one. */
	readonly publicRenderSsrComponentExports?: ReadonlyArray<{
		readonly exportName: string;
		readonly ssrFunctionName: string;
		readonly asValue?: SsrComponentValue;
	}>;
	readonly renderDataId?: string;
	/** This module or a component it renders has an `attach` or `onVisible` (the analyzer's `behaviorRecords`). */
	readonly rendersBehaviors?: boolean;
	readonly rendersRowBehaviors?: boolean;
	readonly behaviorCallbacks?: boolean;
	/** The events cancelled from inside a block of this module or a component it renders (the analyzer's `blockCancels`). */
	readonly blockCancels?: ReadonlyArray<string>;
	// An imported component fills rows through its render-data reader.
	readonly linkedRowSlotReaders?: boolean;
	readonly linkedRowComponents?: boolean;
	readonly linkedRowTemplates?: boolean;
	readonly linkedNestedRepeats?: boolean;
	readonly linkedNestedPartRows?: boolean;
	readonly linkedRowArms?: boolean;
	readonly linkedRowHands?: boolean;
	readonly linkedNestedRowCollections?: boolean;
	readonly linkedRowBranches?: boolean;
	readonly linkedRowTextRuns?: boolean;
	readonly linkedTextBesideRows?: boolean;
	readonly linkedEmptyArmSlots?: boolean;
	readonly canonicalRenderData?: boolean;
	readonly symbols: ReadonlyArray<SourceSymbolRow>;
	readonly behaviorSymbols?: ReadonlyArray<SourceSymbolRow>;
	/**
	 * Names the authored module exports as shared definitions (`export const
	 * nscShared = shared(...)`). The emitted module replaces the authored one
	 * wholesale, so without these a `.ts` barrel re-exporting the name never
	 * links.
	 */
	readonly sharedDefinitionExports?: ReadonlyArray<string>;
	readonly plainExports?: PlainExportsArtifact;
	readonly symbolRoutes: ReadonlyArray<SourceLazySymbolRoute>;
	readonly ownerFilePathSymbols?: ReadonlyArray<string>;
	readonly hasBoundSymbols?: boolean;
	readonly prerenderRecords?: boolean;
	readonly directCsr?: boolean;
	/** This module places a component that has an @if, @switch or @try (the analyzer's `placedBlocks`). */
	readonly placedBlocks?: boolean;
	/**
	 * Set where a page resumes from served records: its client render path loads the full render
	 * data from here on demand, so nothing that merely imports this module downloads it.
	 */
	readonly lazyFullRenderDataId?: string;
	/** Whether the app's serialized state defines computed nodes. */
	readonly hasComputedState?: boolean;
	/** Whether a computed of the module's tree reads an element() roster. */
	readonly rosterDerivation?: boolean;
	/** Whether it serves async computeds, and whether a reader pairs one with an input of its key. */
	readonly asyncPlanes?: AsyncPlanesDemand;
	/** The page's records can hold a shared() definition (the analyzer's `holdsShared`). */
	readonly holdsShared?: boolean;
	readonly hasOverlayMarks?: boolean;
	readonly hasLiveSharedState?: boolean;
	/** The module's tree reaches a storage() cell, its own or an imported child's. */
	readonly storageCells?: boolean;
	/** The component this module serves as a page draws an `onIdle`, itself or through what it renders. */
	readonly rootWakesAtIdle?: boolean;
	/** The document and window record names this module's own elements own (`document.keydown`). */
	readonly globalEventNames?: ReadonlyArray<string>;
	/** The events whose handlers read their form field, and the properties they read. */
	readonly fieldReads?: { readonly eventNames: ReadonlyArray<string>; readonly properties: ReadonlyArray<string> };
	readonly runtimeDemandMap?: unknown;
	readonly scalarActions?: RuntimeDemandMapArtifact['actions'];
	// Plain-SSR actions whose closure plans a composing page may route to.
	readonly closureActions?: RuntimeDemandMapArtifact['actions'];
	// The symbol routes toward children that compiled closure plans.
	readonly closurePlanRoutes?: ReadonlyArray<SourceLazySymbolRoute>;
}) {
	if (input.directCsr && input.prerenderRecords) input = { ...input, prerenderRecords: false };
	const symbolsOnly = input.environment === 'client' && input.clientOutput === 'symbols-only';
	const routeSymbols = input.environment === 'client' && input.symbolRoutes.length > 0;
	const canonicalRenderData =
		input.environment === 'client' &&
		!symbolsOnly &&
		!input.prerenderRecords &&
		input.canonicalRenderData === true &&
		input.publicRenderRootExportName === null &&
		!!input.publicSsrModuleSource &&
		!!input.renderDataId;
	// Whether the compiler's SSR body lands in THIS module. Its per-component
	// functions spread bare `marklessRenderData`, so the import list has to widen
	// wherever this is true.
	const emitsSsrBody =
		!!input.publicSsrModuleSource &&
		!(
			input.environment === 'client' &&
			(symbolsOnly || (!input.prerenderRecords && !input.dev))
		);
	// The direct-CSR module only reaches the emitted module in the variants below;
	// everywhere else its root has no binding here, so `renderCsr` has nothing to
	// point at and the root's published name carries the SSR surface alone.
	const csrRootName =
		input.environment !== 'server' &&
		!symbolsOnly &&
		!input.prerenderRecords &&
		input.publicRenderRootExportName
			? csrRootLocalName(input.publicRenderRootExportName)
			: null;
	return [
		(!input.publicSsrModuleSource && !input.publicRenderModuleSource) ||
		symbolsOnly ||
		!input.renderDataId ||
		(input.environment === 'client' &&
			!input.publicRenderModuleSource &&
			!input.prerenderRecords &&
			!input.dev &&
			!canonicalRenderData)
			? ''
			: canonicalRenderData
				? emitsSsrBody
					? `import { marklessPrerenderData, marklessRenderData } from ${singleQuoted(input.renderDataId)};`
					: input.lazyFullRenderDataId
						? ''
						: `import { marklessPrerenderData } from ${singleQuoted(input.renderDataId)};`
				: `import { marklessRenderData } from ${singleQuoted(input.renderDataId)};`,
		symbolsOnly
			? ''
			: `import { state as payloadState, view as payloadView, runtimeDemandMap as payloadRuntimeDemandMap } from ${singleQuoted(input.payloadId)};`,
		sharedInlineSources(input)
			? `import { ${SHARED_INLINE_RESUMER_SOURCES} as marklessInlineResumerSources, ${SHARED_PRERENDER_BOOT} as marklessPrerenderBoot } from ${singleQuoted(input.sharedInlineSourcesModuleId!)};`
			: null,
		// A CSR mount builds its graph from this module, never from a resume
		// module, so a computed-using CSR app installs the plane here instead.
		// Server-rendered apps install it in their resume module: putting it here
		// too would drag the plane into the eager container chunk of a page that
		// may never resume.
		input.environment === 'client' &&
		input.directCsr === true &&
		input.hasComputedState === true
			? [
					"import { installMarklessDerivedReconcile } from '@markless/web/fns/reconcile-plane';",
					'installMarklessDerivedReconcile();',
				].join('\n')
			: null,
		// Every client module serving or composing async values installs their planes; installing twice is one assignment.
		input.environment === 'client' &&
		input.asyncPlanes?.async === true
			? emitAsyncPlanesInstall(input.asyncPlanes)
			: null,
		input.environment === 'client' && input.holdsShared === true ? emitSharedPlaneInstall() : null,
		// Same split for the live roster: a CSR mount reaches the runtime's start
		// through THIS module, so without the loader here a row added after mount
		// would never be renumbered. The line is page-agnostic, so a resumed page
		// writing it twice is the same assignment.
		input.environment === 'client' && input.rosterDerivation === true
			? emitRosterResumeLoaderInstall()
			: null,
		// Same split for elevation, and for the same reason: a CSR mount reaches the
		// runtime's start without ever loading a resume module, so a marked CSR app
		// has to name the behaviour here or it would never install.
		input.environment === 'client' && input.hasOverlayMarks === true
			? emitOverlayLoaderInstall()
			: null,
		input.environment === 'client' && input.hasLiveSharedState === true
			? emitSharedInstancesLoaderInstall()
			: null,
		input.environment === 'client' && input.storageCells === true
			? emitStoragePlaneLoaderInstall()
			: null,
		// And for `onIdle`: a page drawn in the browser starts at idle only when its component draws one.
		wakesAtIdle(input, symbolsOnly)
			? "import { startMarklessIdleWake } from '@markless/web/fns/idle-trigger';"
			: null,
		// A composed page loads a child only as its symbols, so the relay rides there too.
		input.environment === 'client' && (input.globalEventNames?.length ?? 0) > 0
			? emitGlobalEventRelayInstall(input.globalEventNames!)
			: null,
		input.environment === 'client' && input.fieldReads ? emitFieldCaptureInstall(input.fieldReads) : null,
		// And the same split again for the row mints. A CSR mount reaches
		// the resume runtime through THIS module and never evaluates a resume
		// module, so without the loader here its rows silently never build in
		// production - dev only worked because the dev-only resume re-export below
		// dragged the resume module in. The line is page-agnostic, so installing it
		// twice on a resumed page is the same assignment, not a second page's.
		input.environment === 'client' ? clientRowMintLoader(input) : null,
		'',
		emitLoadSymbol(input),
		symbolsOnly && input.scalarActions
			? emitScalarPlanLoader(
					input.scalarActions,
					input.symbolRoutes.map((route) =>
						'importSource' in route
							? {
									...route,
									importSource: scalarPlanSourceReference(route.importSource),
								}
							: route,
					),
				)
			: '',
		symbolsOnly &&
		input.closureActions &&
		emitsClosurePlanLoader(input.closureActions, input.closurePlanRoutes ?? [])
			? `${emitClosurePlanRoute(input.closurePlanRoutes ?? [], 'loadClosureActionPlan', input.closureActions)}\nexport { loadClosureActionPlan };`
			: null,
		input.behaviorSymbols?.length
			? emitDirectSourceSymbolLoader(
					input.behaviorSymbols,
					'readMarklessBehaviorSourceSymbol',
				).replace('function loadSymbol(', 'function loadBehaviorSymbol(')
			: '',
		input.environment === 'client' && input.executionLog !== 'never'
			? emitExecutionLogLoader()
			: '',
		routeSymbols ? 'const marklessLoadLocalSymbol = loadSymbol;' : '',
		(symbolsOnly || input.publicRenderRootExportName === null) && !routeSymbols
			? 'export { loadSymbol };'
			: '',
		symbolsOnly ? '' : 'export { payloadView };',
		symbolsOnly ? '' : 'export { payloadRuntimeDemandMap };',
		// Dev only: re-export the resume entry from the virtual resume module so the
		// inline resumer can import THIS source module (keeping the .tsui in the client
		// module graph — vite's no-accepting-boundary full-reload depends on it).
		// Production never emits this edge: CSR builds must not reach resume code.
		// (emitted in every client variant incl. symbols-only — the inline resumer's
		// dev resumeModuleUrl points here and expects the resume entry.)
		input.devResumeReexport && input.environment === 'client'
			? `export { resumeContainerEvent } from ${singleQuoted(resumeVirtualModuleId(input.filename))};`
			: '',
		'',
		input.environment === 'server' || symbolsOnly || input.prerenderRecords
			? ''
			: emitPublicRenderModule(input.publicRenderModuleSource, {
					executionLogEnabled: input.executionLog !== 'never',
					rootExportName: input.publicRenderRootExportName,
				}),
		// Code of the module can hold a component before the module's end, where the component is filled in.
		...(emitsSsrBody ? (input.publicRenderSsrComponentExports ?? []) : []).flatMap((component) =>
			component.asValue
				? [`${component.asValue === 'exported' ? 'export ' : ''}const ${component.exportName} = {};`]
				: [],
		),
		emitsSsrBody ? input.publicSsrModuleSource : '',
		routeSymbols
			? emitLazySymbolRouteFunction(
					input.symbolRoutes,
					'marklessSsrLoadSymbolRoute',
					'marklessLoadLocalSymbol',
					input.scalarActions !== undefined,
					input.ownerFilePathSymbols,
				)
			: '',
		routeSymbols && !symbolsOnly && input.directCsr === true && input.placedBlocks === true
			? emitComposedArmRecordsInstall()
			: null,
		symbolsOnly && routeSymbols ? 'export { marklessSsrLoadSymbolRoute as loadSymbol };' : '',
		symbolsOnly
			? ''
			: emitCompiledAppDefault({
					environment: input.environment,
					executionLog: input.executionLog,
					headInjections: input.headInjections,
					storageSeeds: input.storageSeeds,
					storageSeedImports: input.storageSeedImports,
					serverOnlyPropReads: input.serverOnlyPropReads,
					inlineResumerSources: input.inlineResumerSources,
					prerenderBoot: input.prerenderBoot,
					sharedInlineSources: sharedInlineSources(input),
					resumeModuleUrl: input.resumeModuleUrl,
					prerenderWakeModuleUrl: input.prerenderWakeModuleUrl,
					rootExportName: input.publicRenderRootExportName,
					csrRootName,
					symbolLoaderName: routeSymbols ? 'marklessSsrLoadSymbolRoute' : 'loadSymbol',
					ssrExportName: input.publicRenderSsrExportName,
					ssrComponents: input.publicRenderSsrComponentExports ?? [],
					servesModuleCode: emitsSsrBody,
					canonicalRenderData,
					...(canonicalRenderData && !emitsSsrBody && input.lazyFullRenderDataId
						? { lazyFullRenderDataId: input.lazyFullRenderDataId }
						: {}),
					prerenderRecords: input.prerenderRecords,
					dev: input.dev,
					wakesAtIdle: wakesAtIdle(input, symbolsOnly),
				}),
		// Emitted in every variant, symbols-only included: a barrel re-exporting
		// the name has to link whatever this build serves.
		...emitSharedDefinitionExports(
			input.sharedDefinitionExports ?? [],
			input.publicRenderSsrComponentExports ?? [],
		),
		...emitPlainExports(input.plainExports, emitsSsrBody, [
			...(input.publicRenderSsrComponentExports ?? []).map((component) => component.exportName),
			...(input.sharedDefinitionExports ?? []),
		]),
		'',
	]
		.filter((line): line is string => line !== null)
		.join('\n');
}

export const MARKLESS_SHARED_CALL_UNCOMPILED = 'MARKLESS_SHARED_CALL_UNCOMPILED';

/**
 * One real ES named export per authored shared definition, bound to a callable
 * that only ever throws.
 *
 * The export exists for two reasons, and neither is "run the definition".
 * Linking first: a `.ts` barrel writing `export { nscShared as state } from
 * './family.tsui'` is resolved before anything runs, and the emitted module
 * replacing the authored one wholesale made that a SyntaxError. Failing closed
 * second: a compiled consumer's `family.state()` is lowered by the compiler and
 * never reaches this binding, so anything that DOES reach it is an uncompiled
 * call site, which cannot be served correctly — a shared instance resolves
 * against the widget the caller renders under, and an uncompiled call has no
 * such caller. It throws by name rather than quietly becoming a second,
 * unratified runtime API.
 */
function emitSharedDefinitionExports(
	sharedExports: ReadonlyArray<string>,
	ssrComponents: ReadonlyArray<{ readonly exportName: string }>,
): ReadonlyArray<string> {
	if (sharedExports.length === 0) return [];
	// A name this module already binds would be a duplicate declaration, so it is
	// a loud build error, never a silently skipped export the barrel then fails
	// to find.
	const taken = new Set<string>([
		...RESERVED_MODULE_BINDINGS,
		...ssrComponents.map((component) => component.exportName),
	]);
	return sharedExports.map((name) => {
		if (taken.has(name)) throw new Error(`MARKLESS_SHARED_EXPORT_NAME_RESERVED: ${name}`);
		taken.add(name);
		const message = `${MARKLESS_SHARED_CALL_UNCOMPILED}: ${name} — a shared definition can only be called from a compiled module; this call site was not compiled.`;
		return `export const ${name} = () => { throw new Error(${JSON.stringify(message)}); };`;
	});
}

// The SSR body already declares the file's module scope; every other variant carries what the exports reach.
function emitPlainExports(
	plainExports: PlainExportsArtifact | undefined,
	declaredHere: boolean,
	exportedHere: ReadonlyArray<string>,
): ReadonlyArray<string> {
	if (!plainExports) return [];
	const taken = new Set([...RESERVED_MODULE_BINDINGS, ...exportedHere]);
	for (const { exportName, localName } of plainExports.names) {
		if (taken.has(exportName) || (!declaredHere && RESERVED_MODULE_BINDINGS.has(localName)))
			throw new Error(`MARKLESS_PLAIN_EXPORT_NAME_RESERVED: ${exportName}`);
		taken.add(exportName);
	}
	const specifiers = plainExports.names
		.map(({ exportName, localName }) =>
			exportName === localName ? localName : `${localName} as ${exportName}`,
		)
		.join(', ');
	return [
		...(declaredHere ? [] : [...plainExports.imports, ...plainExports.declarations]),
		`export { ${specifiers} };`,
	];
}

/**
 * Whether this app's serialized state defines any computed node. Computed
 * definitions are what `createRuntimeGraph` turns into derived graph nodes on
 * resume, so they are exactly the apps derived reconciliation can act on.
 */
function payloadHasComputed(payloadState: unknown): boolean {
	const computed = (payloadState as { readonly computed?: ReadonlyArray<unknown> } | undefined)
		?.computed;
	return Array.isArray(computed) && computed.length > 0;
}

export type AsyncPlanesDemand = {
	readonly async: boolean;
	readonly held: boolean;
	readonly chain?: boolean;
	readonly blocking?: boolean;
	readonly unsent?: boolean;
};

// The only place the async and matched-value planes are named, so an app that serves neither emits neither; it installs them for composed components too.
export function payloadAsyncPlanes(
	payloadState: unknown,
	composed?: Partial<AsyncPlanesDemand>,
	payloadView?: unknown,
): AsyncPlanesDemand {
	const computed =
		(payloadState as { readonly computed?: ReadonlyArray<{ async?: boolean; holds?: boolean }> })
			?.computed ?? [];
	return {
		async: !!composed?.async || computed.some((record) => record.async === true),
		held: !!composed?.held || computed.some((record) => record.holds === true),
		chain:
			!!composed?.chain ||
			!!(payloadView as { readonly asyncBoundaries?: ReadonlyArray<{ showsChain?: true }> } | undefined)?.asyncBoundaries?.some(
				(boundary) => boundary.showsChain,
			),
		blocking: !!composed?.blocking,
		unsent: !!composed?.unsent,
	};
}

function emitAsyncPlanesInstall(planes: AsyncPlanesDemand | undefined): string | null {
	if (!planes?.async) return null;
	return [
		"import { installMarklessAsyncPlane } from '@markless/web/fns/async-plane';",
		'installMarklessAsyncPlane();',
		...(planes.held
			? [
					"import { installMarklessHeldInputs } from '@markless/web/fns/held-inputs-plane';",
					'installMarklessHeldInputs();',
				]
			: []),
		...(planes.chain
			? ["import { installMarklessShownChain } from '@markless/web/fns/chain-shown';", 'installMarklessShownChain();']
			: []),
		...(planes.blocking
			? ["import { installMarklessBlockingTry } from '@markless/web/fns/blocking-try';", 'installMarklessBlockingTry();']
			: []),
		// After the two it adds to.
		...(planes.unsent
			? ["import { installMarklessUnsentReads } from '@markless/web/fns/unsent-reads';", 'installMarklessUnsentReads();']
			: []),
	].join('\n');
}

/** The one line a page needs whose block holds a handler that cancels: only a module whose analysis found one names the part. */
export function lateCancelInstall(events: ReadonlyArray<string> | undefined): string | null {
	return events
		? `import { hearLateCancels } from '@markless/web/fns/late-cancel';\nhearLateCancels(${JSON.stringify(events)});`
		: null;
}

// The graph is built synchronously from the page's first press, so the shared() half comes with the page's own module.
export function emitSharedPlaneInstall(): string {
	return [
		"import { installMarklessSharedPlane } from '@markless/web/fns/shared-plane';",
		'installMarklessSharedPlane();',
	].join('\n');
}

function wakesAtIdle(
	input: { readonly environment: string; readonly rootWakesAtIdle?: boolean },
	symbolsOnly: boolean,
): boolean {
	return input.environment === 'client' && input.rootWakesAtIdle === true && !symbolsOnly;
}

export function emitIdleTriggerInstall(): string {
	return [
		"import { installMarklessIdle } from '@markless/web/fns/idle-trigger';",
		'installMarklessIdle();',
	].join('\n');
}

/** A page rendered in the browser has no served capture; one that was served already hears these events. */
export function emitFieldCaptureInstall(reads: {
	readonly eventNames: ReadonlyArray<string>;
	readonly properties: ReadonlyArray<string>;
}): string {
	return [
		"import { captureEventFields } from '@markless/web/fns/field-capture';",
		`captureEventFields(${JSON.stringify(reads.eventNames)}, ${JSON.stringify(reads.properties)});`,
	].join('\n');
}

/** Only a module that owns a document or window record names the relay, so no other app ships it. */
export function emitGlobalEventRelayInstall(names: ReadonlyArray<string>): string {
	return `void import('@markless/web/fns/global-relay').then((m) => m.marklessRelayGlobalEvents(${JSON.stringify(names)}));`;
}

/**
 * The one line that makes elevation cost nothing until it is used.
 *
 * Writing the `import()` specifier HERE rather than in the runtime is the whole
 * mechanism: a module every app loads cannot name the behaviour without making
 * every app ship its chunk. The handoff is a global rather than a slot module
 * for the same reason - a slot module is bytes every app pays for a capability
 * most of them do not have. Nothing is fetched until the runtime calls it.
 */
export function emitOverlayLoaderInstall(): string {
	return [
		'globalThis.__marklessOverlay = (root) =>',
		"\troot.querySelector('[overlay]')",
		"\t\t? import('@markless/web/fns/overlay').then((m) => m.installOverlayBehavior(root))",
		'\t\t: undefined;',
	].join('\n');
}

/**
 * The same one line for the live roster, gated on the compiler's own fact: a
 * tree in which no computed reads an element() roster never names the module.
 *
 * Both call sites (the start-up wiring and a sync computed's re-derive) sit in
 * modules every resumed page runs, which is why neither may write the specifier.
 * A composed MDX route writes it too: it cannot see its islands' computeds.
 */
/**
 * The same one line for shared() instances that outlive the page: graph
 * construction, resume start and CSR mount sit in modules every app loads, so the
 * specifier lives only in a module whose state declares a non-widget definition.
 */
/** Only a module whose tree reaches a storage() cell names the storage plane, so no other page downloads it. */
export function emitStoragePlaneLoaderInstall(): string {
	return "globalThis.__marklessStoragePlane ??= () => import('@markless/web/fns/storage-plane');";
}

export function emitSharedInstancesLoaderInstall(): string {
	return "globalThis.__marklessSharedInstances ??= () => import('@markless/web/fns/shared-start');";
}

// An MDX page's islands never load before its resume builds the graph, so its route installs their planes on demand.
export function emitAsyncPlanesLoaderInstall(): string {
	return "globalThis.__marklessAsyncPlanes ??= (state) => state.computed.some((c) => c.async) && Promise.all([import('@markless/web/fns/async-plane').then((m) => m.installMarklessAsyncPlane()), state.computed.some((c) => c.holds) && import('@markless/web/fns/held-inputs-plane').then((m) => m.installMarklessHeldInputs())]);";
}

export function emitRosterResumeLoaderInstall(): string {
	return "globalThis.__marklessRosterResume ??= () => import('@markless/web/fns/roster-resume');";
}

/**
 * The same one line for the row mint, and for the same reason.
 *
 * `resume-keyed-repeats` is loaded by EVERY repeat, so it cannot name the
 * building half: doing so makes an app whose rows only reorder emit the mint
 * chunk anyway. Written here, the specifier exists only in a build the compiler
 * recorded a mintable repeat for; the repeat runtime reads the loader off the
 * global and refuses to build without one.
 */
function emitRowMintLoaderInstall(): string {
	return "globalThis.__marklessRowMint ??= () => import('@markless/web/fns/row-mint');";
}

/**
 * The same one line for per-enclosing-row wiring: only a page holding a `@for`
 * inside another `@for`'s rows names the module, so no other app emits its chunk.
 */
function nestedRepeatsLoader(
	runtimeDemandMap: unknown,
	linked = false,
	linkedCollections = false,
	linkedPartRows = false,
): string | null {
	if (!linked && !demandsKeyedRepeatModule(runtimeDemandMap, NESTED_REPEATS_RUNTIME_MODULE_ID))
		return null;
	return [
		// This wiring covers every nested list the plain one does, so it takes the place of one an earlier page installed.
		...(linkedPartRows ||
		demandsKeyedRepeatModule(runtimeDemandMap, NESTED_PART_ROWS_RUNTIME_MODULE_ID)
			? [
					'globalThis.__marklessNestedRepeats = (...input) =>',
					"\timport('@markless/web/fns/nested-part-rows').then((nested) => nested.wireNestedPartRows(...input));",
				]
			: [
					'globalThis.__marklessNestedRepeats ??= (...input) =>',
					"\timport('@markless/web/fns/nested-repeats').then((nested) => nested.wireNestedRepeats(...input));",
				]),
		// A nested list worked out from an expression per enclosing row loads its own module, so other nested lists do not.
		...(linkedCollections ||
		demandsKeyedRepeatModule(runtimeDemandMap, NESTED_ROW_COLLECTION_RUNTIME_MODULE_ID)
			? [
					'globalThis.__marklessNestedRowCollections ??= (...input) =>',
					"\timport('@markless/web/fns/nested-row-collection').then((rows) => rows.nestedRowCollections(...input));",
				]
			: []),
	].join('\n');
}

const BEHAVIORS_RUNTIME_MODULE_ID = 'web/resume-behaviors';

/** The same one line for attach and onVisible: only a module whose analysis found one, itself or in a component it renders, names the behavior runtime. */
export function behaviorsLoader(
	runtimeDemandMap: unknown,
	rendersBehaviors: boolean | undefined,
	behaviorCallbacks: boolean | undefined,
): string | null {
	if (rendersBehaviors !== true && !demandsCapability(runtimeDemandMap, BEHAVIORS_RUNTIME_MODULE_ID))
		return null;
	// Assigned, not defaulted: another module on the page may have named the runtime that runs no callbacks.
	if (behaviorCallbacks)
		return "globalThis.__marklessBehaviors = () => import('@markless/web/fns/behavior-callbacks');";
	return "globalThis.__marklessBehaviors ??= () => import('@markless/web/fns/behaviors');";
}

function demandsCapability(runtimeDemandMap: unknown, moduleId: string): boolean {
	const demand = runtimeDemandMap as { readonly capabilityModuleIds?: ReadonlyArray<string> } | undefined;
	return demand?.capabilityModuleIds?.includes(moduleId) === true;
}

/** The same one line for row attach: only a module whose analysis found one, itself or in a component it renders, names the module. */
function rowBehaviorsLoader(
	runtimeDemandMap: unknown,
	rendersRowBehaviors: boolean | undefined,
	behaviorCallbacks: boolean | undefined,
): string | null {
	if (rendersRowBehaviors !== true && !(runtimeDemandMap as { readonly rowBehaviors?: true } | undefined)?.rowBehaviors)
		return null;
	return behaviorCallbacks
		? "globalThis.__marklessRowBehaviors = () => import('@markless/web/fns/row-behavior-callbacks');"
		: "globalThis.__marklessRowBehaviors ??= () => import('@markless/web/fns/row-behaviors');";
}

/**
 * True when the compiler folded the mint into a keyed-repeat record - which it
 * does exactly for a record carrying `rowTemplate` or `emptyArm`, the two fields
 * that make a repeat able to build nodes.
 */
function demandsRowMint(runtimeDemandMap: unknown): boolean {
	const records = (
		runtimeDemandMap as {
			readonly payloadRecords?: ReadonlyArray<{
				readonly kind?: string;
				readonly runtimeModuleIds?: ReadonlyArray<string>;
			}>;
		}
	)?.payloadRecords;
	return (
		Array.isArray(records) &&
		records.some(
			(record) =>
				record.kind === 'keyed-repeat' &&
				record.runtimeModuleIds?.includes(ROW_MINT_RUNTIME_MODULE_ID) === true,
		)
	);
}

/**
 * The component-rooted mint, which also needs this page's render-data surface.
 *
 * It answers the SAME global as the template mint, whose builders it re-exports:
 * the repeat runtime carries no second loader, so a page with no component row
 * ships not one byte of this path. Nothing page-specific is written here - every
 * page emits this same line - because one document can hold several modules that
 * install a mint, and the one that builds every kind of row must keep the global
 * whichever is evaluated last. The surface travels on the runtime input instead
 * and arrives as the loader's first argument.
 */
function emitRowComponentMintLoaderInstall(input: {
	readonly runtimeDemandMap?: unknown;
	readonly linkedRowArms?: boolean;
	readonly linkedRowHands?: boolean;
}): string {
	const install = emitEveryRowMintLoaderInstall(input);
	return input.linkedRowHands || (input.runtimeDemandMap as { readonly rowHands?: true } | undefined)?.rowHands
		? `${install}\n${ROW_HANDED_MINT_INSTALL}`
		: install;
}

// Around the page's mint, and like the row-arm install it stays when a page swapped in later installs its own.
const ROW_HANDED_MINT_INSTALL = [
	'((mint) => mint.hands || ((hands) => Object.defineProperty(globalThis, "__marklessRowMint", { configurable: true, get: () => hands, set() {} }))(Object.assign(',
	"\t(...input) => Promise.all([mint(...input), import('@markless/web/fns/row-handed-mint')]).then(([rows, handed]) => handed.marklessRowHandedMint(rows, ...input)),",
	'\t{ components: true, hands: true },',
	')))(globalThis.__marklessRowMint);',
].join('\n');

function emitEveryRowMintLoaderInstall(input: { readonly runtimeDemandMap?: unknown; readonly linkedRowArms?: boolean }): string {
	// This mint builds every row the others do, so the install of a page swapped in later leaves it in place.
	if (
		input.linkedRowArms ||
		demandsKeyedRepeatModule(input.runtimeDemandMap, ROW_ARM_MINT_RUNTIME_MODULE_ID)
	)
		return [
			'((mint) => Object.defineProperty(globalThis, "__marklessRowMint", { configurable: true, get: () => mint, set() {} }))(Object.assign(',
			"\t(...input) => import('@markless/web/fns/row-arm-mint').then((mint) => mint.marklessRowArmMint(...input)),",
			'\t{ components: true },',
			'));',
		].join('\n');
	return [
		'globalThis.__marklessRowMint = Object.assign(',
		"\t(...input) => import('@markless/web/fns/row-component-mint').then((mint) => mint.marklessRowComponentMint(...input)),",
		'\t{ components: true },',
		');',
	].join('\n');
}

// Fail closed: without a canonical render-data module there is no surface to
// render a row against, so naming the bridge would only fetch a dead chunk.
function componentRowLoader(input: {
	readonly renderDataId?: string;
	readonly runtimeDemandMap?: unknown;
	readonly linkedRowSlotReaders?: boolean;
	readonly linkedRowComponents?: boolean;
	readonly linkedRowTemplates?: boolean;
	readonly linkedNestedRepeats?: boolean;
	readonly linkedNestedPartRows?: boolean;
	readonly linkedRowArms?: boolean;
	readonly linkedRowHands?: boolean;
	readonly linkedNestedRowCollections?: boolean;
	readonly linkedRowBranches?: boolean;
	readonly linkedRowTextRuns?: boolean;
	readonly linkedTextBesideRows?: boolean;
	readonly linkedEmptyArmSlots?: boolean;
}): string | undefined {
	if (!input.renderDataId) return undefined;
	// A child module's install runs only if that module is ever evaluated, which resume never needs.
	if (
		input.linkedRowComponents ||
		demandsKeyedRepeatModule(input.runtimeDemandMap, ROW_COMPONENT_MINT_RUNTIME_MODULE_ID)
	)
		return emitRowComponentMintLoaderInstall(input);
	return input.linkedRowSlotReaders ||
		demandsKeyedRepeatModule(input.runtimeDemandMap, ROW_SLOT_MINT_RUNTIME_MODULE_ID)
		? emitRowSlotMintLoaderInstall()
		: undefined;
}

// The parts the repeat runtime spreads over the mint it loads: a row's own @if, its text beside other nodes, and an @empty arm's live values, each only where a page has one.
// Registered by name, not claimed with one shared loader, so a page the router swaps in adds its parts to those an earlier page installed.
function rowBranchesLoader(
	runtimeDemandMap: unknown,
	linked = false,
	linkedEmptyArms = false,
	moments = demandsUpdateMoments(runtimeDemandMap),
	linkedTextRuns = false,
	linkedTextBesideRows = false,
): string | null {
	const lines = [
		linked || demandsKeyedRepeatModule(runtimeDemandMap, ROW_BRANCH_MINT_RUNTIME_MODULE_ID)
			? "(globalThis.__marklessRowParts ??= {}).branches ??= () => import('@markless/web/fns/row-branch-mint').then((branches) => branches.marklessRowBranches());"
			: null,
		linkedTextRuns || demandsKeyedRepeatModule(runtimeDemandMap, ROW_TEXT_RUNS_RUNTIME_MODULE_ID)
			? "(globalThis.__marklessRowParts ??= {}).textRuns ??= () => import('@markless/web/fns/row-text-runs').then((runs) => runs.marklessRowTextRuns());"
			: null,
		linkedEmptyArms || demandsKeyedRepeatModule(runtimeDemandMap, EMPTY_ARM_SLOTS_RUNTIME_MODULE_ID)
			? "(globalThis.__marklessRowParts ??= {}).emptyArms ??= () => import('@markless/web/fns/empty-arm-slots').then((arms) => arms.marklessEmptyArmSlots());"
			: null,
		linkedTextBesideRows || demandsKeyedRepeatModule(runtimeDemandMap, TEXT_BESIDE_ROWS_RUNTIME_MODULE_ID)
			? "(globalThis.__marklessRowParts ??= {}).textBeside ??= () => import('@markless/web/fns/text-beside-rows').then((text) => text.marklessTextBesideRows());"
			: null,
		// Rows with an onBeforeRemove handler: dropping a row hands it to that handler.
		moments
			? "(globalThis.__marklessRowParts ??= {}).exits ??= () => import('@markless/web/fns/update-moments-exit').then((exits) => exits.marklessExitPart());"
			: null,
	].filter((line): line is string => line !== null);
	return lines.length > 0 ? lines.join('\n') : null;
}

// Whichever mint this page's repeats demand, for client output that has no resume module.
function clientRowMintLoader(input: {
	readonly renderDataId?: string;
	readonly runtimeDemandMap?: unknown;
	readonly linkedRowSlotReaders?: boolean;
	readonly linkedRowComponents?: boolean;
	readonly linkedRowTemplates?: boolean;
	readonly linkedNestedRepeats?: boolean;
	readonly linkedNestedPartRows?: boolean;
	readonly linkedRowArms?: boolean;
	readonly linkedRowHands?: boolean;
	readonly linkedNestedRowCollections?: boolean;
	readonly linkedRowBranches?: boolean;
	readonly linkedRowTextRuns?: boolean;
	readonly linkedTextBesideRows?: boolean;
	readonly linkedEmptyArmSlots?: boolean;
	readonly rendersBehaviors?: boolean;
	readonly rendersRowBehaviors?: boolean;
	readonly behaviorCallbacks?: boolean;
	readonly blockCancels?: ReadonlyArray<string>;
}): string | null {
	const mint = demandsRowComponentMint(input.runtimeDemandMap)
		? emitRowComponentMintLoaderInstall(input)
		: (componentRowLoader(input) ??
			(input.linkedRowTemplates || demandsRowMint(input.runtimeDemandMap)
				? emitRowMintLoaderInstall()
				: null));
	// Nested repeats and row branches wire through the same client module, for the same reason.
	const lines = [
		mint,
		nestedRepeatsLoader(
			input.runtimeDemandMap,
			input.linkedNestedRepeats,
			input.linkedNestedRowCollections,
			input.linkedNestedPartRows,
		),
		rowBranchesLoader(input.runtimeDemandMap, input.linkedRowBranches, input.linkedEmptyArmSlots, undefined, input.linkedRowTextRuns, input.linkedTextBesideRows),
		rowBehaviorsLoader(input.runtimeDemandMap, input.rendersRowBehaviors, input.behaviorCallbacks),
		behaviorsLoader(input.runtimeDemandMap, input.rendersBehaviors, input.behaviorCallbacks),
		lateCancelInstall(input.blockCancels),
	].filter((line): line is string => line !== null);
	return lines.length > 0 ? lines.join('\n') : null;
}

// Assigned over a plain mint, which cannot read a row's expressions, but never over the component mint, which can.
function emitRowSlotMintLoaderInstall(): string {
	return [
		'if (!globalThis.__marklessRowMint?.components) globalThis.__marklessRowMint = (...input) =>',
		"\timport('@markless/web/fns/row-slot-mint').then((mint) => mint.marklessRowSlotMint(...input));",
	].join('\n');
}

/**
 * True when the compiler folded the component mint into a keyed-repeat record -
 * which it does exactly for a record carrying `rowComponent`.
 */
function demandsRowComponentMint(runtimeDemandMap: unknown): boolean {
	return demandsKeyedRepeatModule(runtimeDemandMap, ROW_COMPONENT_MINT_RUNTIME_MODULE_ID);
}

function demandsKeyedRepeatModule(runtimeDemandMap: unknown, moduleId: string): boolean {
	const records = (
		runtimeDemandMap as {
			readonly payloadRecords?: ReadonlyArray<{
				readonly kind?: string;
				readonly runtimeModuleIds?: ReadonlyArray<string>;
			}>;
		}
	)?.payloadRecords;
	return (
		Array.isArray(records) &&
		records.some(
			(record) =>
				record.kind === 'keyed-repeat' &&
				record.runtimeModuleIds?.includes(moduleId) === true,
		)
	);
}

const ROW_MINT_RUNTIME_MODULE_ID = 'web/fns/row-mint';
const NESTED_REPEATS_RUNTIME_MODULE_ID = 'web/fns/nested-repeats';
const NESTED_PART_ROWS_RUNTIME_MODULE_ID = 'web/fns/nested-part-rows';
const NESTED_ROW_COLLECTION_RUNTIME_MODULE_ID = 'web/fns/nested-row-collection';
const UPDATE_MOMENTS_RUNTIME_MODULE_ID = 'web/fns/update-moments';
const ROW_COMPONENT_MINT_RUNTIME_MODULE_ID = 'web/fns/row-component-mint';
const ROW_SLOT_MINT_RUNTIME_MODULE_ID = 'web/fns/row-slot-mint';
const ROW_ARM_MINT_RUNTIME_MODULE_ID = 'web/fns/row-arm-mint';
const ROW_BRANCH_MINT_RUNTIME_MODULE_ID = 'web/fns/row-branch-mint';
const ROW_TEXT_RUNS_RUNTIME_MODULE_ID = 'web/fns/row-text-runs';
const EMPTY_ARM_SLOTS_RUNTIME_MODULE_ID = 'web/fns/empty-arm-slots';
const TEXT_BESIDE_ROWS_RUNTIME_MODULE_ID = 'web/fns/text-beside-rows';

/** True when a handler of this module itself is an update moment. */
function demandsUpdateMoments(runtimeDemandMap: unknown): boolean {
	const symbols = (
		runtimeDemandMap as {
			readonly symbols?: ReadonlyArray<{ readonly runtimeModuleIds?: ReadonlyArray<string> }>;
		}
	)?.symbols;
	return (
		Array.isArray(symbols) &&
		symbols.some((symbol) => symbol.runtimeModuleIds?.includes(UPDATE_MOMENTS_RUNTIME_MODULE_ID))
	);
}

/** The line a page with update moments or onBeforeRemove handlers runs right after it resumes, before the event that woke it is dispatched. */
function updateMomentsInstall(indent: string, loadSymbol: string): string {
	return `${indent}(await import('@markless/web/fns/update-moments')).installUpdateMoments({ graph: resumed.graph, root: handoff.root, loadSymbol: ${loadSymbol}, runtime: resumed.runtime, view: resumed.decoded?.view ?? resumed.view });`;
}

/** True when the compiler recorded an `overlay` mark for this module. */
export function demandsOverlay(runtimeDemandMap: unknown): boolean {
	const records = (
		runtimeDemandMap as {
			readonly payloadRecords?: ReadonlyArray<{ readonly kind?: string }>;
		}
	)?.payloadRecords;
	return Array.isArray(records) && records.some((record) => record.kind === 'overlay');
}

/** On a resume module whose pages refer to compiled records: writes a page's payload scripts out in full. */
export const FILL_COMPILED_RECORDS_EXPORT = 'marklessFillRecords';

export const emitResumeModule = (input: Parameters<typeof resumeModule>[0]): string => resumeModule(input).source;

/** The resume module's source, and whether it loads the render data the served page was made from. */
export function resumeModule(input: {
	readonly payloadId: string;
	readonly resolverId: string;
	readonly payloadState?: unknown;
	readonly asyncPlanes?: AsyncPlanesDemand;
	/** The page's records can hold a shared() definition (the analyzer's `holdsShared`). */
	readonly holdsShared?: boolean;
	readonly payloadView?: unknown;
	readonly runtimeDemandMap?: unknown;
	// Scalar plans of a module compiled for the conservative demand class, for payload-document containers.
	readonly servedScalarPlans?: unknown;
	readonly needsFullResume?: boolean;
	/** The page follows a navigation that changes only its query in place (the analyzer's `pageQueryInPlace`). */
	readonly followsPageUrl?: boolean;
	readonly hasIdleEvents?: boolean;
	/** This module or a component it renders handles a field's edits (the analyzer's `editRecords`). */
	readonly handlesEdits?: boolean;
	/** This module or a component it renders carries an `overlay` mark (the analyzer's `overlayRecords`). */
	readonly rendersOverlay?: boolean;
	/** This module or a component it renders has an `attach` or `onVisible` (the analyzer's `behaviorRecords`). */
	readonly rendersBehaviors?: boolean;
	readonly rendersRowBehaviors?: boolean;
	readonly behaviorCallbacks?: boolean;
	/** This module or a component it renders has update moments (the analyzer's `updateMoments`). */
	readonly updateMoments?: boolean;
	/** The events cancelled from inside a block of this module or a component it renders (the analyzer's `blockCancels`). */
	readonly blockCancels?: ReadonlyArray<string>;
	readonly symbols: ReadonlyArray<SourceSymbolRow>;
	readonly symbolRoutes: ReadonlyArray<SourceLazySymbolRoute>;
	readonly ownerFilePathSymbols?: ReadonlyArray<string>;
	readonly closurePlanRoutes?: ReadonlyArray<SourceLazySymbolRoute>;
	readonly executionLog?: MarklessExecutionLogMode;
	readonly hasBoundSymbols?: boolean;
	// Boundary-sized bound-symbol facts for the narrow settle path. Data only:
	// nothing in this module reads them, so a page that never fills an arm pays
	// their document bytes and no execution.
	readonly boundSymbolDescriptors?: BoundSymbolDescriptorMap;
	readonly prerenderDataId?: string;
	// Re-exports the render data for `import()`: one module imported both ways would not split.
	readonly lazyRenderDataId?: string;
	// The same for the served render data, which a page resumed from its served records loads instead.
	readonly servedRenderDataId?: string;
	/** The compiled records a page moved to in place names, where this module can fill them in. */
	readonly compiledRecordsId?: string;
	// The page's canonical render-data module, for the component-row mint alone.
	// `prerenderDataId` is gated on prerendered records, so a plain resumed page
	// has none - and a component row still has to reach the surface.
	readonly renderDataId?: string;
	readonly linkedRowSlotReaders?: boolean;
	readonly linkedRowComponents?: boolean;
	readonly linkedRowTemplates?: boolean;
	readonly linkedNestedRepeats?: boolean;
	readonly linkedNestedPartRows?: boolean;
	readonly linkedRowArms?: boolean;
	readonly linkedRowHands?: boolean;
	readonly linkedNestedRowCollections?: boolean;
	readonly linkedRowBranches?: boolean;
	readonly linkedRowTextRuns?: boolean;
	readonly linkedTextBesideRows?: boolean;
	readonly linkedEmptyArmSlots?: boolean;
	// The page's component tree derives from an element() roster, possibly through a child module whose computeds this payload never holds.
	readonly rosterDerivation?: boolean;
	// A component this module renders, here or in a module it imports, resolves a shared() instance outliving the page.
	readonly hasLiveSharedState?: boolean;
	// The page's tree reaches a storage() cell, possibly in a child module whose cells this payload never holds.
	readonly storageCells?: boolean;
	readonly installResumeSummary?: boolean;
	/** This module or a component it renders has a `@pending` a served page can stream (the analyzer's `pendingArms`). */
	readonly streamsArms?: boolean;
	/** This module places a component that has an @if, @switch or @try (the analyzer's `placedBlocks`). */
	readonly placedBlocks?: boolean;
	// The wake variant serves pages whose container carries no payload
	// scripts; lean routes read the payload document and must never emit.
	readonly recordsOnly?: boolean;
	readonly prerenderTriggerGroups?: ReadonlyArray<{
		readonly id: string;
		readonly hostNodeId: string;
		readonly eventName: string;
		readonly hostIndex: number;
		readonly hostTagName: string;
		readonly branchStartIndex?: number;
		readonly branchEndIndex?: number;
		readonly hostPath?: ReadonlyArray<number>;
		readonly moduleId: string;
	}>;
}): { readonly source: string; readonly loadsServedRenderData: boolean } {
	const routeSymbols = input.symbolRoutes.length > 0;
	const resumeSymbolLoader = routeSymbols ? 'marklessSsrLoadSymbolRoute' : 'loadSymbol';
	// Served-only plans answer only where the container serves its view, so they never reach the static dispatcher.
	const servedPlansOnly =
		leanResumeMode(input.runtimeDemandMap) === 'none' &&
		leanResumeMode(input.servedScalarPlans) !== 'none';
	const scalarSpecializations = scalarDispatcherSpecializations(
		servedPlansOnly ? { ...input, runtimeDemandMap: input.servedScalarPlans } : input,
	);
	const stagedPrerender = (input.prerenderTriggerGroups?.length ?? 0) > 0;
	const loadsRowRenderData = componentRowLoader(input) !== undefined;
	// Every resume module owns dispatch through the same queue. Staged modules
	// may replace the active handler, while ordinary modules remain the fallback
	// authority for interactions outside the staged closure. The queue is not a
	// streaming concern: a plain page's keydown, input, and keyup handlers each
	// run as their own async task, so without it two fast keystrokes interleave
	// and a deleted character is written back into a live value binding.
	const resumeContainerEvent = emitQueuedResumeContainerEvent(
		emitResumeContainerEvent(
			resumeSymbolLoader,
			input.needsFullResume ?? false,
			input.storageCells !== true &&
				(input.payloadState as { readonly version?: unknown } | undefined)?.version ===
					ASYNC_PROTOCOL_VERSION,
			servedPlansOnly
				? 'scalar'
				: composedLeanMode(
						input.symbolRoutes.length > 0,
						leanResumeMode(input.runtimeDemandMap),
					),
			scalarSpecializations,
			input.runtimeDemandMap,
			input.executionLog !== 'never',
			input.prerenderDataId,
			stagedPrerender,
			loadsRowRenderData
				? (input.servedRenderDataId ?? input.lazyRenderDataId ?? input.renderDataId)
				: undefined,
			input.symbolRoutes.length > 0 || servedPlansOnly,
			// A composed child's own closure plan is asked for only where this page already dispatches lean.
			(input.closurePlanRoutes ?? []).some((route) => 'importSource' in route) &&
				scalarSpecializations.length > 0 &&
				!input.prerenderDataId,
			input.streamsArms === true,
			input.updateMoments === true,
			!!input.compiledRecordsId,
		),
		{
			holdsEdits: input.handlesEdits,
			logsStreamedArms: input.streamsArms === true && input.executionLog !== 'never',
		},
	);
	const fillsRecords = resumeContainerEvent.includes(`${FILL_COMPILED_RECORDS_EXPORT}(`);
	const closureImports = [
		'marklessClosureRouted',
		'marklessPrimeClosure',
		'marklessPrimeRoutedClosure',
		'marklessRunClosureAction',
		'marklessRunRoutedClosure',
	].filter((name) => resumeContainerEvent.includes(name));
	const source = [
		input.boundSymbolDescriptors
			? `export const ${MARKLESS_BOUND_SYMBOLS_EXPORT} = ${emitBoundSymbolDescriptors(input.boundSymbolDescriptors)};`
			: null,
		input.prerenderDataId &&
		!stagedPrerender &&
		resumeContainerEvent.includes('marklessPrerenderData')
			? `import { marklessPrerenderData } from ${singleQuoted(input.prerenderDataId)};`
			: null,
		stagedPrerender && input.prerenderDataId
			? `async function marklessLoadPrerenderData() { const module = await import(${singleQuoted(input.lazyRenderDataId ?? input.prerenderDataId)}); return module.marklessPrerenderData; }`
			: null,
		`import { runtimeDemandMap as payloadRuntimeDemandMap } from ${singleQuoted(input.payloadId)};`,
		// Derived reconciliation is pay-per-use. Only a payload that carries
		// computed nodes emits the plane module, and it installs at module
		// evaluation so the plane is in place before any resume entry builds the
		// graph. The call is explicit because `@markless/web` declares
		// `sideEffects: false`, which would drop a bare side-effect import.
		emitAsyncPlanesInstall(input.asyncPlanes ?? payloadAsyncPlanes(input.payloadState, undefined, input.payloadView)),
		input.holdsShared === true ? emitSharedPlaneInstall() : null,
		payloadHasComputed(input.payloadState)
			? [
					"import { installMarklessDerivedReconcile } from '@markless/web/fns/reconcile-plane';",
					'installMarklessDerivedReconcile();',
				].join('\n')
			: null,
		input.rosterDerivation === true ? emitRosterResumeLoaderInstall() : null,
		// Elevation is pay-per-use the same way, but one step further: this module
		// is the ONLY place the overlay behaviour's specifier is written, so an app
		// the compiler recorded no `overlay` demand for never emits its chunk at
		// all. The loader stays unresolved until a resumed root turns out to carry
		// a marked element, so having the mark somewhere is still not fetching it.
		// A page whose overlay lives in a child component loads that child's module only on interaction, after the runtime
		// read the installer at its start, so the page's own resume module names it.
		demandsOverlay(input.runtimeDemandMap) || input.rendersOverlay === true ? emitOverlayLoaderInstall() : null,
		lateCancelInstall(input.blockCancels),
		input.hasLiveSharedState === true ||
		hasLiveSharedDefinitions(input.payloadState as Parameters<typeof hasLiveSharedDefinitions>[0])
			? emitSharedInstancesLoaderInstall()
			: null,
		input.storageCells === true ||
		((input.payloadState as { readonly storage?: ReadonlyArray<unknown> } | undefined)?.storage?.length ?? 0) > 0
			? emitStoragePlaneLoaderInstall()
			: null,
		input.hasIdleEvents ? emitIdleTriggerInstall() : null,
		input.handlesEdits
			? [
					"import { installMarklessQueuedEdits, marklessNoteQueuedEdit } from '@markless/web/fns/queued-edits';",
					'installMarklessQueuedEdits();',
				].join('\n')
			: null,
		input.followsPageUrl
			? [
					"import { marklessFollowPageUrl as marklessWritePageUrl } from '@markless/web/fns/page-url';",
					`export function ${PAGE_URL_FOLLOW_EXPORT}(root, href) {`,
					'\treturn marklessWritePageUrl(root, href, resumeContainerEvent);',
					'}',
				].join('\n')
			: null,
		// Row building is pay-per-use the same way: this module is the ONLY place
		// the mint's specifier is written, so an app whose repeats carry neither
		// `rowTemplate` nor `emptyArm` never emits its chunk. The loader stays
		// unresolved until a repeat that can build actually wires, so having a
		// mintable repeat somewhere is still not fetching it.
		// One global, so a page whose rows are components installs the bridge that
		// re-exports the template mint instead of a second loader beside it.
		componentRowLoader(input) ??
			(input.linkedRowTemplates || demandsRowMint(input.runtimeDemandMap)
				? emitRowMintLoaderInstall()
				: null),
		nestedRepeatsLoader(
			input.runtimeDemandMap,
			input.linkedNestedRepeats,
			input.linkedNestedRowCollections,
			input.linkedNestedPartRows,
		),
		rowBranchesLoader(input.runtimeDemandMap, input.linkedRowBranches, input.linkedEmptyArmSlots, input.updateMoments === true, input.linkedRowTextRuns, input.linkedTextBesideRows),
		rowBehaviorsLoader(input.runtimeDemandMap, input.rendersRowBehaviors, input.behaviorCallbacks),
		behaviorsLoader(input.runtimeDemandMap, input.rendersBehaviors, input.behaviorCallbacks),
		scalarSpecializations.length > 0
			? [
					"import { marklessDecodeScalarCell, marklessReadScalarCell, marklessScalarSpecializedError } from '@markless/web/fns/scalar-specialized';",
					resumeContainerEvent.includes('marklessScalarServedOwner')
						? `import { marklessScalarLocate, marklessScalarServedOwner, marklessScalarServedPrime${resumeContainerEvent.includes('marklessScalarServedRecord') ? ', marklessScalarServedRecord' : ''} } from '@markless/web/fns/scalar-served';`
						: '',
					...(closureImports.length > 0
						? [
								`import { ${closureImports.join(', ')} } from '@markless/web/fns/closure-action';`,
							]
						: []),
					"import { marklessWriteScalar } from '@markless/web/fns/write-scalar';",
					"import { marklessUpdateText } from '@markless/web/fns/update-text';",
				].join('\n')
			: '',
		scalarSpecializations.length > 0 || stagedPrerender
			? "import { marklessFindElementAtDomOrderIndex } from '@markless/web/fns/dom-order';"
			: '',
		input.prerenderTriggerGroups?.some((group) => group.hostPath)
			? "import { marklessElementAt } from '@markless/web/fns/element-address';"
			: null,
		'',
		input.executionLog === 'never' ? '' : emitExecutionLogLoader(),
		input.installResumeSummary && input.executionLog !== 'never'
			? 'if (globalThis.__mxLog) globalThis.__mxLoadLog().then(log => log.installMarklessExecutionLog());'
			: null,
		'',
		emitLoadSymbol(input, stagedPrerender ? 'readMarklessWakeSourceSymbol' : undefined),
		routeSymbols ? 'const marklessLoadLocalSymbol = loadSymbol;' : '',
		routeSymbols
			? emitLazySymbolRouteFunction(
					input.symbolRoutes,
					'marklessSsrLoadSymbolRoute',
					'marklessLoadLocalSymbol',
					false,
					input.ownerFilePathSymbols,
				)
			: '',
		routeSymbols ? 'export { marklessSsrLoadSymbolRoute as loadSymbol };' : '',
		routeSymbols && input.placedBlocks === true ? emitComposedArmRecordsInstall() : null,
		fillsRecords
			? `export const ${FILL_COMPILED_RECORDS_EXPORT} = async (root) => {
	if (!['state', 'view'].some((type) => root.querySelector(\`script[type="markless/\${type}"]\`)?.textContent.includes(${singleQuoted(COMPILED_RECORDS_MARK)}))) return;
	const life = root.__mL;
	const [{ marklessWriteRecords }, { marklessRecords }] = await Promise.all([import('@markless/web/fns/compiled-records'), import(${singleQuoted(input.compiledRecordsId!)})]);
	if (root.__mL === life) marklessWriteRecords(root, marklessRecords);
};`
			: null,
		stagedPrerender ? emitPrerenderTriggerGroupLoader(input.prerenderTriggerGroups ?? []) : '',
		resumeContainerEvent.includes('marklessClosurePlanRoute')
			? emitClosurePlanRoute(input.closurePlanRoutes ?? [], 'marklessClosurePlanRoute', [])
			: null,
		resumeContainerEvent,
		'',
	]
		.filter((line): line is string => line !== null)
		.join('\n');
	return { source, loadsServedRenderData: input.servedRenderDataId !== undefined && (loadsRowRenderData || fillsRecords) };
}

// Key order is the compiler's boundary order, not object-literal chance, so the
// emitted bytes are identical across builds of the same source.
function emitBoundSymbolDescriptors(descriptors: BoundSymbolDescriptorMap): string {
	return JSON.stringify(
		Object.fromEntries(
			Object.keys(descriptors)
				.sort()
				.map((boundaryId) => [boundaryId, descriptors[boundaryId]]),
		),
	);
}

// Exported for witness/unit tests that synthesize demand modules: their
// synthetic resume code must flow through the same queue wrapper the real
// emission produces, never a restated copy.
// `censusRepair: false` is for sources loaded where a bare import cannot resolve (data: URLs).
export function emitQueuedResumeContainerEvent(
	source: string,
	{
		censusRepair = true,
		holdsEdits = false,
		logsStreamedArms = false,
	}: { readonly censusRepair?: boolean; readonly holdsEdits?: boolean; readonly logsStreamedArms?: boolean } = {},
): string {
	const implementation = source.replace(
		'export async function resumeContainerEvent',
		'async function marklessResumeContainerEvent',
	);
	if (implementation === source) throw new Error('MARKLESS_RESUME_DISPATCH_EXPORT_MISSING');
	return [
		implementation,
		'export function resumeContainerEvent(input) {',
		'\tconst root = input.root;',
		// The boot names a host's record by its index in the served events; a templated list answers none, and dispatch matches the element.
		'\tif (input.eventIndex >= 0) input = { ...input, eventRecord: (root.__mE ||= JSON.parse(root.querySelector(\'script[type="markless/view"]\').textContent).events)[input.eventIndex] };',
		// Only a page a foreign script changed evaluates the repair; the packer keeps it beside this module.
		censusRepair
			? "\tif (root.__marklessShifted) return import('@markless/web/fns/served-census-repair').then((census) => (census.marklessRepairCensus(root), resumeContainerEvent(input)));"
			: '',
		'\tif (!root.__marklessDispatch) {',
		// A navigation that keeps the container in place starts a new page lifetime; what this queue still holds belongs to the page that left.
		'\t\tlet handler = marklessResumeContainerEvent, tail = Promise.resolve(), done = tail, lastEvent = null, lastEventTime = undefined, seen = new WeakMap(), life = root.__mL;',
		'\t\troot.__marklessRegisterDispatch = next => {',
		'\t\t\tconst fallback = handler;',
		'\t\t\thandler = input => next(input, fallback);',
		'\t\t};',
		// Events start in order, but a handler awaiting its own work does not hold the next one.
		'\t\troot.__marklessDispatch = next => {',
		'\t\t\tconst event = next.event, eventTime = event?.timeStamp;',
		// Kept for the log, it would make the press a streamed arm's own listener forwards after it look like a repeat.
		...(logsStreamedArms ? ['\t\t\tif (next.logOnly && !root.__asyncResumeRuntimeStarted) return done;'] : []),
		// The host the press-time walk matched; a script may take the target out before this dispatch runs.
		'\t\t\tif (event && next.eventRecord && next.element) event.__marklessPressPath ??= [next.element];',
		// One click reaches here once per container listener, and a wake dispatch can land between the copies.
		'\t\t\tif ((event === lastEvent && eventTime === lastEventTime) || (seen.has(event) && seen.get(event) === eventTime)) return done;',
		'\t\t\tif (Object(event) === event) seen.set(event, eventTime);',
		'\t\t\tlastEvent = event;',
		'\t\t\tlastEventTime = eventTime;',
		'\t\t\tlet release;',
		'\t\t\tconst started = new Promise(resolve => release = resolve);',
		'\t\t\tconst run = () => root.__mL === life ? (root.__marklessReleaseDispatch = release, handler(next)) : release();',
		'\t\t\tdone = tail.then(run, run);',
		'\t\t\tdone.then(release, release);',
		...(holdsEdits ? ['\t\t\tmarklessNoteQueuedEdit(event, done);'] : []),
		'\t\t\ttail = started;',
		'\t\t\treturn done;',
		'\t\t};',
		'\t}',
		'\treturn root.__marklessDispatch(input);',
		'}',
	].join('\n');
}

// A page placing a component with an @if, @switch or @try re-spells that component's arm records; explicit because `@markless/web` is `sideEffects: false`.
function emitComposedArmRecordsInstall(): string {
	return [
		"import { installMarklessComposedArmRecords } from '@markless/web/fns/instance-scope';",
		'installMarklessComposedArmRecords();',
	].join('\n');
}

function emitLazySymbolRouteFunction(
	routes: ReadonlyArray<SourceLazySymbolRoute>,
	functionName: string,
	fallbackName = 'loadSymbol',
	includeScalarActionPlans = false,
	ownerFilePathSymbols?: ReadonlyArray<string>,
): string {
	if (routes.length === 0) return '';
	// A projected child's path nests under the component it was projected into,
	// so the longer literal prefix must be tested first.
	const ordered = [...routes].sort((left, right) => right.prefix.length - left.prefix.length);
	return emitSymbolRouteTable({
		routes: ordered.map((route) =>
			'importSource' in route
				? {
						...route,
						importSource: symbolRouteImportSource(
							route.importSource,
							includeScalarActionPlans,
						),
					}
				: route,
		),
		functionName,
		fallbackName,
		reboundName: `${functionName}Rebound`,
		ownerFilePathSymbols,
	});
}

function emitsClosurePlanLoader(
	actions: RuntimeDemandMapArtifact['actions'],
	routes: ReadonlyArray<SourceLazySymbolRoute>,
): boolean {
	return (
		routes.some((route) => 'importSource' in route) ||
		actions.some((action) => action.plan?.kind === 'closure')
	);
}

// Closure plans answer from the module that compiled them, reached through the same routes as its symbols.
function emitClosurePlanRoute(
	routes: ReadonlyArray<SourceLazySymbolRoute>,
	functionName: string,
	actions: ReadonlyArray<unknown>,
): string {
	const shapes: string[] = [];
	const local = (actions as ReadonlyArray<{ readonly recordKind?: unknown; readonly plan?: any }>)
		.filter((action) => action.recordKind === 'event' && action.plan?.kind === 'closure')
		.map((action) => {
			const { symbolId, cells, computed, updates } = action.plan;
			const shape = JSON.stringify({ cells, computed, updates });
			if (!shapes.includes(shape)) shapes.push(shape);
			return `\t${JSON.stringify(symbolId)}: { symbolId: ${JSON.stringify(symbolId)}, ...marklessLocalClosureShapes[${shapes.indexOf(shape)}] },`;
		});
	const ordered = [...routes].sort((left, right) => right.prefix.length - left.prefix.length);
	const localLookup =
		local.length > 0
			? 'Object.hasOwn(marklessLocalClosurePlans, symbolId) ? marklessLocalClosurePlans[symbolId] : undefined'
			: 'undefined';
	return [
		local.length > 0
			? [
					`const marklessLocalClosureShapes = [${shapes.join(', ')}];`,
					'const marklessLocalClosurePlans = {',
					...local,
					'};',
				].join('\n')
			: '',
		`function ${functionName}(symbolId) {`,
		...ordered.flatMap((route) => [
			`	if (symbolId.startsWith(${JSON.stringify(route.prefix)})) {`,
			'importSource' in route
				? `		return import(${JSON.stringify(symbolRouteImportSource(route.importSource))}).then((mod) => mod.loadClosureActionPlan?.(symbolId.slice(${route.prefix.length})));`
				: route.prefix.length > 0
					? `		return ${functionName}(symbolId.slice(${route.prefix.length}));`
					: `		return ${localLookup};`,
			'	}',
		]),
		`	return ${localLookup};`,
		'}',
	]
		.filter(Boolean)
		.join('\n');
}

function symbolRouteImportSource(importSource: string, includeScalarActionPlans = false): string {
	if (includeScalarActionPlans) return scalarPlanSourceReference(importSource);
	return importSource.includes('?')
		? `${importSource}&markless-symbols`
		: `${importSource}?markless-symbols`;
}

function sharedInlineSources(input: {
	readonly environment: MarklessEnvironment;
	readonly clientOutput: MarklessClientOutput;
	readonly sharedInlineSourcesModuleId?: string;
	readonly inlineResumerSources?: InlineResumerSourceVariants;
	readonly prerenderBoot?: PrerenderBootArtifact;
}): boolean {
	return (
		input.environment === 'server' &&
		!!input.sharedInlineSourcesModuleId &&
		!!input.inlineResumerSources &&
		!!input.prerenderBoot
	);
}

// The page's own settle module and bounds stay here; the boot sources come from the shared module.
function sharedPrerenderBootSource(boot: PrerenderBootArtifact): string {
	if (!boot.settle) return 'marklessPrerenderBoot';
	const { boot: _boot, ...settle } = boot.settle;
	return `{ ...marklessPrerenderBoot, settle: { ...${JSON.stringify(settle)}, boot: marklessPrerenderBoot.prerenderSettle } }`;
}

function emitCompiledAppDefault(input: {
	readonly environment: MarklessEnvironment;
	readonly executionLog?: MarklessExecutionLogMode;
	readonly inlineResumerSources?: InlineResumerSourceVariants;
	readonly prerenderBoot?: PrerenderBootArtifact;
	readonly sharedInlineSources?: boolean;
	readonly headInjections?: ReadonlyArray<{
		readonly tag: string;
		readonly attributes?: Record<string, string>;
		readonly children?: string;
		readonly location: 'head' | 'body';
	}>;
	readonly storageSeeds?: ReadonlyArray<StorageSeedMetadata>;
	readonly storageSeedImports?: ReadonlyArray<string>;
	readonly serverOnlyPropReads?: ReadonlyArray<ServerOnlyPropReads>;
	readonly resumeModuleUrl?: string;
	readonly prerenderWakeModuleUrl?: string;
	readonly rootExportName: string | null;
	/** Module-local name of the direct-CSR root, when this variant carries it. */
	readonly csrRootName: string | null;
	readonly symbolLoaderName: string;
	readonly ssrExportName: string | null;
	readonly ssrComponents: ReadonlyArray<{
		readonly exportName: string;
		readonly ssrFunctionName: string;
		readonly asValue?: SsrComponentValue;
	}>;
	/** The module's own declarations are in this variant. */
	readonly servesModuleCode: boolean;
	readonly canonicalRenderData: boolean;
	readonly lazyFullRenderDataId?: string;
	readonly prerenderRecords?: boolean;
	readonly dev?: boolean;
	readonly wakesAtIdle: boolean;
}): string {
	const renderCsrEntry = input.csrRootName ? [`	renderCsr: ${input.csrRootName},`] : [];
	const symbolLoaderEntry =
		input.environment !== 'server' && input.rootExportName === null
			? [`\tloadSymbol: ${input.symbolLoaderName},`]
			: input.prerenderRecords === true
				? [`\tloadSymbol: ${input.symbolLoaderName},`]
				: [];
	const renderDataEntry = !input.canonicalRenderData
		? []
		: input.lazyFullRenderDataId
			? [
					`\trenderData: () => import(${singleQuoted(input.lazyFullRenderDataId)}).then((data) => data.marklessPrerenderData),`,
				]
			: ['\trenderData: marklessPrerenderData,'];
	// The optional render context is the per-request streaming channel (T107):
	// dropping it here would silently force every page back to blocking SSR.
	const servesSsr =
		!!input.ssrExportName &&
		(input.environment !== 'client' || input.prerenderRecords || input.dev);
	const renderSsrEntry = servesSsr
		? // The function itself: what a composing page asks about the component is written on it.
			[`	renderSsr: ${input.ssrExportName},`]
		: [];
	// A composing page names the component it imported, so a module serving more
	// than one publishes each entry under the name it exports it as.
	const renderSsrComponentsEntry =
		servesSsr && input.ssrComponents.length > 0
			? [
					`	renderSsrComponents: { ${input.ssrComponents
						.map(
							(component) =>
								`${JSON.stringify(component.exportName)}: { renderSsr: ${component.ssrFunctionName} }`,
						)
						.join(', ')} },`,
				]
			: [];
	const resumeModuleEntry =
		input.resumeModuleUrl && input.environment !== 'client'
			? [`	resumeModuleUrl: ${JSON.stringify(input.resumeModuleUrl)},`]
			: [];
	const prerenderWakeModuleEntry =
		input.prerenderWakeModuleUrl && input.environment !== 'client'
			? [`\tprerenderWakeModuleUrl: ${JSON.stringify(input.prerenderWakeModuleUrl)},`]
			: [];
	const inlineResumerEntry =
		input.inlineResumerSources && input.environment !== 'client'
			? [
					input.sharedInlineSources
						? '\tinlineResumerSources: marklessInlineResumerSources,'
						: `\tinlineResumerSources: ${JSON.stringify(input.inlineResumerSources)},`,
				]
			: [];
	const prerenderBootEntry =
		input.prerenderBoot && input.environment !== 'client'
			? [
					input.sharedInlineSources
						? `\tprerenderBoot: ${sharedPrerenderBootSource(input.prerenderBoot)},`
						: `\tprerenderBoot: ${JSON.stringify(input.prerenderBoot)},`,
				]
			: [];
	const headInjectionEntry =
		input.headInjections?.length && input.environment !== 'client'
			? [`	headInjections: ${JSON.stringify(input.headInjections)},`]
			: [];
	const storageSeedImports = input.storageSeedImports ?? [];
	const servesStorageSeeds =
		(!!input.storageSeeds?.length || storageSeedImports.length > 0) && input.environment !== 'client';
	const storageSeedImportLines = servesStorageSeeds
		? storageSeedImports.map(
				(source, index) => `import marklessStorageSeedChild${index} from ${JSON.stringify(source)};`,
			)
		: [];
	const storageSeedEntry = servesStorageSeeds
		? [`\tstorageSeeds: ${storageSeedsSource(input.storageSeeds ?? [], storageSeedImports.length)},`]
		: [];
	const modulePreloadEntry =
		input.resumeModuleUrl && input.environment === 'server'
			? [
					`	modulePreloads: [{ href: ${JSON.stringify(input.resumeModuleUrl)}, fetchPriority: "high" }],`,
				]
			: [];
	const metadataEntries =
		input.environment === 'client'
			? []
			: [
					...headInjectionEntry,
					...storageSeedEntry,
					...(input.serverOnlyPropReads?.length
						? [`\tserverOnlyPropReads: ${JSON.stringify(input.serverOnlyPropReads)},`]
						: []),
					...resumeModuleEntry,
					...prerenderWakeModuleEntry,
					...inlineResumerEntry,
					...prerenderBootEntry,
					...modulePreloadEntry,
					input.executionLog && input.executionLog !== 'never'
						? `	executionLog: ${JSON.stringify(input.executionLog)},`
						: '',
					'	payloadView,',
				];

	return [
		...storageSeedImportLines,
		'const marklessCompiledApp = {',
		...renderCsrEntry,
		...(input.wakesAtIdle ? ['	wakeAtIdle: startMarklessIdleWake,'] : []),
		...renderDataEntry,
		...symbolLoaderEntry,
		...renderSsrEntry,
		...renderSsrComponentsEntry,
		...metadataEntries,
		'};',
		'export default marklessCompiledApp;',
		...emitComponentExports({
			ssrComponents: input.ssrComponents,
			rootExportName: input.ssrComponents.find(
				(component) => component.ssrFunctionName === input.ssrExportName,
			)?.exportName,
			servesSsr: !!servesSsr,
			servesModuleCode: input.servesModuleCode,
		}),
	].join('\n');
}

// Names this emitted module already binds. A component exported under one of
// them would be a duplicate declaration, so it is a loud build error rather than
// a module that throws `SyntaxError` at load.
const RESERVED_MODULE_BINDINGS: ReadonlySet<string> = new Set([
	'loadBehaviorSymbol',
	'loadClosureActionPlan',
	'loadScalarActionPlan',
	'loadSymbol',
	'marklessCompiledApp',
	'marklessLoadLocalSymbol',
	'marklessLocalClosurePlans',
	'marklessLocalClosureShapes',
	'marklessPrerenderData',
	'marklessRenderData',
	'marklessRenderSsr',
	'marklessSsrLoadSymbolRoute',
	'payloadRuntimeDemandMap',
	'payloadState',
	'payloadView',
	'readMarklessBehaviorSourceSymbol',
	'resumeContainerEvent',
]);

// A composing page lists its children's seeds after its own, once per slot.
function storageSeedsSource(own: ReadonlyArray<StorageSeedMetadata>, childCount: number): string {
	if (childCount === 0) return JSON.stringify(own);
	const entries = [
		...own.map((seed) => JSON.stringify(seed)),
		...Array.from(
			{ length: childCount },
			(_, index) => `...(marklessStorageSeedChild${index}.storageSeeds ?? [])`,
		),
	];
	return `[...new Map([${entries.join(', ')}].map((seed) => [seed.slotKey, seed])).values()]`;
}

/**
 * One real ES named export per component the module serves, so plain ESM reaches
 * them: a `.ts` barrel writing `export { CheckboxRoot as root } from
 * './checkbox.tsui'`, and an app writing `import { Gallery } from
 * './Gallery.tsui'`, are both named reads the bundler resolves at LINK time.
 * Publishing components only on the default export's map answered neither
 * (MISSING_EXPORT at build, "does not provide an export named" in the browser).
 *
 * The root is published merged - the module surface plus its own part's
 * `renderSsr` - because both consumers reach it by that one name: `render(Gallery,
 * { target })` reads the surface (`renderCsr`/`renderData`/`loadSymbol`), while a
 * barrel re-export composed as a member tag reads the part. Every other component
 * is published as the part `marklessSsrComponentPart` hands a composed child,
 * carrying nothing of the module surface. A part rendered AS A PAGE would
 * therefore be served inert, so the export is branded and `renderSsrOutput`
 * refuses it; composition reads the unbranded map entry and is untouched.
 */
function emitComponentExports(input: {
	readonly ssrComponents: ReadonlyArray<{
		readonly exportName: string;
		readonly ssrFunctionName: string;
		readonly asValue?: SsrComponentValue;
	}>;
	readonly rootExportName: string | undefined;
	readonly servesSsr: boolean;
	readonly servesModuleCode: boolean;
}): ReadonlyArray<string> {
	return input.ssrComponents.flatMap((component) => {
		if (component.asValue === 'private' && !input.servesModuleCode) return [];
		if (RESERVED_MODULE_BINDINGS.has(component.exportName)) {
			throw new Error(`MARKLESS_COMPONENT_EXPORT_NAME_RESERVED: ${component.exportName}`);
		}
		const part = `marklessCompiledApp.renderSsrComponents[${JSON.stringify(component.exportName)}]`;
		const isRoot = component.exportName === input.rootExportName;
		const brand = `${MARKLESS_COMPONENT_PART_BRAND}: ${JSON.stringify(component.exportName)}`;
		const declared = (value: string) =>
			component.asValue && input.servesModuleCode
				? `Object.assign(${component.exportName}, ${value});`
				: `export const ${component.exportName} = ${value};`;
		if (input.servesSsr) {
			return declared(
				isRoot
					? `{ ...marklessCompiledApp, renderSsr: ${part}.renderSsr }`
					: `{ ...${part}, ${brand} }`,
			);
		}
		// SSR dropped (a client production CSR build): the surface carries the
		// root's client render path and nothing per-part. The root still answers
		// `render()`; a non-root name has to link, but binding it to the surface
		// would render the ROOT wherever a part was asked for. It is published
		// inert instead, so composing or rendering it fails loudly.
		return declared(
			isRoot
				? 'marklessCompiledApp'
				: `{ marklessCsrOnlyPart: ${JSON.stringify(component.exportName)}, ${brand} }`,
		);
	});
}

function emitResumeContainerEvent(
	loadSymbolName: string,
	needsFullResume: boolean,
	storageFreePayload: boolean,
	leanMode: LeanResumeMode,
	scalarSpecializations: ReadonlyArray<ScalarSpecialization>,
	runtimeDemandMap: unknown,
	executionLogEnabled: boolean,
	prerenderDataId?: string,
	stagedPrerender = false,
	componentRowRenderDataId?: string,
	servedOnly = false,
	routedClosures = false,
	streamsArms = false,
	moments = false,
	refersToRecords = false,
): string {
	// An in-place navigation that swapped the page while a wake awaited code gave the container a new lifetime: the wake stops before reading the next page's DOM.
	const lifeOpen = (indent: string) => `${indent}const marklessLife = handoff.root.__mL;`;
	const lifeCheck = (indent: string) =>
		`${indent}if (handoff.root.__mL !== marklessLife) return;`;
	// A runtime woken while a streamed @pending arm is still on its way adopts that arm.
	const armsOpen = (indent: string) =>
		streamsArms
			? [
					`${indent}const marklessArmsModule = await import('@markless/web/fns/streamed-arms');`,
					lifeCheck(indent),
					`${indent}const marklessArms = marklessArmsModule.marklessStreamedArms(handoff.root, ${loadSymbolName});`,
				]
			: [];
	const armsStarted = (indent: string) =>
		streamsArms ? [`${indent}marklessArms.started();`] : [];
	const wakeLoadSymbol = streamsArms ? 'marklessArms.loadSymbol' : loadSymbolName;
	const resumeEntry = storageFreePayload
		? STORAGE_FREE_RESUME_ENTRY_SPECIFIER
		: RESUME_ENTRY_SPECIFIER;
	// The page a component row is rendered against, handed to the resume runtime
	// so the mint reads it off this container instead of off a shared global.
	// Lazy: a page that never mints never fetches the render-data chunk.
	const renderDataEntry = (indent: string, expression: string): ReadonlyArray<string> =>
		componentRowRenderDataId ? [`${indent}renderData: () => ${expression},`] : [];
	// Lean dispatch reads the served scripts itself, so only a page the full runtime always starts for has records to fill in.
	const actionScopedLean =
		leanMode === 'scalar' && scalarSpecializations.length > 0 && !prerenderDataId;
	const fillsRecords =
		refersToRecords &&
		!!componentRowRenderDataId &&
		!prerenderDataId &&
		(needsFullResume ? !actionScopedLean : leanMode === 'none');
	const fullResumeHandoff =
		stagedPrerender && prerenderDataId
			? [
					'async function marklessFullResumeHandoff(handoff) {',
					lifeOpen('\t'),
					'\thandoff.root.__asyncResumeRuntimeStarted = true;',
					'\tconst group = await marklessLoadPrerenderTriggerGroup(handoff);',
					"\tconst { mergePrerenderPayloadRecords, resumePrerenderTriggerGroup } = await import('@markless/web/fns/prerender-trigger-resume');",
					lifeCheck('\t'),
					// Staging is an optimization, never a correctness gate: interactions
					// no group covers (branch-arm events today, future record kinds
					// tomorrow) fall back to the full prerender resume.
					'\tif (!group) {',
					"\t\tconst { derivePrerenderResumeRecords, renderPrerenderBoundary, resumeFromPrerenderRecords } = await import('@markless/web/fns/prerender-resume');",
					// Cached per root, never registered on the dispatch chain: a registered
					// handler sits outermost and would starve the group loader above.
					lifeCheck('\t\t'),
					'\t\thandoff.root.__marklessFullResumeRuntime ??= (async () => {',
					'\t\t\tconst marklessPrerenderData = await marklessLoadPrerenderData();',
					`\t\t\tconst derivedRecords = await derivePrerenderResumeRecords(marklessPrerenderData, ${loadSymbolName});`,
					lifeCheck('\t\t\t'),
					'\t\t\tconst fallbackRecords = mergePrerenderPayloadRecords(derivedRecords, handoff.root);',
					'\t\t\treturn (await resumeFromPrerenderRecords({',
					'\t\t\t\t...fallbackRecords,',
					'\t\t\t\troot: handoff.root,',
					`\t\t\t\tloadSymbol: ${loadSymbolName},`,
					`\t\t\t\trenderAsyncBoundary: (boundaryId, status, graph) => renderPrerenderBoundary(marklessPrerenderData, boundaryId, status, graph, ${loadSymbolName}),`,
					...renderDataEntry('\t\t\t\t', 'marklessPrerenderData'),
					'\t\t\t})).runtime;',
					'\t\t})();',
					'\t\tconst marklessFullRuntime = await handoff.root.__marklessFullResumeRuntime;',
					'\t\tif (!marklessFullRuntime) return;',
					'\t\tawait marklessFullRuntime.dispatch(handoff.event, { syncPolicyAlreadyApplied: handoff.syncPolicyAlreadyApplied === true, propagationStopped: handoff.propagationStopped === true, ignoreUnmatched: true });',
					'\t\treturn;',
					'\t}',
					'\tconst records = mergePrerenderPayloadRecords({ state: group.state, view: group.view }, handoff.root);',
					'\tconst { runtime } = await resumePrerenderTriggerGroup({',
					'\t\t...records, groupId: group.groupId, graphNodeIds: group.graphNodeIds,',
					'\t\troot: handoff.root, loadSymbol: group.loadSymbol, prepareBoundaryArm: group.prepareBoundaryArm, renderBoundaryArm: group.renderBoundaryArm,',
					...renderDataEntry('\t\t', 'marklessLoadPrerenderData()'),
					'\t});',
					'\tawait runtime.dispatch(handoff.event, { syncPolicyAlreadyApplied: handoff.syncPolicyAlreadyApplied === true, propagationStopped: handoff.propagationStopped === true, ignoreUnmatched: true });',
					'}',
				].join('\n')
			: prerenderDataId
				? [
						'async function marklessFullResumeHandoff(handoff) {',
						lifeOpen('\t'),
						'\thandoff.root.__marklessLinkedRenderDataBoot = true;',
						'\thandoff.root.__asyncResumeRuntimeStarted = true;',
						// One runtime per container: this runs on EVERY event, so an
						// uncached body re-derives the whole render-data surface each time.
						'\tconst runtime = await (handoff.root.__marklessFullResumeRuntime ??= (async () => {',
						"\t\tconst { derivePrerenderResumeRecords, mergePrerenderPayloadRecords, renderPrerenderBoundary, resumeFromPrerenderRecords } = await import('@markless/web/fns/prerender-resume');",
						`\t\tconst records = await derivePrerenderResumeRecords(marklessPrerenderData, ${loadSymbolName});`,
						lifeCheck('\t\t'),
						'\t\tconst mergedRecords = mergePrerenderPayloadRecords(records, handoff.root);',
						...armsOpen('\t\t'),
						streamsArms || moments
							? '\t\tconst resumed = await resumeFromPrerenderRecords({'
							: '\t\treturn (await resumeFromPrerenderRecords({',
						'\t\t\t...mergedRecords,',
						'\t\t\troot: handoff.root,',
						`\t\t\tloadSymbol: ${wakeLoadSymbol},`,
						`\t\t\trenderAsyncBoundary: (boundaryId, status, graph) => renderPrerenderBoundary(marklessPrerenderData, boundaryId, status, graph, ${loadSymbolName}),`,
						...renderDataEntry('\t\t\t', 'marklessPrerenderData'),
						...(streamsArms || moments
							? ['\t\t});', ...(streamsArms ? armsStarted('\t\t') : []), ...(moments ? [updateMomentsInstall('\t\t', wakeLoadSymbol)] : []), '\t\treturn resumed.runtime;']
							: ['\t\t})).runtime;']),
						'\t})());',
						'\tif (!runtime) return;',
						'\tawait runtime.dispatch(handoff.event, { syncPolicyAlreadyApplied: handoff.syncPolicyAlreadyApplied === true, propagationStopped: handoff.propagationStopped === true, ignoreUnmatched: true });',
						'}',
					].join('\n')
				: [
						'async function marklessFullResumeHandoff(handoff) {',
						lifeOpen('\t'),
						'	handoff.root.__asyncResumeRuntimeStarted = true;',
						...(fillsRecords ? [`\tawait ${FILL_COMPILED_RECORDS_EXPORT}(handoff.root);`, lifeCheck('\t')] : []),
						...armsOpen('\t'),
						`	const { resumeFromPayloadDocument } = await import(${singleQuoted(resumeEntry)});`,
						lifeCheck('\t'),
						moments ? '	const resumed = await resumeFromPayloadDocument({' : '	const { runtime } = await resumeFromPayloadDocument({',
						'		document: handoff.document,',
						'		root: handoff.root,',
						`		loadSymbol: ${wakeLoadSymbol},`,
						...renderDataEntry(
							'\t\t',
							`import(${singleQuoted(componentRowRenderDataId)}).then((data) => data.marklessPrerenderData)`,
						),
						'	});',
						...(moments ? [updateMomentsInstall('\t', wakeLoadSymbol), '	const { runtime } = resumed;'] : []),
						...armsStarted('\t'),
						'	await runtime.dispatch(handoff.event, { syncPolicyAlreadyApplied: handoff.syncPolicyAlreadyApplied === true, propagationStopped: handoff.propagationStopped === true, ignoreUnmatched: true });',
						'}',
					].join('\n');
	const scalarOnlySpecialized =
		leanMode === 'scalar' &&
		scalarSpecializations.length > 0 &&
		!needsFullResume &&
		!servedOnly &&
		allEventActionsHaveScalarPlan(runtimeDemandMap);
	const scalarDispatcher =
		scalarSpecializations.length > 0
			? emitSpecializedScalarDispatcher(
					scalarSpecializations,
					loadSymbolName,
					scalarOnlySpecialized ? 'fail' : 'full',
					scalarOnlySpecialized ? 'static' : servedOnly ? 'served-only' : 'served',
					!scalarOnlySpecialized && routedClosures,
				)
			: emitSpecializedScalarDispatcher([], loadSymbolName, 'full', 'static');

	// The execution log forwards an event no record names only to record it; it never starts the runtime.
	const logOnlyReturn = executionLogEnabled
		? ['\tif (input.logOnly && !input.root.__asyncResumeRuntimeStarted) return;']
		: [];
	if (needsFullResume && !actionScopedLean) {
		// Branch flips need graph subscriptions and range replacement: start the
		// full resume runtime once, mark the container so the inline resumer
		// steps aside, and dispatch the pending event through the runtime.
		return [
			fullResumeHandoff,
			'export async function resumeContainerEvent(input) {',
			...logOnlyReturn,
			'	await marklessFullResumeHandoff({ ...input, document: input.root });',
			'}',
		].join('\n');
	}
	if (leanMode !== 'none') {
		// recordsOnly containers carry no payload scripts; lean routes read the
		// module-imported payload through a synthetic document instead.
		const leanInput = [
			'		document: input.root,',
			'		root: input.root,',
			'		event: input.event,',
			'		element: input.element,',
			'		runtimeDemandMap: payloadRuntimeDemandMap,',
			'		syncPolicyAlreadyApplied: input.syncPolicyAlreadyApplied === true,',
			'		propagationStopped: input.propagationStopped === true,',
			`		loadSymbol: ${loadSymbolName},`,
			'	});',
		];
		const row = [
			'	const marklessLife = input.root.__mL;',
			"	const { resumeScalarRowEventFromPayloadDocument } = await import('@markless/web/event-only-lean/row');",
			'	if (input.root.__mL !== marklessLife) return;',
			'	await resumeScalarRowEventFromPayloadDocument({',
			...leanInput,
		];
		if (leanMode === 'scalar') {
			return [
				scalarOnlySpecialized ? '' : fullResumeHandoff,
				scalarDispatcher,
				'export async function resumeContainerEvent(input) {',
				executionLogEnabled
					? '	const marklessLogBefore = globalThis.__mxLog && new Set(globalThis.__mxLog);'
					: '',
				'	await marklessResumeSpecializedScalarEvent(input);',
				executionLogEnabled
					? '	if (marklessLogBefore) globalThis.__mxLoadLog().then(log => log.logMarklessSpecializedInteraction(input, marklessLogBefore));'
					: '',
				'}',
			].join('\n');
		}
		if (leanMode === 'row') {
			return ['export async function resumeContainerEvent(input) {', ...logOnlyReturn, ...row, '}'].join(
				'\n',
			);
		}
		return [
			fullResumeHandoff,
			scalarDispatcher,
			'export async function resumeContainerEvent(input) {',
			'	if (marklessScalarSpecializedAction(input)) {',
			'		await marklessResumeSpecializedScalarEvent(input);',
			'		return;',
			'	}',
			...logOnlyReturn,
			...row,
			'}',
		].join('\n');
	}
	if (prerenderDataId) {
		return 'export async function resumeContainerEvent(_input) {}';
	}
	return [
		fullResumeHandoff,
		'export async function resumeContainerEvent(input) {',
		...logOnlyReturn,
		'	await marklessFullResumeHandoff({ ...input, document: input.root });',
		'}',
	].join('\n');
}

function emitPrerenderTriggerGroupLoader(
	groups: ReadonlyArray<{
		readonly eventName: string;
		readonly hostIndex: number;
		readonly hostTagName: string;
		readonly branchStartIndex?: number;
		readonly branchEndIndex?: number;
		readonly hostPath?: ReadonlyArray<number>;
		readonly moduleId: string;
	}>,
): string {
	return [
		'function marklessPrerenderTriggerMatches(input, index, tagName, eventName) {',
		'\tif (input.event?.type !== eventName) return false;',
		'\tconst host = marklessFindElementAtDomOrderIndex(input.root, index);',
		'\tif (!host || (tagName !== "*" && host.tagName.toLowerCase() !== tagName)) return false;',
		'\tconst target = input.event?.target;',
		'\treturn host === target || (!!target?.nodeType && typeof host.contains === "function" && host.contains(target));',
		'}',
		'function marklessPrerenderBranchTriggerMatches(input, startIndex, endIndex, hostPath, eventName) {',
		'\tif (input.event?.type !== eventName) return false;',
		'\tconst comments = [];',
		'\tconst collect = node => { for (const child of node.childNodes ?? []) { if (child.nodeType === 8) comments.push(child); collect(child); } };',
		'\tcollect(input.root);',
		'\tconst start = comments[startIndex], end = comments[endIndex], armNodes = [];',
		'\tlet within = false, done = false;',
		'\tconst between = node => { for (const child of node.childNodes ?? []) { if (child === start) { within = true; continue; } if (child === end) { done = true; return; } if (within) armNodes.push(child); else between(child); if (done) return; } };',
		'\tbetween(input.root);',
		'\tconst host = marklessElementAt({ childNodes: armNodes }, hostPath);',
		'\tconst target = input.event?.target;',
		'\treturn !!host && (host === target || (!!target?.nodeType && typeof host.contains === "function" && host.contains(target)));',
		'}',
		'function marklessLoadPrerenderTriggerGroup(input) {',
		...groups.map((group) => {
			const matches =
				group.eventName === 'self-wake'
					? 'input.event === 0'
					: group.hostPath
						? `marklessPrerenderBranchTriggerMatches(input, ${group.branchStartIndex}, ${group.branchEndIndex}, ${JSON.stringify(group.hostPath)}, ${JSON.stringify(group.eventName)})`
						: `marklessPrerenderTriggerMatches(input, ${group.hostIndex}, ${JSON.stringify(group.hostTagName.toLowerCase())}, ${JSON.stringify(group.eventName)})`;
			return `\tif (${matches}) return import(${JSON.stringify(group.moduleId)});`;
		}),
		'\treturn Promise.resolve(null);',
		'}',
	].join('\n');
}

type ClosurePlanShape = {
	readonly cells: ReadonlyArray<string>;
	readonly computed: ReadonlyArray<unknown>;
	readonly updates: ReadonlyArray<unknown>;
};

type ClosureSpecialization = {
	readonly kind: 'closure';
	readonly name: string;
	readonly hostNodeId: string;
	readonly eventName: string;
	readonly symbolId: string;
	readonly hostIndex: number;
	readonly hostTagName: string;
	readonly syncPolicy: unknown;
	readonly plan: ClosurePlanShape;
};

type ScalarSpecialization = ScalarLeafSpecialization | ClosureSpecialization;

type ScalarLeafSpecialization = {
	readonly kind: 'scalar';
	readonly name: string;
	readonly hostNodeId: string;
	readonly eventName: string;
	readonly symbolId: string;
	readonly cell: string;
	readonly cellIndex: number;
	readonly initialCell: unknown;
	readonly hostIndex: number;
	readonly hostTagName: string;
	readonly syncPolicy: unknown;
	readonly write: {
		readonly kind?: string;
		readonly value?: unknown;
		readonly valueKind?: string;
		readonly updateOperator?: string;
	};
	readonly textUpdates: ReadonlyArray<{
		readonly hostNodeId: string;
		readonly index: number;
		readonly tagName: string;
		readonly prefix?: string;
		readonly suffix?: string;
	}>;
};

function scalarDispatcherSpecializations(input: {
	readonly payloadState?: unknown;
	readonly payloadView?: unknown;
	readonly runtimeDemandMap?: unknown;
	readonly symbolRoutes?: ReadonlyArray<SourceLazySymbolRoute>;
}): ReadonlyArray<ScalarSpecialization> {
	const state = input.payloadState as
		| { readonly cells?: ReadonlyArray<{ readonly graphNodeId?: unknown }> }
		| undefined;
	const view = input.payloadView as
		| {
				readonly events?: ReadonlyArray<{
					readonly hostNodeId?: unknown;
					readonly eventName?: unknown;
					readonly symbolIds?: unknown;
					readonly syncPolicy?: unknown;
				}>;
				readonly locators?: ReadonlyArray<{
					readonly hostNodeId?: unknown;
					readonly index?: unknown;
					readonly tagName?: unknown;
				}>;
		  }
		| undefined;
	const map = input.runtimeDemandMap as { readonly actions?: ReadonlyArray<any> } | undefined;
	const cells = state?.cells ?? [];
	const locators = view?.locators ?? [];
	return (map?.actions ?? []).flatMap((action, index): ReadonlyArray<ScalarSpecialization> => {
		const plan = action?.plan;
		if (action?.recordKind !== 'event' || plan?.version !== 1) return [];
		if (plan.kind === 'closure') return closureSpecialization(action, plan, index, view, input);
		if (plan.kind !== 'scalar') return [];
		const cellIndex = cells.findIndex((cell) => cell?.graphNodeId === plan.cell);
		const initialCell = cells[cellIndex];
		const host = locators.find((locator) => locator?.hostNodeId === action.hostNodeId);
		const event = view?.events?.find(
			(candidate) =>
				candidate?.hostNodeId === action.hostNodeId &&
				candidate?.eventName === action.eventName,
		);
		const symbolId = scalarActionSymbolId(plan.symbolId, event, input.symbolRoutes ?? []);
		if (!symbolId) return [];
		if (cellIndex < 0 || !initialCell || !host || typeof host.index !== 'number') return [];
		if (
			event &&
			syncPolicyGraphNodeIds(event.syncPolicy).some(
				(graphNodeId) => graphNodeId !== plan.cell,
			)
		)
			return [];
		const textUpdates = (plan.textUpdates ?? []).flatMap((update: any) => {
			const locator = locators.find(
				(candidate) => candidate?.hostNodeId === update.hostNodeId,
			);
			return locator && typeof locator.index === 'number'
				? [
						{
							hostNodeId: update.hostNodeId,
							index: locator.index,
							tagName: String(locator.tagName ?? '*'),
							...(update.prefix ? { prefix: update.prefix } : {}),
							...(update.suffix ? { suffix: update.suffix } : {}),
						},
					]
				: [];
		});
		if (textUpdates.length !== (plan.textUpdates ?? []).length) return [];
		return [
			{
				kind: 'scalar' as const,
				name: `marklessRunScalar${index}`,
				hostNodeId: action.hostNodeId,
				eventName: action.eventName,
				symbolId,
				cell: plan.cell,
				cellIndex,
				initialCell,
				hostIndex: host.index,
				hostTagName: String(host.tagName ?? '*'),
				syncPolicy: event?.syncPolicy ?? null,
				write: plan.write,
				textUpdates,
			},
		];
	});
}

function closureSpecialization(
	action: { readonly hostNodeId: string; readonly eventName: string },
	plan: { readonly symbolId?: unknown } & Partial<ClosurePlanShape>,
	index: number,
	view:
		| {
				readonly events?: ReadonlyArray<{
					readonly hostNodeId?: unknown;
					readonly eventName?: unknown;
					readonly symbolIds?: unknown;
					readonly syncPolicy?: unknown;
				}>;
				readonly locators?: ReadonlyArray<{
					readonly hostNodeId?: unknown;
					readonly index?: unknown;
					readonly tagName?: unknown;
				}>;
		  }
		| undefined,
	input: { readonly symbolRoutes?: ReadonlyArray<SourceLazySymbolRoute> },
): ReadonlyArray<ClosureSpecialization> {
	const host = view?.locators?.find((locator) => locator?.hostNodeId === action.hostNodeId);
	const event = view?.events?.find(
		(candidate) =>
			candidate?.hostNodeId === action.hostNodeId &&
			candidate?.eventName === action.eventName,
	);
	// The closure runs the planned symbol under its own id, so a routed or bound id keeps full resume.
	const symbolId = scalarActionSymbolId(plan.symbolId, event, input.symbolRoutes ?? []);
	if (
		symbolId === null ||
		symbolId !== plan.symbolId ||
		!host ||
		typeof host.index !== 'number' ||
		!plan.cells ||
		!plan.computed ||
		!plan.updates
	)
		return [];
	return [
		{
			kind: 'closure',
			name: `marklessRunClosure${index}`,
			hostNodeId: action.hostNodeId,
			eventName: action.eventName,
			symbolId,
			hostIndex: host.index,
			hostTagName: String(host.tagName ?? '*'),
			syncPolicy: event?.syncPolicy ?? null,
			plan: { cells: plan.cells, computed: plan.computed, updates: plan.updates },
		},
	];
}

function scalarActionSymbolId(
	plannedSymbolId: unknown,
	event: { readonly symbolIds?: unknown } | undefined,
	routes: ReadonlyArray<SourceLazySymbolRoute>,
): string | null {
	if (typeof plannedSymbolId !== 'string') return null;
	const eventSymbolIds = Array.isArray(event?.symbolIds)
		? event.symbolIds.filter((symbolId): symbolId is string => typeof symbolId === 'string')
		: [];
	const routedSymbolId = eventSymbolIds.find((symbolId) =>
		routes.some((route) => symbolId.startsWith(route.prefix)),
	);
	if (routedSymbolId) return routedSymbolId;
	if (eventSymbolIds.some((symbolId) => /^[^:]+:symbol:/.test(symbolId))) return null;
	if (eventSymbolIds.length > 0 && !eventSymbolIds.includes(plannedSymbolId)) return null;
	return plannedSymbolId;
}

function allEventActionsHaveScalarPlan(runtimeDemandMap: unknown): boolean {
	const actions = (
		runtimeDemandMap as
			| {
					readonly actions?: ReadonlyArray<{
						readonly recordKind?: unknown;
						readonly plan?: { readonly kind?: unknown };
					}>;
			  }
			| undefined
	)?.actions;
	const eventActions = (actions ?? []).filter((action) => action.recordKind === 'event');
	return (
		eventActions.length > 0 && eventActions.every((action) => action.plan?.kind === 'scalar')
	);
}

function emitSpecializedScalarDispatcher(
	actions: ReadonlyArray<ScalarSpecialization>,
	loadSymbolName: string,
	fallback: 'full' | 'fail',
	resolution: ScalarHostResolution,
	routedClosures = false,
): string {
	const shapes = closureShapes(actions);
	const fallbackName =
		fallback === 'fail'
			? 'marklessScalarSpecializedHostMiss'
			: 'marklessScalarSpecializedFallback';
	const fallbackBody =
		fallback === 'full'
			? [
					'async function marklessScalarSpecializedFallback(input, site, syncPolicyAlreadyApplied = input.syncPolicyAlreadyApplied === true) {',
					'	if (import.meta.env?.DEV) console.warn(Object.assign(new Error("MARKLESS_SCALAR_SPECIALIZED_FALLBACK"), { code: "MARKLESS_SCALAR_SPECIALIZED_FALLBACK", site }));',
					'	await marklessFullResumeHandoff({ ...input, document: input.root, syncPolicyAlreadyApplied });',
					'}',
				]
			: [];
	return [
		'async function marklessResumeSpecializedScalarEvent(input) {',
		// A started runtime owns the cells; the specialized path would write a detached copy.
		...(fallback === 'full'
			? [
					'	if (input.root.__asyncResumeRuntimeStarted) return marklessFullResumeHandoff({ ...input, document: input.root });',
				]
			: []),
		// A dev server serves the full runtime as many files, too slow to fetch between `dragover` and `drop`: the pointer's arrival starts it.
		...(fallback === 'full' && actions.some((action) => action.eventName === 'dragstart')
			? [
					'	if (import.meta.env?.DEV && input.event === 0) return marklessFullResumeHandoff({ ...input, document: input.root });',
				]
			: []),
		'	const action = marklessScalarSpecializedAction(input);',
		'	if (action) {',
		'		try {',
		'			return await action(input);',
		'		} catch (error) {',
		`			if (error?.code === "MARKLESS_SCALAR_SPECIALIZED_ESCALATE") return ${fallbackName}(input, error.site ?? "escalate", error.syncPolicyAlreadyApplied === true);`,
		'			throw error;',
		'		}',
		'	}',
		// No matching markless record: the event is not ours (router links, page
		// chrome) — pass through silently on fail-mode pages; full-mode pages
		// hand off so non-scalar records still dispatch.
		...(fallback === 'fail'
			? ['	return;']
			: [
					// The execution log forwards an event no record names only to record it.
					'	if (input.logOnly) return;',
					`	return ${fallbackName}(input, "event-match");`,
				]),
		'}',
		fallback === 'fail'
			? 'function marklessScalarSpecializedHostMiss(_input, site) { return marklessScalarSpecializedError("MARKLESS_SCALAR_SPECIALIZED_HOST_MISS", site); }'
			: 'function marklessScalarSpecializedHostMiss(input, site) { return marklessScalarSpecializedFallback(input, site); }',
		...(resolution === 'static'
			? [
					'function marklessScalarSpecializedAction(input) {',
					...emitStaticScalarMatches(actions),
					'}',
				]
			: emitServedScalarMatches(actions, loadSymbolName, resolution, shapes, routedClosures)),
		'function marklessScalarEventMatches(input, host, tagName, eventName, hostNodeId) {',
		'	const eventTypeMatches = input.event?.type === eventName;',
		'	if (!eventTypeMatches) return false;',
		'	if (!host || (tagName !== "*" && host.tagName.toLowerCase() !== tagName)) {',
		// Dev only, and compiled out of a build: a host this locator cannot find reads as "not our event" otherwise.
		'		if (typeof __MARKLESS_DEV_ENABLED__ === "undefined" || __MARKLESS_DEV_ENABLED__) void import("@markless/web/fns/locator-miss").then((m) => m.marklessReportLocatorMiss(input.root, { hostNodeId, tagName }, host));',
		'		return false;',
		'	}',
		'	const eventTarget = input.event?.target;',
		'	return host === eventTarget || (!!eventTarget?.nodeType && typeof host.contains === "function" && host.contains(eventTarget));',
		'}',
		...(shapes.length > 0 ? [`const marklessClosureShapes = [${shapes.join(', ')}];`] : []),
		...actions.map((action) =>
			action.kind === 'closure'
				? emitClosureAction(action, loadSymbolName, shapes)
				: emitScalarAction(action, loadSymbolName, resolution),
		),
		...fallbackBody,
	].join('\n');
}

type ScalarHostResolution = 'static' | 'served' | 'served-only';

// Closure actions resolve their updates through the served view, so a static match never names one.
function emitStaticScalarMatches(actions: ReadonlyArray<ScalarSpecialization>): string[] {
	return actions
		.filter((action) => action.kind === 'scalar')
		.map(
			(action) =>
				`	if (marklessScalarEventMatches(input, marklessFindElementAtDomOrderIndex(input.root, ${action.hostIndex}), ${JSON.stringify(action.hostTagName.toLowerCase())}, ${JSON.stringify(action.eventName)}, ${JSON.stringify(action.hostNodeId)})) return ${action.name};`,
		);
}

// Ownership comes from the served view, so ancestors, handles, behaviors and open overlays on the path escalate.
function emitServedScalarMatches(
	actions: ReadonlyArray<ScalarSpecialization>,
	loadSymbolName: string,
	resolution: ScalarHostResolution,
	shapes: ReadonlyArray<string>,
	routedClosures: boolean,
): string[] {
	const closures = routedClosures || actions.some((action) => action.kind === 'closure');
	return [
		`const marklessScalarOwners = ${JSON.stringify(actions.map((action) => [action.hostNodeId, action.eventName, action.symbolId]))};`,
		`const marklessScalarRuns = [${actions.map((action) => action.name).join(', ')}];`,
		...(closures
			? [
					`const marklessScalarPrimes = [${actions
						.map((action) =>
							action.kind === 'closure'
								? `() => marklessPrimeClosure(${emitClosurePlan(action, shapes)}, "", ${loadSymbolName})`
								: `() => ${loadSymbolName}(${JSON.stringify(action.symbolId)})`,
						)
						.join(', ')}];`,
				]
			: []),
		'function marklessScalarSpecializedAction(input) {',
		'	if (input.event === 0) {',
		...(closures
			? [
					`		const primed = marklessScalarServedPrime(input.root, input.element, marklessScalarOwners${routedClosures ? ', marklessClosureRouted' : ''});`,
					`		return primed && (() => Promise.all(primed.map((owner) => typeof owner === "number" ? marklessScalarPrimes[owner]() : marklessPrimeRoutedClosure(owner, marklessClosurePlanRoute, ${loadSymbolName}))).then(() => undefined));`,
				]
			: [
					'		const primed = marklessScalarServedPrime(input.root, input.element, marklessScalarOwners);',
					`		return primed && (() => Promise.all(primed.map((index) => ${loadSymbolName}(marklessScalarOwners[index][2]))).then(() => undefined));`,
				]),
		'	}',
		'	const owner = input.event && marklessScalarServedOwner(input.root, input.event, marklessScalarOwners);',
		...(routedClosures
			? [
					'	if (owner === -1) {',
					'		const record = marklessScalarServedRecord(input.root, input.event);',
					`		if (record && record !== -1 && marklessClosureRouted(record)) return (input) => marklessRunRoutedClosure(input, record, marklessClosurePlanRoute, ${loadSymbolName});`,
					'	}',
				]
			: []),
		...(resolution === 'served'
			? [
					'	if (owner === undefined) {',
					...emitStaticScalarMatches(actions).map((line) => `\t${line}`),
					'		return;',
					'	}',
				]
			: []),
		'	return owner >= 0 ? marklessScalarRuns[owner] : undefined;',
		'}',
	];
}

function emitScalarHostLookup(
	resolution: ScalarHostResolution,
	hostNodeId: string,
	index: number,
	tagName: string,
): string {
	return resolution === 'static'
		? `marklessFindElementAtDomOrderIndex(input.root, ${index})`
		: `marklessScalarLocate(input.root, ${JSON.stringify(hostNodeId)}, ${resolution === 'served' ? index : -1}, ${JSON.stringify(tagName.toLowerCase())})`;
}

// Plans sharing one closure (every tab of a tablist) ship its cells, derives and updates once.
function closureShapes(actions: ReadonlyArray<ScalarSpecialization>): string[] {
	return [
		...new Set(
			actions.flatMap((action) =>
				action.kind === 'closure' ? [JSON.stringify(action.plan)] : [],
			),
		),
	];
}

function emitClosurePlan(action: ClosureSpecialization, shapes: ReadonlyArray<string>): string {
	return `{ symbolId: ${JSON.stringify(action.symbolId)}, ...marklessClosureShapes[${shapes.indexOf(JSON.stringify(action.plan))}] }`;
}

function emitClosureAction(
	action: ClosureSpecialization,
	loadSymbolName: string,
	shapes: ReadonlyArray<string>,
): string {
	return [
		`function ${action.name}(input) {`,
		`	return marklessRunClosureAction(input, ${emitClosurePlan(action, shapes)}, "", ${JSON.stringify(action.hostNodeId)}, ${loadSymbolName}${action.syncPolicy ? `, ${JSON.stringify(action.syncPolicy)}` : ''});`,
		'}',
	].join('\n');
}

function emitScalarAction(
	action: ScalarLeafSpecialization,
	loadSymbolName: string,
	resolution: ScalarHostResolution,
): string {
	return [
		`async function ${action.name}(input) {`,
		'	let syncPolicyAlreadyApplied = input.syncPolicyAlreadyApplied === true;',
		'	const values = input.root.__marklessEventOnlyGraph || new Map();',
		'	input.root.__marklessEventOnlyGraph = values;',
		`	if (!values.has(${JSON.stringify(action.cell)})) values.set(${JSON.stringify(action.cell)}, marklessDecodeScalarCell(marklessReadScalarCell(input.root, ${JSON.stringify(action.cell)})${resolution === 'served-only' ? '' : ` ?? ${JSON.stringify(action.initialCell)}`}, ${JSON.stringify(action.cell)}, ${JSON.stringify(`markless/state cell ${action.cell}`)}));`,
		`	const state = { value: values.get(${JSON.stringify(action.cell)}), dirty: false };`,
		'	try {',
		`	const host = ${emitScalarHostLookup(resolution, action.hostNodeId, action.hostIndex, action.hostTagName)};`,
		`	if (!host || (${JSON.stringify(action.hostTagName.toLowerCase())} !== "*" && host.tagName.toLowerCase() !== ${JSON.stringify(action.hostTagName.toLowerCase())})) return marklessScalarSpecializedHostMiss(input, "host");`,
		...action.textUpdates.map(
			(update, index) =>
				`	const textTarget${index} = ${emitScalarHostLookup(resolution, update.hostNodeId, update.index, update.tagName)};`,
		),
		...action.textUpdates.map(
			(update, index) =>
				`	if (!textTarget${index} || (${JSON.stringify(update.tagName.toLowerCase())} !== "*" && textTarget${index}.tagName.toLowerCase() !== ${JSON.stringify(update.tagName.toLowerCase())})) return marklessScalarSpecializedHostMiss(input, "text-target");`,
		),
		'	const graph = {',
		`		hasCell(graphNodeId) { return graphNodeId === ${JSON.stringify(action.cell)}; },`,
		`		read(graphNodeId, path = []) { if (graphNodeId !== ${JSON.stringify(action.cell)} || path.length) return marklessScalarSpecializedError("MARKLESS_SCALAR_SPECIALIZED_ESCALATE", "read"); return state.value; },`,
		`		write(write) { if (write.graphNodeId !== ${JSON.stringify(action.cell)} || (write.path?.length ?? 0)) return marklessScalarSpecializedError("MARKLESS_SCALAR_SPECIALIZED_ESCALATE", "write"); if (!Object.is(state.value, write.value)) { state.value = write.value; values.set(${JSON.stringify(action.cell)}, state.value); state.dirty = true; } },`,
		`		update(update) { if (update.graphNodeId !== ${JSON.stringify(action.cell)} || (update.path?.length ?? 0)) return marklessScalarSpecializedError("MARKLESS_SCALAR_SPECIALIZED_ESCALATE", "update"); const previous = state.value; const next = update.update(previous); if (!Object.is(previous, next)) { state.value = next; values.set(${JSON.stringify(action.cell)}, state.value); state.dirty = true; } return update.returnValue === "previous" ? previous : update.returnValue === "next" ? next : undefined; },`,
		'		call() { return marklessScalarSpecializedError("MARKLESS_SCALAR_SPECIALIZED_ESCALATE", "call"); },',
		'		async flush() {},',
		'	};',
		...(action.syncPolicy
			? [
					`	const syncPolicy = ${JSON.stringify(action.syncPolicy)};`,
					'	if (syncPolicy && !syncPolicyAlreadyApplied) {',
					"		const { runSyncPolicyActions } = await import('@markless/web/inline/sync-policy-core-lazy');",
					'		runSyncPolicyActions(syncPolicy, graph, input.event);',
					'		syncPolicyAlreadyApplied = true;',
					'	}',
				]
			: []),
		...emitScalarWrite(action),
		`	const symbol = await Promise.resolve(${loadSymbolName}(${JSON.stringify(action.symbolId)}));`,
		'	await Promise.resolve(symbol({ graph: { ...graph, write: (write) => write.value, update(update) { const value = graph.read(update.graphNodeId, update.path ?? []); return update.returnValue === "previous" || update.returnValue === "next" ? value : undefined; } }, event: input.event, element: host, getElementHandle: () => undefined }));',
		'	if (state.dirty) {',
		'		state.dirty = false;',
		...action.textUpdates.map(
			(update, index) =>
				`		textTarget${index}.textContent = marklessUpdateText({ domUpdate: { hostNodeId: ${JSON.stringify(update.hostNodeId)} }, value: ${JSON.stringify(update.prefix ?? '')} + (state.value == null ? '' : String(state.value))${update.suffix ? ` + ${JSON.stringify(update.suffix)}` : ''} }, ${JSON.stringify(update.hostNodeId)}).value;`,
		),
		'	}',
		'	} catch (error) {',
		'		if (error?.code === "MARKLESS_SCALAR_SPECIALIZED_ESCALATE") error.syncPolicyAlreadyApplied = syncPolicyAlreadyApplied;',
		'		throw error;',
		'	}',
		'}',
	].join('\n');
}

function emitScalarWrite(action: ScalarLeafSpecialization): string[] {
	if (action.write.kind === 'update') {
		return [
			'	marklessWriteScalar({ graph }, {',
			`		graphNodeId: ${JSON.stringify(action.cell)},`,
			'		returnValue: "next",',
			'		update(value) {',
			`			return typeof value === "bigint" ? value ${action.write.updateOperator === '--' ? '-' : '+'} BigInt(1) : Number(value) ${action.write.updateOperator === '--' ? '-' : '+'} 1;`,
			'		},',
			'	});',
		];
	}
	return [
		'	marklessWriteScalar({ graph }, {',
		`		graphNodeId: ${JSON.stringify(action.cell)},`,
		`		value: ${action.write.valueKind === 'undefined' ? 'undefined' : JSON.stringify(action.write.value)},`,
		'	});',
	];
}

function syncPolicyGraphNodeIds(policy: unknown): string[] {
	if (!policy || typeof policy !== 'object') return [];
	const branches = Array.isArray((policy as { readonly branches?: unknown }).branches)
		? (policy as { readonly branches: ReadonlyArray<{ readonly when?: unknown }> }).branches
		: [policy as { readonly when?: unknown }];
	return [...new Set(branches.flatMap((branch) => conditionGraphNodeIds(branch.when)))].sort();
}

function conditionGraphNodeIds(condition: unknown): string[] {
	if (!condition || typeof condition !== 'object') return [];
	const typed = condition as {
		readonly type?: unknown;
		readonly graphNodeId?: unknown;
		readonly condition?: unknown;
		readonly conditions?: ReadonlyArray<unknown>;
	};
	if (typed.type === 'graph-truthy' && typeof typed.graphNodeId === 'string')
		return [typed.graphNodeId];
	if (typed.type === 'not') return conditionGraphNodeIds(typed.condition);
	if ((typed.type === 'and' || typed.type === 'or') && Array.isArray(typed.conditions)) {
		return typed.conditions.flatMap(conditionGraphNodeIds);
	}
	return [];
}

type LeanResumeMode = 'none' | 'scalar' | 'row' | 'mixed';

// Composed pages resolve scalar hosts through served locators; the row lean entry has no such path.
function composedLeanMode(composed: boolean, mode: LeanResumeMode): LeanResumeMode {
	return composed && mode !== 'scalar' ? 'none' : mode;
}

function leanResumeMode(runtimeDemandMap: unknown): LeanResumeMode {
	const recordKinds = (
		runtimeDemandMap as {
			readonly recordKinds?: ReadonlyArray<{
				readonly kind: string;
				readonly replaced: boolean;
			}>;
		}
	)?.recordKinds;
	if (!recordKinds) return 'none';
	const replaced = new Map(recordKinds.map((record) => [record.kind, record.replaced]));
	const scalar = replaced.get('event') === true && replaced.get('dom-update') === true;
	const row = replaced.get('keyed-repeat') === true && replaced.get('dom-update') === true;
	if (scalar && row) return 'mixed';
	if (scalar) return 'scalar';
	if (row) return 'row';
	return 'none';
}

function emitExecutionLogLoader(): string {
	return `globalThis.__mxLoadLog ||= () => import(${JSON.stringify(MARKLESS_EXECUTION_LOG_MODULE_ID)});`;
}

function emitLoadSymbol(
	input: {
		readonly resolverId: string;
		readonly symbols: ReadonlyArray<SourceSymbolRow>;
		readonly hasBoundSymbols?: boolean;
	},
	sourceReaderName?: string,
) {
	if (input.symbols.length > 0 && input.symbols.length <= SMALL_SYMBOL_DIRECT_LOAD_LIMIT) {
		const direct = emitDirectSourceSymbolLoader(input.symbols, sourceReaderName);
		if (!input.hasBoundSymbols) return direct;
		return [
			`const marklessSymbolResolverModule = () => import(${singleQuoted(input.resolverId)});`,
			direct.replace(
				'\treturn Promise.reject(new Error(`Unknown async symbol ${symbolId}`));',
				'\treturn marklessSymbolResolverModule().then((mod) => mod.loadSymbol(symbolId));',
			),
		].join('\n');
	}

	return [
		`import { marklessWhenLoaded as marklessSymbolResolverWhenLoaded } from '${RESIDENT_LOAD_MODULE}';`,
		`const marklessSymbolResolverModule = () => import(${singleQuoted(input.resolverId)});`,
		'function loadSymbol(symbolId) {',
		'	return marklessSymbolResolverWhenLoaded(marklessSymbolResolverModule(), (mod) => mod.loadSymbol(symbolId));',
		'}',
	].join('\n');
}

function emitDirectSourceSymbolLoader(
	symbols: ReadonlyArray<SourceSymbolRow>,
	readerName = 'readMarklessSourceSymbol',
): string {
	return [
		'function loadSymbol(symbolId) {',
		...symbols.flatMap((symbol) => [
			`	if (symbolId === ${JSON.stringify(symbol.id)}) return ${readerName}(import(${singleQuoted(symbol.chunk)}), ${JSON.stringify(symbol.exportName)});`,
		]),
		'	return Promise.reject(new Error(`Unknown async symbol ${symbolId}`));',
		'}',
		emitSourceSymbolExportReader(readerName),
	].join('\n');
}

function emitSourceSymbolExportReader(name = 'readMarklessSourceSymbol'): string {
	return [
		`import { marklessWhenLoaded as ${name}WhenLoaded } from '${RESIDENT_LOAD_MODULE}';`,
		`function ${name}(loading, exportName) {`,
		`	return ${name}WhenLoaded(loading, (mod) => {`,
		'		mod.init__virtual_markless_symbol?.();',
		'		return mod[exportName];',
		'	});',
		'}',
	].join('\n');
}

function stringHash(value: string): string {
	let hash = 0x811c9dc5;
	for (let index = 0; index < value.length; index++) {
		hash ^= value.charCodeAt(index);
		hash = Math.imul(hash, 0x01000193);
	}
	return (hash >>> 0).toString(36);
}

// A module id can hold any file-name character, an apostrophe included; ordinary ids keep their exact bytes.
function singleQuoted(value: string | undefined): string {
	return `'${String(value).replace(/[\\']/g, '\\$&').replace(/\n/g, '\\n').replace(/\r/g, '\\r')}'`;
}
