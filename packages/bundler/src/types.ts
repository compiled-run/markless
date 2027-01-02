import type { PackOwnership } from './build/native-packing.ts';
import type { ChangingProps } from './prop-flow.ts';
import type {
	ArtifactChildMaterialization,
	AuthoredSourceMap,
	BrowserRunSite,
	CompilerDiagnostic,
	ModuleGraphInterfaceArtifact,
	SemanticGraphArtifact,
	SemanticGraphInput,
} from '@markless/compiler';

export type MarklessEnvironment = 'client' | 'server' | 'lib';
export type MarklessClientOutput = 'full' | 'symbols-only';
export type MarklessExecutionLogMode = 'auto' | 'never' | 'always';

export interface MarklessDevServer {
	transformRequest: (url: string, environment: MarklessEnvironment) => Promise<unknown> | unknown;
	invalidateModule?: (id: string, environment: MarklessEnvironment) => boolean;
	// Executes a module through the server environment's pipeline. A dependency
	// shipped as TypeScript source has no other loader: Node refuses to
	// type-strip anything under node_modules.
	importModule?: (source: string) => Promise<unknown>;
}

export interface MarklessRolldownOptions {
	/**
	 * Packs a client production build's lazily loaded modules into a few chunks instead of one
	 * chunk per module, cut by what each route's page load, first interactions and navigation
	 * need, so a page preloads what its first interactions run in one round and nothing waits on a
	 * waterfall. On by default; `false` ships one chunk per module. Dev builds are never packed.
	 */
	packing?: boolean;
	/** @deprecated Packing is on by default. Remove the option, or use `packing: false` to opt out. */
	experimentalNativePacking?: boolean;
	dev?: boolean;
	devInjections?: GlobalInjections[];
	devServer?: MarklessDevServer;
	executionLog?: MarklessExecutionLogMode;
	hmr?: boolean;
	bundleGraphAdders?: Set<BundleGraphAdder>;
	rootDir?: string;
	buildId?: string;
}

export type MarklessVirtualModuleType =
	| 'payload'
	| 'prerender-wake'
	| 'render-data'
	// The render data a server-rendered page's browser loads: only what it can still render.
	| 'render-data-served'
	// The compiled records both of those read.
	| 'render-data-shared'
	// Where a route's render data holds the records its pages name.
	| 'render-data-records'
	// `export *` of the render data: every lazy import names this, every static import the render data.
	| 'render-data-entry'
	| 'resolver'
	| 'resume'
	| 'settle'
	| 'symbol'
	| 'symbol-bundle'
	| 'trigger-group'
	// Bound-row helpers a page's trigger groups import statically: one copy, never its own entry.
	| 'trigger-group-helpers'
	| 'style';

export type BuiltPrerenderRecords = import('./build/prerender.ts').BuiltPrerenderRecords;

export interface MarklessVirtualModule {
	id: string;
	type: MarklessVirtualModuleType;
	source: string;
	/** Development: works out the lines of the authored file `source` came from, once the module is asked for. */
	map?: () => AuthoredSourceMap;
	symbolId?: string;
	exportName?: string;
	canonicalRenderData?: boolean;
	/** `render-data-records` only: the records themselves, for the build to list. */
	compiledRecords?: ReadonlyArray<import('@markless/serializer').CompiledRecordSource>;
	/** `render-data` only: what a route's build is known by, so a page can tell that its server runs another one. */
	/** The render data of each child this render data imports, in the form it imports. */
	renderDataChildren?: ReadonlyArray<string>;
	wiring?: { readonly key: string; readonly children: ReadonlyArray<string>; readonly asksPage: boolean };
	symbolClaims?: ReadonlyArray<string>;
	/** A grouped symbol module: the symbols whose code it holds. */
	groupedSymbolIds?: ReadonlyArray<string>;
	/** `symbol-bundle` only: the symbol module ids this bundle ships as one chunk. */
	bundledSymbolModuleIds?: ReadonlyArray<string>;
	/** Symbols and resolvers may resolve during linking, but never serve first-pass code. */
	provisional?: boolean;
	/** Registered by a first pass: it fills an empty slot but never replaces a final publication. */
	firstPass?: boolean;
	/** A symbol that runs in the browser after the page wakes and reaches a server module import. */
	browserRunSite?: BrowserRunSite;
	/** Development: a read that asks the page only while every caller passes values the server knows, and its code when one does not. */
	childServerRead?: { readonly source: string; readonly graphNodeId: string; readonly browserSource: string };
}

export interface TransformTsrxModuleInput {
	experimentalNativePacking?: boolean;
	filename: string;
	/** Root-relative id the compiler spells every minted id from; defaults to `filename`. */
	moduleId?: string;
	source: string;
	/** The text of another module, for an error that points into it. */
	textOf?: (file: string) => Promise<string | undefined>;
	/** Development-shaped output, which a build asks for too, for the page it renders. */
	dev?: boolean;
	/** Keeps the lines the code was written on. Only a dev server asks: a build would compile each page again for it. */
	authoredPositions?: boolean;
	importedModuleInterfaces?: SemanticGraphInput['importedModuleInterfaces'];
	importedModuleConstants?: SemanticGraphInput['importedModuleConstants'];
	importedFunctionWrites?: SemanticGraphInput['importedFunctionWrites'];
	serverOnlyProps?: SemanticGraphInput['serverOnlyProps'];
	pageAddressProps?: SemanticGraphInput['pageAddressProps'];
	/** The page's imports that reach server-only code; the client build fills it. */
	serverModuleImports?: SemanticGraphInput['serverModuleImports'];
	/** Set when the callers of this module's components are checked at the end of the build, or as dev serves a read. */
	childServerReads?: SemanticGraphInput['childServerReads'];
	/** Reads the branches around the module's server reads; the client build of the Vite plugin passes it. */
	serverReadFacts?: typeof import('./server-read-branches.ts').moduleServerReads;
	elementOnlyAttributes?: SemanticGraphInput['elementOnlyAttributes'];
	deviceTargetFacts?: SemanticGraphInput['deviceTargetFacts'];
	routeRoot?: SemanticGraphInput['routeRoot'];
	documentTitle?: SemanticGraphInput['documentTitle'];
	scriptRenderedExports?: SemanticGraphInput['scriptRenderedExports'];
	changingProps?: SemanticGraphInput['changingProps'];
	/** The router renders this module's default export as a page; a dev server cannot tell whether a module renders it too. */
	routeModule?: boolean;
	buildResults?: SemanticGraphInput['buildResults'];
	renderDataImportSources?: Readonly<Record<string, string>>;
	/** Pages are rendered on the server, so a browser-side render loads full render data only when it runs. */
	serverRenderedPages?: boolean;
	/** A built page's answer names the compiled records its browser code holds; a dev page serves its own. */
	pagesNameRecords?: boolean;
	/** The compiled records of a module already linked, by its module id. */
	linkedCompiledRecords?: (moduleId: string) => ModuleCompiledRecords | undefined;
	artifactChildMaterializations?: Readonly<Record<string, ArtifactChildMaterialization>>;
	symbols?: import('@markless/compiler').SymbolResolverModuleInput['symbols'];
	devResumeReexport?: boolean;
	buildId?: string;
	environment?: MarklessEnvironment;
	clientOutput?: MarklessClientOutput;
	includeScalarActionPlans?: boolean;
	resumeModuleUrl?: string;
	prerenderWakeModuleUrl?: string;
	settleModuleUrl?: string;
	headInjections?: GlobalInjections[];
	styleModuleUrl?: (virtualModuleId: string) => string;
	/** Resolves a stylesheet the module imports for its effect to the id it builds from. */
	resolveStylesheetImport?: (request: string) => Promise<string | undefined>;
	/** Scoped-style modules of the linked children, so a dev page links its whole tree. */
	linkedStyleModuleIds?: readonly string[];
	executionLog?: MarklessExecutionLogMode;
	executionLogModuleHooks?: boolean;
	inlineResumerDebug?: boolean;
	prerenderRecords?: boolean;
	directCsr?: boolean;
	prerenderWakeVariant?: boolean;
	prerenderWakeFacade?: boolean;
	preserveWakeSiblingClaims?: boolean;
	prerenderRecordData?: BuiltPrerenderRecords;
	runtimeDemandClass?: import('@markless/compiler').RuntimeDemandClass;
	// A client module served as a payload document: a conservative demand class still runs
	// plain-ssr scalar plans, resolved only through served locators.
	servedScalarPlans?: boolean;
	/** Compiled while imports may still be unlinked: a refusal a missing component interface could clear is held on the result, not thrown. */
	linkPending?: boolean;
}

export interface TransformTsrxModuleResult {
	code: string;
	/** Development, on the server: the lines of the authored file `code` came from. */
	map: AuthoredSourceMap | null;
	virtualModules: MarklessVirtualModule[];
	manifest: MarklessTransformManifest;
	/** Warning diagnostics this compile raised that no `markless-allow` comment suppressed. */
	compilerWarnings?: ReadonlyArray<CompilerDiagnostic>;
	moduleGraphInterface: ModuleGraphInterfaceArtifact;
	interfaceHash: string;
	moduleImports: SemanticGraphArtifact['moduleImports'];
	/** False when code that runs before the page is shown reads a server module: the browser never draws this page. */
	drawnInBrowser?: false;
	/** The resolved ids of the stylesheets the module imports for their effect, in source order. */
	stylesheetImports: ReadonlyArray<string>;
	/** Each import but `import type`, in source order: a stylesheet by its resolved id, any other by its specifier. */
	compiledRecords?: ModuleCompiledRecords;
	importOrder?: ReadonlyArray<{ readonly stylesheet: string } | { readonly specifier: string }>;
	artifactChildren: ReadonlyArray<ArtifactChildCandidate>;
	/** Whether a component drawn here is rendered by a module Markless did not compile. */
	delegateChildren: boolean;
	propFlow?: import('./prop-flow.ts').ModulePropFlow;
	/** Imported constants a prop reads that this compile was not given. */
	importedConstantRequests?: ReadonlyArray<{
		readonly source: string;
		readonly exportName: string;
	}>;
	/** Imported modules whose function write facts a handler needs and this compile was not given. */
	importedFunctionWriteRequests?: ReadonlyArray<string>;
	/** Refusals a `linkPending` compile held; a compile with every component interface decides them. */
	linkPendingDiagnostics?: ReadonlyArray<CompilerDiagnostic>;
	/** Module meta: each import the file's plain exports reach, for the browser build's server-code guard, and what the page reads of its host's props. */
	meta?: {
		readonly marklessPlainExportImports?: import('@markless/compiler').PlainExportsArtifact['importSources'];
		readonly marklessServerOnlyPropReads?: ReadonlyArray<import('./source-module.ts').ServerOnlyPropReads>;
	};
}

/** The render data a page's browser loads for a module: only its served part, or all of it when the browser renders the module itself. */
export type RenderDataForm = 'served' | 'full';

/** A module's compiled records, and what its render data holds of them. */
export type ModuleCompiledRecords = import('@markless/serializer').CompiledRecordSource & {
	/** The modules whose render data each form imports, in its order. */
	readonly children: Readonly<Record<RenderDataForm, ReadonlyArray<{ readonly moduleId: string; readonly form: RenderDataForm }>>>;
	/** The places in `sets` of those each form does not hold as listed. */
	readonly unheld: Readonly<Record<RenderDataForm, ReadonlyArray<number>>>;
};

export type ArtifactChildCandidate = {
	readonly edgeId: string;
	readonly componentName: string;
	readonly importSource: string;
	readonly importKind: 'default' | 'named' | 'namespace';
	readonly importedName?: string;
	readonly hasChildren: boolean;
	readonly props: ReadonlyArray<{
		readonly name: string;
		readonly kind: string;
		readonly value?: unknown;
		readonly source?: string;
	}>;
	readonly projection?: {
		readonly kind: 'static-markup';
		readonly markup: string;
		readonly elementCount: number;
	};
};

export type MarklessModuleLinkArtifact = Pick<
	TransformTsrxModuleResult,
	'interfaceHash' | 'moduleGraphInterface' | 'moduleImports' | 'compiledRecords'
> & {
	/** The module composes a child this build did not compile, so only its reached render data is canonical. */
	readonly delegateChildren?: boolean;
	/** Written by a first pass compiled before its imports were linked: the request whose final compile replaces it. */
	readonly provisionalUntil?: string;
};

export interface MarklessTransformManifest {
	source: string;
	captureMetadata?: import('@markless/compiler').CaptureAnalysisArtifact;
	symbolRoutes?: ReadonlyArray<{
		readonly prefix: string;
		readonly importSource: string;
		readonly componentEdgeId?: string;
	}>;
	payload: MarklessBuildModuleReference;
	resolver: MarklessBuildModuleReference;
	symbols: MarklessSymbolManifestEntry[];
	runtimeDemandMap?: RuntimeDemandMapManifest;
	/** Symbols this module ships inside a grouped module, by the group's symbol id. */
	symbolGroups?: Readonly<Record<string, string>>;
	/** This client module mounts through the direct-DOM renderer, which never reaches render()'s other paths. */
	directCsr?: boolean;
	/** The names the authored file exports besides its components and shared definitions. */
	plainExports?: ReadonlyArray<string>;
}

export interface MarklessBuildModuleReference {
	virtualModuleId: string;
	fileName?: string;
}

export interface MarklessSymbolManifestEntry extends MarklessBuildModuleReference {
	symbolId: string;
	exportName: string;
	kind: string;
}

export type RuntimeDemandMapManifest = Omit<
	import('@markless/compiler').RuntimeDemandMapArtifact,
	'passId'
>;

export interface MarklessBuildMetadata {
	version: number;
	modules: MarklessTransformManifest[];
	bundles: Record<string, MarklessBundle>;
	assets?: Record<string, MarklessAsset>;
	bundleGraph?: MarklessBundleGraph;
	bundleGraphAsset?: string;
	injections?: GlobalInjections[];
}

export type MarklessManifest = MarklessBuildMetadata;

export interface MarklessBundle {
	size: number;
	total: number;
	symbols?: string[];
	imports?: string[];
	dynamicImports?: string[];
	origins?: string[];
}

export type MarklessAsset = {
	name: string | undefined;
	size: number;
};

export type GlobalInjections = {
	tag: string;
	attributes?: Record<string, string>;
	children?: string;
	location: 'head' | 'body';
};

export type MarklessBundleGraph = Array<string | number>;

export type PreloadGraphEntries = Record<string, { imports?: string[]; dynamicImports?: string[] }>;

export interface PreloadGraphContext {
	readonly manifest: MarklessBuildMetadata;
	readonly hasBundle: (bundleName: string) => boolean;
	readonly bundlesForOrigins: (origins: readonly string[]) => string[];
}

export type PreloadGraphEntriesAdder = (
	context: PreloadGraphContext,
) => PreloadGraphEntries | undefined;

export type BundleGraphAdder = (manifest: MarklessBuildMetadata) => PreloadGraphEntries | undefined;

export type MarklessRolldownPluginApi = {
	/** Whether client chunks import each other through specifiers that the document's import map resolves. */
	chunkImportMap: () => boolean;
	/** A plugin that writes every document the app serves turns chunk import maps on. */
	enableChunkImportMap: () => void;
	/** A plugin whose documents carry every stylesheet their pages' code can load: a dynamic import then waits for none. */
	deliverStylesheetsInDocuments: () => void;
	/** A host plugin names the output folder whose tooling folder takes the build facts, when it is not the client output. */
	writeBuildFactsBeside: (outDir: string) => void;
	/** A host plugin names, per root-relative module id, the props browser code must never read. */
	declareServerOnlyProps: (
		resolve: (moduleId: string) => SemanticGraphInput['serverOnlyProps'],
	) => void;
	/** A host plugin names, per root-relative module id, the props it derives from the page address alone. */
	declarePageAddressProps: (
		resolve: (moduleId: string) => SemanticGraphInput['pageAddressProps'],
	) => void;
	/** A host plugin names the attributes only one kind of element acts on; a component given one must spread it onto such an element. */
	declareElementOnlyAttributes: (attributes: SemanticGraphInput['elementOnlyAttributes']) => void;
	/** A host plugin names, per root-relative module id, the modules it renders as pages. */
	declareRouteModules: (isRoute: (moduleId: string) => boolean) => void;
	/** A host plugin names, per root-relative module id, the pages it renders inside a document that always has a `<title>`. */
	declareTitledDocumentPages: (isTitled: (moduleId: string) => boolean) => void;
	/** The packing pass names the pack each module went into, so the import map can list only chunks several pages load. */
	declarePackOwnership: (packs: PackOwnership) => void;
	invalidateGeneratedModules: (
		parent: string,
		environment?: MarklessEnvironment,
		nextSource?: string,
	) => string[] | Promise<string[]>;
	/** Rejects an edited source's text with the compile errors it would have, judged with the same linked facts as its last compile. */
	preflightSourceEdit: (parent: string, nextSource: string) => Promise<void>;
	runtimeDemandMaps: () => Iterable<RuntimeDemandMapManifest | undefined>;
	joinedRepeatKeys: () => boolean;
	nestedRowCollections: () => boolean;
	rowPropValues: () => boolean;
	relayedCallbacks: () => boolean;
	rowHandles: () => boolean;
	rowBehaviors: () => boolean;
	freshSharedSeeds: (linksNext?: boolean) => boolean;
	/** The `index.html` the last client build wrote. */
	indexHtml: () => string | undefined;
	/** A fact of the last client build by asset name, such as `build/compiled-records.json`, for a later environment to read. */
	clientBuildFact: (file: string) => string | undefined;
	/** Keeps a fact of another plugin's with the client build's own, also when the client is built in a process of its own. */
	handOnClientBuildFact: (file: string, source: string) => void;
	unbuiltRows: () => boolean;
	armWidgets: (linksNext?: boolean) => boolean;
	blockCancels: () => boolean;
	closedRowLists: () => boolean;
	widgets: () => boolean;
	lateSpreads: () => boolean;
	elementProperties: () => boolean;
	changingProps: () => ReadonlyMap<string, ChangingProps>;
	runtimeDemandSources: () => Iterable<{
		readonly source: string;
		readonly map: RuntimeDemandMapManifest | undefined;
		readonly symbolGroups?: ReadonlyMap<string, string>;
	}>;
	/** Whether every compiled module of this build mounts through the direct-DOM renderer. */
	directCsrOnly: () => boolean;
	/** Per component file of a route: the child files it imports only for arms no caller on the route renders. */
	unreachableChildren: import('./build/interaction-closures.ts').UnreachableChildren;
	/** The server reads in child components that a caller breaks, once the client graph is complete. */
	/** Compiles again the components of the client graph whose callers, all known now, decide their code otherwise. */
	relinkCallerDecided: (busy: boolean, prepare: () => Promise<string | undefined>) => Promise<void>;
	refusedChildReads: (
		graph: import('./child-server-reads.ts').ChildReadGraph,
	) => Promise<ReadonlyArray<import('./prop-flow.ts').ChildReadRefusal>>;
	/** The style modules a compiled source and the components it imports bring, in the order its imports run. */
	styleOrder: (source: string) => Iterable<string> | undefined;
	/** A host plugin names the components a non-TSUI page renders (an MDX page), each with props fixed at build time. */
	recordLiteralComponentInstances: (
		source: string,
		instances: ReadonlyArray<import('./prop-flow.ts').LiteralComponentInstance>,
	) => void;
	/** What the client build leaves for the environments built after it, so they can build in another process. */
	clientBuildHandoff: () => ClientBuildHandoff;
	/** Starts the later environments from a client build that ran in another process. */
	adoptClientBuildHandoff: (handoff: ClientBuildHandoff) => void;
};

export type ClientBuildHandoff = {
	/** The build facts later environments read, by asset name. */
	readonly buildFacts: ReadonlyArray<readonly [string, string]>;
	readonly resumeModuleUrls: ReadonlyArray<readonly [string, string]>;
	readonly prerenderWakeModuleUrls: ReadonlyArray<readonly [string, string]>;
	readonly settleModuleUrls: ReadonlyArray<readonly [string, string]>;
	readonly prerenderWakeCapabilities: ReadonlyArray<readonly [string, boolean]>;
	readonly styleClosures: ReadonlyArray<readonly [string, ReadonlyArray<string>]>;
	/** Absent when the client build did not look at its callers. */
	readonly changingProps?: ReadonlyArray<readonly [string, ChangingProps]>;
	readonly printedWarnings: import('./compiler-warnings.ts').PrintedCompilerWarnings;
	/** The `index.html` the client build wrote, for an app that has one. */
	readonly indexHtml?: string;
};
