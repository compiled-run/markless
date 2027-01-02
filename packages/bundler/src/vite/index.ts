import type { ChangingProps } from '../prop-flow.ts';
import type {
	BuildEnvironment,
	DevEnvironment,
	Environment,
	EnvironmentOptions,
	HotUpdateOptions,
	Plugin,
	UserConfig,
	ViteBuilder,
	ViteDevServer,
} from 'vite';
import { bundledFile } from '../bundled-file.ts';
import { isCSSRequest } from 'vite';
import type { OutputOptions } from 'rolldown';
import { resolve } from 'pathe';
import { useCompileRunner, usePersistentCompileStore } from '@markless/compiler';
import { MARKLESS_SOURCE_ID } from '@markless/compiler/source-files';
import {
	compilerFingerprint,
	createPersistentCompileCache,
	persistentCompileCacheAvailable,
	type PersistentCompileCache,
} from '../compile-store.ts';
import { joinURL, parsePath, withQuery } from 'ufo';
import { createPreloadGraphAdder } from '../build/bundle-graph.ts';
import {
	deriveBuiltPrerenderRecords,
	emitPrerenderedPage,
	type BuiltPrerenderRecords,
} from '../build/prerender.ts';
import { executionLogActivationInjection } from '../execution-log.ts';
import { usePersistentStrippedCode } from '../transform.ts';
import {
	buildWorkerCount,
	createCompileWorkerPool,
	type CompileWorkerPool,
} from '../build-workers.ts';
import { outputDefaults } from '../build/chunking.ts';
import { collapseInitFacadeImports } from '../build/init-facade-imports.ts';
import { runtimePartNames, type RuntimeParts } from '../build/runtime-parts.ts';
import { deferredRuntimePlugin } from '../build/deferred-runtime.ts';
import { clearChunkFactCaches } from '../build/chunk-ast.ts';
import { type ChunkStylesheets, chunkStylesheets, settleLazyStylesheets } from '../build/lazy-stylesheets.ts';
import { dropRepeatedStylesheetRules } from '../build/stylesheet-repeats.ts';
import { prefetchChunkDynamicImports } from '../build/chunk-workers.ts';
import { nativePackingPlugins } from '../build/native-packing.ts';
import { callingModules, folderLists } from './folder-lists-plugin.ts';
import { fileModulesPlugins, isViteAssetModule } from './tracked-files-plugin.ts';
import { markdownValuesPlugin } from './markdown-values-plugin.ts';
import { mixedVersionsPlugin } from '../mixed-versions.ts';
import { DEPRECATED_NATIVE_PACKING_WARNING, nativePackingEnabled } from '../packing-option.ts';
import {
	prepareInstalledPackages,
	includeOptimizedDeps,
	runtimeFunctionSpecifiers,
} from '../optimized-deps.ts';
import { RESUME_ENTRY_SPECIFIER, STORAGE_FREE_RESUME_ENTRY_SPECIFIER } from '../source-module.ts';
import { createMarklessRolldownPlugin, forgetReplacedSource } from '../rolldown.ts';
import {
	isCompilerStatefulModuleId,
	sharedReachedRenderDataRequest,
	STRING_EXPORT_QUERY,
} from '../virtual-ids.ts';

// The slice of Vitest's `configureVitest` context this plugin uses; vitest stays out of the bundler's dependencies.
type VitestCacheKeyContext = {
	readonly defineCacheKeyGenerator: (
		generator: (context: { readonly id: string }) => false | undefined,
	) => void;
};
import {
	type BundleGraphAdder,
	type GlobalInjections,
	type PreloadGraphEntriesAdder,
	type MarklessEnvironment,
	type MarklessRolldownPluginApi,
	type MarklessRolldownOptions,
} from '../types.ts';
import { createDevTags } from './dev-tags.ts';
import { createDevPrerender } from './dev-prerender.ts';
import { withDevServerExternals } from './dev-server-externals.ts';
import {
	isServerViteEnvironment,
	marklessEnvironment,
	serverModuleRunner,
	transformMarklessRequest,
	viteEnvironmentName,
} from './environment.ts';
import { buildSetting } from './build-settings.ts';
import { handlerFrames } from './handler-frames.ts';
import { createViteHmr } from './hmr.ts';
import { unreportedEdits } from './unreported-edits.ts';
import { installDevRuntimeImportResolution } from './dev-runtime-imports.ts';
import { buildTimeSetup, type BuildResultsFor } from '../build-time-setup/plugin.ts';
import {
	scriptRenderedExportsOf,
	type ScriptRenderedExportsFor,
} from '../hooks/script-rendered-exports.ts';
import type { ChildReadRefusal } from '../prop-flow.ts';
import { type CallerDecided, createCallerDecided } from '../hooks/caller-decided.ts';
import { mergeChangingProps, mergeRefusals } from '../hooks/caller-relink.ts';
import { browserNodeGuard } from './browser-node-guard.ts';
import { callReachResolver } from './call-reach-resolver.ts';
import { dependencyScan } from './dependency-scan.ts';
import { serverModuleImports } from '../hooks/server-module-imports.ts';
import { moduleServerReads } from '../server-read-branches.ts';
import { lateRuntimeParts } from './late-runtime-parts.ts';
import { browserSourceMaps } from './browser-source-maps.ts';
import { emptyClosedServer } from './closed-server.ts';
import { constantSlicesPlugin } from '../constant-slices.ts';
import { createModuleSources, type ModuleSources } from '../module-sources.ts';
import { buildTextLoader } from './text-loader.ts';
import { noPreloadHelper } from './no-preload-helper.ts';
import { supportedVite } from './supported-vite.ts';
import {
	buildClientInChildProcess,
	readableBuildFailure,
	clientBuildRequest,
	clientConfigDiffersMessage,
} from './separate-client-build.ts';
import { appPluginTimingsPlugin, markFrameworkPlugins } from './app-plugin-timings.ts';

export { markFrameworkPlugins } from './app-plugin-timings.ts';

export type {
	BundleGraphAdder,
	GlobalInjections,
	PreloadGraphContext,
	PreloadGraphEntries,
	PreloadGraphEntriesAdder,
	MarklessBuildMetadata,
	MarklessEnvironment,
	MarklessManifest,
	MarklessRolldownOptions,
} from '../types.ts';

export interface MarklessViteOptions extends MarklessRolldownOptions {
	clientEnvironment?: string;
	debug?: boolean;
	serverEnvironment?: string;
	/**
	 * Keep each module's compile result under Vite's `cacheDir` (`markless-compile/`), keyed by the module's
	 * source, its compile inputs and the compiler's own files, so the next build reuses it. Default `true`.
	 */
	compileCache?: boolean;
}

type MarklessOutputOptions = OutputOptions | OutputOptions[] | undefined;
type InternalMarklessRolldownOptions = MarklessRolldownOptions & {
	lastSavedText?: (file: string) => string | undefined;
	readSavedText?: (file: string) => Promise<string | undefined>;
	withFolderLists?: (context: object, file: string, text: string) => Promise<string>;
	chunkImportMap?: boolean;
	documentStylesheets?: boolean;
	emitResumeModules?: boolean;
	inlineResumerDebug?: boolean;
	prerender?: boolean;
	productionResumeModuleUrls?: Map<string, string>;
	productionPrerenderWakeModuleUrls?: Map<string, string>;
	prerenderWakeChannel?: boolean;
	publicPath?: (fileName: string) => string;
	updateDevPrerenderHashes?: (hashes: ReadonlyMap<string, string>) => void;
	joinedRepeatKeys?: boolean;
	nestedRowCollections?: boolean;
	rowPropValues?: boolean;
	relayedCallbacks?: boolean;
	rowHandles?: boolean;
	rowBehaviors?: boolean;
	freshSharedSeeds?: boolean;
	unbuiltRows?: boolean;
	armWidgets?: boolean;
	blockCancels?: boolean;
	closedRowLists?: boolean;
	widgets?: boolean;
	lateSpreads?: boolean;
	elementProperties?: boolean;
	changingProps?: ReadonlyMap<string, ChangingProps>;
	joinedKeysRebuild?: boolean;
	graphChunkEmitted?: (id: string) => void;
	buildResults?: BuildResultsFor;
	scriptRenderedExports?: ScriptRenderedExportsFor;
	serverModuleImports?: typeof serverModuleImports;
	serverReadFacts?: typeof moduleServerReads;
	childServerReads?: { readonly refused: ReadonlyArray<ChildReadRefusal> };
	callerDecided?: CallerDecided;
	finalClientBuild?: boolean;
	clientBuildRunsAgain?: () => boolean;
	sources?: ModuleSources;
};
type RolldownInputConfig = string | readonly string[] | Record<string, string> | undefined;
const ROW_SKIP_REBUILD_WARNING =
	'MARKLESS_ROW_SKIP_REBUILD_UNAVAILABLE: a @for here can change but cannot build a new row in the browser. Once a new item arrives, that list stops removing and reordering its other rows, unless a second client build adds the runtime that keeps them updating, and this build ran without the builder that runs it. Build with `vite build` (or createBuilder().buildApp()).';
const LATE_CANCEL_REBUILD_WARNING =
	'MARKLESS_BLOCK_CANCELS_REBUILD_UNAVAILABLE: a handler here cancels an event from inside an @if, a @try or a list row. In a page the browser draws itself, a press that comes right after the block opens is cancelled too late, unless a second client build adds the runtime that cancels it in time, and this build ran without the builder that runs it. Build with `vite build` (or createBuilder().buildApp()).';
const CLOSED_LIST_REBUILD_WARNING =
	'MARKLESS_CLOSED_ROW_LISTS_REBUILD_UNAVAILABLE: a @for here draws its rows with a component that has another @for inside an @if. The build goes on, but where that @if also holds a component, a row added on the page while the @if is closed shows up with buttons and inputs that do nothing. A second client build adds the runtime that prevents this, and this build ran without the builder that runs it. Build with `vite build` (or createBuilder().buildApp()).';
const WIDGETS_REBUILD_WARNING =
	'MARKLESS_WIDGETS_REBUILD_UNAVAILABLE: a component here shares its state with the parts written into it. The build goes on, but a part that an @if, a @switch or a new list row draws later may not find the component it belongs to, and then does not appear. A second client build adds the runtime that finds it, and this build ran without the builder that runs it. Build with `vite build` (or createBuilder().buildApp()).';
const LATE_SPREAD_REBUILD_WARNING =
	'MARKLESS_LATE_SPREADS_REBUILD_UNAVAILABLE: a component here hands its rest props on to a component inside an @if, a @try or a list row. The build goes on, but handlers a caller passes that way do nothing once that block opens in the browser. A second client build adds the runtime that connects them, and this build ran without the builder that runs it. Build with `vite build` (or createBuilder().buildApp()).';
const ELEMENT_PROPERTY_REBUILD_WARNING =
	'MARKLESS_ELEMENT_PROPERTIES_REBUILD_UNAVAILABLE: an element here binds a name only its property follows, such as indeterminate or muted. The build goes on, but such an element in a list row does not show a later change. A second client build adds the runtime that sets it, and this build ran without the builder that runs it. Build with `vite build` (or createBuilder().buildApp()).';
const MARKLESS_SKIP_DUPLICATE_BUILDS = Symbol('markless-skip-duplicate-builds');

export function markless(options: MarklessViteOptions = {}): Plugin[] {
	let command: 'build' | 'serve' = 'build';
	const bundleGraphAdders = new Set<BundleGraphAdder>();
	const acceptedTsrxSources = new Map<string, AcceptedTsrxSource>();
	const prerenderRecordsBySource = new Map<string, BuiltPrerenderRecords>();
	const { experimentalNativePacking: _deprecatedPacking, ...rest } = options;
	const rolldownOptions: InternalMarklessRolldownOptions = {
		...rest,
		packing: nativePackingEnabled(options),
		chunkImportMap: options.experimentalNativePacking === true,
		lastSavedText(file) {
			const accepted = acceptedTsrxSources.get(file);
			return accepted?.timestamp === undefined ? undefined : accepted.sources[0];
		},
		readSavedText: (file) => bundledFile(file, 'text'),
		withFolderLists: (context, file, text) => withFolderLists(context, file, text),
	};
	const folders = folderLists(() => sources);
	const withFolderLists = async (context: object, file: string, text: string) =>
		(await folders.lists.expand(context, file, text))?.code ?? text;
	const sources = createModuleSources(buildTextLoader, { ...folders.lists, expand: withFolderLists });
	rolldownOptions.sources = sources;
	const prerender = buildSetting('PRERENDER') === '1';
	const explicitPrerenderWake = buildSetting('PRERENDER_WAKE');
	rolldownOptions.prerender = false;
	rolldownOptions.prerenderWakeChannel = prerender
		? explicitPrerenderWake !== '0'
		: explicitPrerenderWake === '1';
	// Prerendered pages use staged wake by default. Non-prerender builds keep
	// native emission unless the channel is explicitly enabled; an explicit 0
	// remains the legacy-path comparison seam for prerender builds.
	const stagePrerenderWake = rolldownOptions.prerenderWakeChannel;
	rolldownOptions.productionResumeModuleUrls = new Map();
	rolldownOptions.productionPrerenderWakeModuleUrls = new Map();
	let prerenderEntry: string | null = null;
	let resolvedRoot = '';
	let chunkSizeWarningBytes: number | undefined;
	let clientOutDir = 'dist';
	rolldownOptions.bundleGraphAdders = bundleGraphAdders;
	const hmrOptions = {
		base: '/',
		clientEnvironment: viteEnvironmentName('client', options),
		enabled: false,
		invalidateGeneratedModules: (
			parent: string,
			environment?: MarklessEnvironment,
			nextSource?: string,
		) => marklessPlugin.api.invalidateGeneratedModules(parent, environment, nextSource),
		preflightSource: (id: string, source: string) =>
			marklessPlugin.api.preflightSourceEdit(id, source),
		texts: {
			textOf: (environment: DevEnvironment, file: string) => sources.textOf({ environment }, file),
			changed: sources.changed,
		},
		listingModules: (environment: DevEnvironment, file: string) =>
			callingModules(folders.lists, environment, file),
		invalidatePrerenderSnapshots: undefined as
			| ((renderDataIds: readonly string[]) => void)
			| undefined,
		isPage: undefined as ((moduleId: string) => boolean) | undefined,
		pageForUrl: undefined as
			| ((url: string) => string | undefined | Promise<string | undefined>)
			| undefined,
		repeatsEdit: (ctx: HotUpdateOptions) =>
			repeatsAcceptedTsrxSource(ctx, acceptedTsrxSources),
	};
	let devPrerender: ReturnType<typeof createDevPrerender> | undefined;
	let compileCache: PersistentCompileCache | undefined;
	let compileWorkers: CompileWorkerPool | undefined;
	const flushCompileCache = async () => {
		const workers = compileWorkers;
		compileWorkers = undefined;
		useCompileRunner(undefined);
		await workers?.close();
		const cache = compileCache;
		if (!cache) return;
		compileCache = undefined;
		usePersistentCompileStore(undefined);
		usePersistentStrippedCode(undefined);
		await cache.flush();
	};
	const devTags = createDevTags();
	rolldownOptions.devInjections = devTags.tags;
	const basePlugin = createMarklessRolldownPlugin({
		environment: getBuildEnvironment,
		options: rolldownOptions,
		prerenderRecordsBySource,
	}) as Plugin & {
		api: {
			declareRouteModules: MarklessRolldownPluginApi['declareRouteModules'];
			declarePackOwnership: MarklessRolldownPluginApi['declarePackOwnership'];
			invalidateGeneratedModules: typeof hmrOptions.invalidateGeneratedModules;
			preflightSourceEdit: MarklessRolldownPluginApi['preflightSourceEdit'];
			runtimeDemandMaps: MarklessRolldownPluginApi['runtimeDemandMaps'];
			clientBuildHandoff: MarklessRolldownPluginApi['clientBuildHandoff'];
			adoptClientBuildHandoff: MarklessRolldownPluginApi['adoptClientBuildHandoff'];
			runtimeDemandSources: MarklessRolldownPluginApi['runtimeDemandSources'];
			directCsrOnly: MarklessRolldownPluginApi['directCsrOnly'];
			unreachableChildren: MarklessRolldownPluginApi['unreachableChildren'];
			relinkCallerDecided: MarklessRolldownPluginApi['relinkCallerDecided'];
			refusedChildReads: MarklessRolldownPluginApi['refusedChildReads'];
			styleOrder: MarklessRolldownPluginApi['styleOrder'];
			recordLiteralComponentInstances: MarklessRolldownPluginApi['recordLiteralComponentInstances'];
		};
	};
	const packingPlugins = nativePackingEnabled(options)
		? nativePackingPlugins(
				() => resolvedRoot,
				() => basePlugin.api.runtimeDemandMaps(),
				() => basePlugin.api.runtimeDemandSources(),
				() => basePlugin.api.directCsrOnly(),
				() => chunkSizeWarningBytes,
				(files, roots, importers) =>
					basePlugin.api.unreachableChildren(files, roots, importers),
				isCSSRequest,
				(source) => basePlugin.api.styleOrder(source),
				isViteAssetModule,
			)
		: undefined;
	const packOwnership = packingPlugins?.[0]?.api;
	if (packOwnership) basePlugin.api.declarePackOwnership(packOwnership);
	const hmr = createViteHmr(hmrOptions);
	const edits = unreportedEdits(hmr.fileEdited);
	const setupAtBuildTime = buildTimeSetup(sources);
	/** Derives what the client build reads of the prerendered entry; returns that entry. */
	const prepareClientBuild = async (): Promise<string | undefined> => {
		if (!(prerender || stagePrerenderWake) || !prerenderEntry) return undefined;
		const source = resolve(resolvedRoot, prerenderEntry);
		// This may run while the client build waits for its callers; the server compile is no part of that graph.
		const serverOptions = { ...rolldownOptions, callerDecided: undefined, rootDir: resolvedRoot, dev: false };
		prerenderRecordsBySource.set(
			source,
			await deriveBuiltPrerenderRecords({
				entry: source,
				serverPlugins: [
					folders.plugin,
					createMarklessRolldownPlugin({ environment: 'server', options: serverOptions }),
				],
			}),
		);
		return source;
	};

	// A changing prop that decides an @if only the browser can render, or a child's server read that some caller breaks,
	// is settled inside the one client build. What it finds too late for that runs the client build once more.
	let brokenChildReads: ReadonlyArray<ChildReadRefusal> = [];
	rolldownOptions.clientBuildRunsAgain = () => brokenChildReads.length > 0;
	let clientLogger: ViteBuilder['config']['logger'] | undefined;
	const neededRuntimeParts = (): RuntimeParts => ({
		joinedRepeatKeys: basePlugin.api.joinedRepeatKeys(),
		nestedRowCollections: basePlugin.api.nestedRowCollections(),
		rowPropValues: basePlugin.api.rowPropValues(),
		relayedCallbacks: basePlugin.api.relayedCallbacks(),
		rowHandles: basePlugin.api.rowHandles(),
		rowBehaviors: basePlugin.api.rowBehaviors(),
		freshSharedSeeds: basePlugin.api.freshSharedSeeds(true),
		unbuiltRows: basePlugin.api.unbuiltRows(),
		armWidgets: basePlugin.api.armWidgets(true),
		blockCancels: basePlugin.api.blockCancels(),
		closedRowLists: basePlugin.api.closedRowLists(),
		widgets: basePlugin.api.widgets(),
		lateSpreads: basePlugin.api.lateSpreads(),
		elementProperties: basePlugin.api.elementProperties(),
	});
	const lateParts = lateRuntimeParts(
		neededRuntimeParts,
		(part) => rolldownOptions[part] === true,
		(busy) => basePlugin.api.relinkCallerDecided(busy, prepareClientBuild),
		(message) => clientLogger?.warn(message),
	);
	rolldownOptions.graphChunkEmitted = lateParts.expect;
	// Settled once a pass has every module: another pass replaces this one, so it writes nothing.
	let replacedPass: { readonly needed: RuntimeParts; readonly missedProps: ReturnType<typeof basePlugin.api.changingProps> } | undefined;
	const replacement = () => replacedPass;
	let firstPass = false;
	const passIsReplaced = () => {
		if (!firstPass) return brokenChildReads.length > 0;
		if (lateParts.gaveUp()) return true;
		const needed = neededRuntimeParts();
		const shipped = lateParts.plugin.api.compiled();
		const missedProps = basePlugin.api.changingProps();
		if (
			runtimePartNames.some((part) => needed[part] !== shipped[part]) ||
			missedProps.size > 0 ||
			brokenChildReads.length > 0
		)
			replacedPass = { needed, missedProps };
		return replacedPass !== undefined;
	};
	const buildDecidingClient = async (builder: ViteBuilder, client: BuildEnvironment, waitOut: boolean) => {
		clientLogger = builder.config?.logger;
		rolldownOptions.joinedKeysRebuild = true;
		rolldownOptions.childServerReads = { refused: [] };
		rolldownOptions.changingProps = undefined;
		rolldownOptions.finalClientBuild = false;
		replacedPass = undefined;
		firstPass = true;
		for (const part of runtimePartNames) rolldownOptions[part] = undefined;
		rolldownOptions.callerDecided = createCallerDecided(lateParts.begin(waitOut));
		try {
			await builder.build(client);
		} finally {
			rolldownOptions.callerDecided = undefined;
			firstPass = false;
			lateParts.end();
		}
	};
	const buildClient = async (builder: ViteBuilder, client: BuildEnvironment) => {
		await buildDecidingClient(builder, client, false);
		// Taken for failed, yet it succeeded: whatever it decided, it decided from half an app.
		if (lateParts.gaveUp()) {
			client.isBuilt = false;
			brokenChildReads = [];
			await buildDecidingClient(builder, client, true);
		}
		const replaced = replacement();
		if (!replaced) return;
		const { needed, missedProps } = replaced;
		for (const part of runtimePartNames) rolldownOptions[part] = needed[part];
		// Set even when empty: no later pass links more, so every later pass refuses what is left.
		const changingProps = mergeChangingProps(rolldownOptions.changingProps, missedProps);
		rolldownOptions.changingProps = changingProps;
		rolldownOptions.finalClientBuild = true;
		let refused = rolldownOptions.childServerReads?.refused ?? [];
		do {
			refused = mergeRefusals(refused, brokenChildReads);
			rolldownOptions.childServerReads = { refused };
			brokenChildReads = [];
			if (changingProps.size > 0) await prepareClientBuild();
			client.isBuilt = false;
			await builder.build(client);
		} while (brokenChildReads.length > 0);
	};

	const marklessPlugin = {
		...basePlugin,
		name: 'vite-plugin-markless',
		enforce: 'post',
		sharedDuringBuild: true,
		api: {
			...basePlugin.api,
			declareRouteModules: (isRoute: (moduleId: string) => boolean) => {
				basePlugin.api.declareRouteModules(isRoute);
				hmrOptions.isPage = isRoute;
			},
			declarePageForUrl: (
				pageForUrl: (url: string) => string | undefined | Promise<string | undefined>,
			) => {
				hmrOptions.pageForUrl = pageForUrl;
			},
			devFileAdded: hmr.fileAdded,
			devFileRemoved: hmr.fileRemoved,
			devRefreshEdits: edits.look,
			registerBundleGraphAdder: (adder: BundleGraphAdder) => bundleGraphAdders.add(adder),
			registerDevInjection: (injection: GlobalInjections) => devTags.register(injection),
			registerPreloadGraphEntries: (adder: PreloadGraphEntriesAdder) =>
				bundleGraphAdders.add(createPreloadGraphAdder(adder)),
			buildClientOnly: async (builder: ViteBuilder) => {
				await prepareClientBuild();
				const client = builder.environments[viteEnvironmentName('client', options)];
				if (!client) throw new Error('The reloaded config has no client environment.');
				try {
					await buildClient(builder, client);
				} catch (error) {
					await flushCompileCache().catch(() => {});
					throw error;
				}
				await flushCompileCache();
				return basePlugin.api.clientBuildHandoff();
			},
		},
		config(config, env) {
			command = env.command;
			const devEnabled = env.command === 'serve';
			// The dev server runs every call as written: an edit is served at once, never a result from before it.
			rolldownOptions.buildResults = devEnabled ? undefined : setupAtBuildTime.api.buildResultsFor;
			// A dev server's module info does not list a module's imports.
			rolldownOptions.scriptRenderedExports = devEnabled ? undefined : scriptRenderedExportsOf;
			rolldownOptions.serverModuleImports = serverModuleImports;
			rolldownOptions.serverReadFacts = moduleServerReads;
			if (devEnabled) rolldownOptions.childServerReads = { refused: [] };
			rolldownOptions.executionLog = options.executionLog ?? (devEnabled ? 'auto' : 'never');
			const debugEnabled = devEnabled || options.debug === true;
			rolldownOptions.inlineResumerDebug = debugEnabled;
			const debugDefine = JSON.stringify(debugEnabled);
			const devDefine = JSON.stringify(devEnabled);
			const consumerDebugDefine = config.define?.__MARKLESS_DEBUG_ENABLED__;
			const consumerDevDefine = config.define?.__MARKLESS_DEV_ENABLED__;
			if (
				consumerDebugDefine !== undefined &&
				consumerDebugDefine !== debugDefine &&
				consumerDebugDefine !== debugEnabled
			) {
				throw new Error(
					'MARKLESS_DEBUG_DEFINE_CONFLICT: __MARKLESS_DEBUG_ENABLED__ is controlled by markless(). Remove the consumer definition or set markless({ debug: true }).',
				);
			}
			if (
				consumerDevDefine !== undefined &&
				consumerDevDefine !== devDefine &&
				consumerDevDefine !== devEnabled
			) {
				throw new Error(
					'MARKLESS_DEV_DEFINE_CONFLICT: __MARKLESS_DEV_ENABLED__ is controlled by markless(). Remove the consumer definition.',
				);
			}
			config.define = {
				// The router turns it on, whichever of the two plugins comes first.
				__MARKLESS_PAGE_SAVES__: 'false',
				...config.define,
				__MARKLESS_DEBUG_ENABLED__: debugDefine,
				__MARKLESS_DEV_ENABLED__: devDefine,
			};
			if (!devEnabled) bundlerTimingsOffUnlessChosen(config);
			configDefaults(config, options, rolldownOptions);
			// MARKLESS_PRERENDER apps keep their entry regardless of the wake
			// channel; only the shell prerender itself stays MARKLESS_PRERENDER's.
			if (prerender || stagePrerenderWake) {
				prerenderEntry = ssrTsrxInput(config, options);
				rolldownOptions.prerender = prerender && prerenderEntry !== null;
			}
			return devEnabled ? prepareDevDependencies(config) : undefined;
		},
		async buildEnd(error) {
			if (!error && rolldownOptions.childServerReads && command === 'build' && this.environment?.config.consumer === 'client')
				brokenChildReads = await basePlugin.api.refusedChildReads(this);
			const hook = basePlugin.buildEnd;
			await (typeof hook === 'function' ? hook : hook?.handler)?.call(this, error);
			// A build Vite runs without `buildApp`, such as `build()`, never flushes the store, so it settles here.
			await compileCache?.settle();
			const rebuildMissing =
				!error && !rolldownOptions.joinedKeysRebuild && this.environment?.config.consumer === 'client';
			if (rebuildMissing && !rolldownOptions.joinedRepeatKeys && basePlugin.api.joinedRepeatKeys())
				this.error(
					'MARKLESS_JOINED_KEYS_REBUILD_UNAVAILABLE: a @for here is keyed by fields joined into a string, which needs a second client build with the key-joining runtime, and this build ran without the builder that runs it. Build with `vite build` (or createBuilder().buildApp()).',
				);
			if (
				rebuildMissing &&
				!rolldownOptions.nestedRowCollections &&
				basePlugin.api.nestedRowCollections()
			)
				this.error(
					'MARKLESS_ROW_COLLECTIONS_REBUILD_UNAVAILABLE: a @for here sits in another @for\'s rows and reads its list from an expression over them, which needs a second client build with the runtime that works such lists out, and this build ran without the builder that runs it. Build with `vite build` (or createBuilder().buildApp()).',
				);
			if (rebuildMissing && !rolldownOptions.rowPropValues && basePlugin.api.rowPropValues())
				this.error(
					'MARKLESS_ROW_PROP_VALUES_REBUILD_UNAVAILABLE: a component in a @for row here is handed a value that reads the row and page state together, which needs a second client build with the runtime that keeps such values current, and this build ran without the builder that runs it. Build with `vite build` (or createBuilder().buildApp()).',
				);
			if (rebuildMissing && !rolldownOptions.armWidgets && basePlugin.api.armWidgets())
				this.error(
					'MARKLESS_ARM_WIDGETS_REBUILD_UNAVAILABLE: an @if here that opens in the browser holds a component with shared() state, which needs a second client build with the runtime that gives each opened component its own state, and this build ran without the builder that runs it. Build with `vite build` (or createBuilder().buildApp()).',
				);
			if (rebuildMissing && !rolldownOptions.rowBehaviors && basePlugin.api.rowBehaviors())
				this.error(
					'MARKLESS_ROW_BEHAVIORS_REBUILD_UNAVAILABLE: an element in a @for row here has attach, which needs a second client build with the runtime that runs row behaviors, and this build ran without the builder that runs it. Build with `vite build` (or createBuilder().buildApp()).',
				);
			if (rebuildMissing && !rolldownOptions.blockCancels && basePlugin.api.blockCancels())
				this.warn(LATE_CANCEL_REBUILD_WARNING);
			if (rebuildMissing && !rolldownOptions.closedRowLists && basePlugin.api.closedRowLists())
				this.warn(CLOSED_LIST_REBUILD_WARNING);
			if (rebuildMissing && !rolldownOptions.lateSpreads && basePlugin.api.lateSpreads())
				this.warn(LATE_SPREAD_REBUILD_WARNING);
			if (rebuildMissing && !rolldownOptions.elementProperties && basePlugin.api.elementProperties())
				this.warn(ELEMENT_PROPERTY_REBUILD_WARNING);
			if (rebuildMissing && !rolldownOptions.unbuiltRows && basePlugin.api.unbuiltRows())
				this.warn(ROW_SKIP_REBUILD_WARNING);
			if (rebuildMissing && !rolldownOptions.widgets && basePlugin.api.widgets())
				this.warn(WIDGETS_REBUILD_WARNING);
		},
		configResolved(resolvedConfig) {
			if (options.experimentalNativePacking !== undefined)
				resolvedConfig.logger.warn(DEPRECATED_NATIVE_PACKING_WARNING);
			resolvedRoot = resolvedConfig.root;
			// Vite warns past this many kB of a chunk's code, counting a kB as 1000 bytes.
			const warningKb = (resolvedConfig.environments?.client ?? resolvedConfig).build
				?.chunkSizeWarningLimit;
			chunkSizeWarningBytes = warningKb === undefined ? undefined : warningKb * 1000;
			clientOutDir = resolvedConfig.build?.outDir ?? 'dist';
			const serve = resolvedConfig.command === 'serve';
			hmrOptions.base = resolvedConfig.base;
			hmrOptions.enabled = serve && options.hmr !== false;
			rolldownOptions.dev = serve;
			rolldownOptions.rootDir = resolvedConfig.root;
			rolldownOptions.publicPath = (fileName) => joinURL(resolvedConfig.base, fileName);
			// A hand-built config without a cacheDir would otherwise put the store in the working directory.
			if (
				!serve &&
				resolvedConfig.cacheDir &&
				options.compileCache !== false &&
				persistentCompileCacheAvailable()
			) {
				const directory = resolve(resolvedConfig.cacheDir, 'markless-compile');
				const fingerprint = compilerFingerprint();
				compileCache = createPersistentCompileCache({ directory, fingerprint });
				usePersistentCompileStore(compileCache);
				usePersistentStrippedCode(compileCache.strippedCode);
				compileWorkers = createCompileWorkerPool({
					size: buildWorkerCount(),
					store: { cache: compileCache, directory, fingerprint },
				});
			} else if (!serve)
				compileWorkers = createCompileWorkerPool({ size: buildWorkerCount() });
			if (compileWorkers) useCompileRunner(compileWorkers.run);
			if (serve) {
				devTags.registerViteTags(resolvedConfig.base);
				if (prerender && prerenderEntry) {
					devPrerender = createDevPrerender({
						base: resolvedConfig.base,
						entry: resolve(resolvedConfig.root, prerenderEntry),
						serverEnvironment: viteEnvironmentName('server', options),
						reportError: (environment, error) => hmr.reportError(environment, error),
					});
					rolldownOptions.updateDevPrerenderHashes = devPrerender.updateHashes;
					hmrOptions.invalidatePrerenderSnapshots = devPrerender.invalidate;
				}
			}
		},
		configEnvironment(name, config) {
			if (command === 'serve') {
				return undefined;
			}

			const environment = configEnvironmentKind(name, config, options);
			if (!environment) {
				return undefined;
			}

			const build = config.build ?? {};
			const rolldownOptions = build.rolldownOptions ?? {};
			const outDir = defaultOutDir(environment);
			return {
				build: {
					...build,
					...(environment === 'client'
						? { modulePreload: build.modulePreload ?? false }
						: {}),
					...(build.outDir || !outDir ? {} : { outDir }),
					rolldownOptions: {
						...rolldownOptions,
						output: withOutputDefaults(rolldownOptions.output, environment),
					},
				},
			};
		},
		buildApp: {
			order: 'pre',
			async handler(builder) {
				const clientEnvironment = viteEnvironmentName('client', options);
				try {
					const childRequest = clientBuildRequest(builder, clientEnvironment);
					const child = childRequest && (await buildClientInChildProcess(childRequest));
					if (child && 'differs' in child)
						builder.config.logger.warn(clientConfigDiffersMessage(child.differs));
					if (child && !('differs' in child)) {
						basePlugin.api.adoptClientBuildHandoff(child);
						builder.environments[clientEnvironment]!.isBuilt = true;
					} else {
						await prepareClientBuild();
						const client = builder.environments[clientEnvironment];
						if (client) await buildClient(builder, client);
					}
					await buildMarklessEnvironments(builder, options);
				} catch (error) {
					// A failed build still has compile results landing in the store; resolving first races whoever removes it.
					await flushCompileCache().catch(() => {});
					throw readableBuildFailure(error);
				}
				await flushCompileCache();
				if (prerender && prerenderEntry) {
					const source = resolve(resolvedRoot, prerenderEntry);
					const clientEnvironment =
						builder.environments[viteEnvironmentName('client', options)];
					await emitPrerenderedPage({
						root: clientEnvironment?.config.root ?? resolvedRoot,
						entry: resolve(resolvedRoot, prerenderEntry),
						outDir: clientEnvironment?.config.build?.outDir ?? clientOutDir,
						html: basePlugin.api.indexHtml() ?? '',
						resumeModuleUrl: rolldownOptions.productionResumeModuleUrls?.get(source),
						prerenderWakeModuleUrl:
							rolldownOptions.productionPrerenderWakeModuleUrls?.get(source),
						serverPlugins: [
							folders.plugin,
							createMarklessRolldownPlugin({
								environment: 'server',
								options: { ...rolldownOptions, rootDir: resolvedRoot, dev: false },
							}),
						],
					});
				}
			},
		},
		configureVitest({ defineCacheKeyGenerator }: VitestCacheKeyContext) {
			defineCacheKeyGenerator(({ id }) =>
				isCompilerStatefulModuleId(id) ? false : undefined,
			);
		},
		configureServer(server: ViteDevServer) {
			rolldownOptions.devServer = {
				transformRequest: (url, environment) =>
					transformMarklessRequest(server, url, environment, options),
				importModule: (source) =>
					serverModuleRunner(server, viteEnvironmentName('server', options)).import(
						source,
					),
				invalidateModule: (id, environment) => {
					const target = server.environments[viteEnvironmentName(environment, options)];
					const module = target?.moduleGraph?.getModuleById?.(id);
					if (!module) return false;
					target.moduleGraph.invalidateModule(module, new Set(), Date.now(), true);
					return true;
				},
			};
			hmr.configureServer(server);
			installDevRuntimeImportResolution(server, viteEnvironmentName('client', options));
			devPrerender?.configureServer(server);
		},
		transformIndexHtml(html) {
			const hmrResult = hmr.transformIndexHtml();
			const injection = executionLogActivationInjection(rolldownOptions.executionLog);
			const tags = [
				...(Array.isArray(hmrResult) ? hmrResult : []),
				...(injection
					? [
							{
								tag: injection.tag,
								injectTo: injection.location,
								attrs: injection.attributes,
								children: injection.children,
							},
						]
					: []),
			];
			if (!devPrerender) return tags.length > 0 ? tags : undefined;
			return devPrerender.renderHtml(html).then((renderedHtml) => ({
				html: renderedHtml,
				tags,
			}));
		},
		resolveId: {
			order: 'pre',
			async handler(source, importer, opts) {
				const hmrResolved = hmr.resolveId(source);
				if (hmrResolved) return hmrResolved;

				return runHook(basePlugin.resolveId, this, source, importer, opts);
			},
		},
		load(id, loadOptions) {
			return hmr.load(id) ?? runHook(basePlugin.load, this, id, loadOptions);
		},
		transform: {
			async handler(code, id, transformOptions) {
				if (
					rolldownOptions.dev === true &&
					MARKLESS_SOURCE_ID.test(id) &&
					!STRING_EXPORT_QUERY.test(id)
				) {
					const path = parsePath(id).pathname;
					const accepted = acceptedTsrxSources.get(path);
					const written = folders.lists.calls(path)
						? (this.getCombinedSourcemap().sourcesContent?.[0] ?? code)
						: code;
					if (!accepted?.sources.includes(written))
						acceptedTsrxSources.set(path, {
							sources: [...(accepted?.sources ?? []), written],
							timestamp: accepted?.timestamp,
						});
				}
				try {
					const context =
						rolldownOptions.dev === true ? withDevServerExternals(this) : this;
					return await lateParts.compile(async () =>
						runHook(basePlugin.transform, context, code, id, transformOptions),
					);
				} catch (error) {
					if (rolldownOptions.dev === true && MARKLESS_SOURCE_ID.test(id)) {
						// Only a dev environment carries the HMR channel the error client listens on.
						const environment = this.environment;
						hmr.reportError(
							environment.mode === 'dev' ? environment : undefined,
							error,
						);
					}
					throw error;
				}
			},
		},
		async hotUpdate(ctx) {
			// Watcher events for content-identical writes (e.g. editor saves without
			// changes, or delayed FSEvents for a restored file) must not invalidate
			// generated virtual modules or trigger a full reload.
			if (await repeatsAcceptedTsrxSource(ctx, acceptedTsrxSources)) {
				return [];
			}
			return hmr.hotUpdate(this.environment, ctx);
		},
	} satisfies Plugin & {
		api: MarklessVitePluginApi;
		configureVitest(context: VitestCacheKeyContext): void;
	};

	let writtenStylesheets: ChunkStylesheets = new Map();
	return markFrameworkPlugins([
		marklessPlugin,
		supportedVite(),
		sources.plugin,
		edits.plugin,
		folders.plugin,
		appPluginTimingsPlugin(),
		noPreloadHelper(),
		browserSourceMaps(),
		emptyClosedServer(),
		...fileModulesPlugins(),
		markdownValuesPlugin(),
		mixedVersionsPlugin(),
		browserNodeGuard(
			() => brokenChildReads.length > 0,
			(error) => hmr.reportError(undefined, error),
		),
		callReachResolver(),
		dependencyScan(basePlugin.api),
		lateParts.plugin,
		constantSlicesPlugin(sources),
		setupAtBuildTime,
		handlerFrames(viteEnvironmentName('client', options)),
		{
			name: 'markless:shared-render-data-reach',
			// Ahead of Vite's own resolver, which would otherwise keep the route root in the id.
			enforce: 'pre',
			resolveId: {
				filter: { id: /[?&]markless-reached-from=/ },
				async handler(source, importer) {
					const shared = sharedReachedRenderDataRequest(source);
					return shared ? await this.resolve(shared, importer, { skipSelf: true }) : null;
				},
			},
		} satisfies Plugin,
		{
			name: 'markless:stylesheet-repeats',
			apply: 'build',
			// One closure with markless:init-facade-imports and the router's calls to the base plugin.
			sharedDuringBuild: true,
			// Before any plugin reads the stylesheets, the router's inlined copies among them.
			generateBundle: {
				order: 'pre',
				handler(_options, bundle) {
					if (this.environment.config.consumer === 'client')
						writtenStylesheets = chunkStylesheets(bundle);
					dropRepeatedStylesheetRules(bundle);
				},
			},
		} satisfies Plugin,
		{
			name: 'markless:init-facade-imports',
			apply: 'build',
			// Ahead of every plugin that lists the bundle's chunks, the router's preloads among them.
			enforce: 'pre',
			sharedDuringBuild: true,
			applyToEnvironment(environment) {
				return environment.config.consumer === 'client';
			},
			generateBundle: {
				order: 'post',
				async handler(_options, bundle) {
					settleLazyStylesheets(
						bundle,
						writtenStylesheets,
						rolldownOptions.documentStylesheets === true,
					);
					await prefetchChunkDynamicImports(
						Object.values(bundle).filter(
							(output) => output.type === 'chunk' && output.code.includes('import('),
						) as Array<{ readonly fileName: string; readonly code: string }>,
					);
					collapseInitFacadeImports(bundle);
					// Held to finalize, one entry per chunk with an import() grew with page count; finalize reads its own.
					clearChunkFactCaches();
				},
			},
		} satisfies Plugin,
		...(packingPlugins
			? packingPlugins.map((plugin): Plugin => ({
					...(plugin as Plugin),
					apply: 'build' as const,
					enforce: 'post' as const,
					// A function config makes plugins per environment; only shared instances see the base plugin's state.
					sharedDuringBuild: true,
					applyToEnvironment(environment) {
						return environment.config.consumer === 'client';
					},
				}))
			: [
					{
						...(deferredRuntimePlugin(() =>
							basePlugin.api.runtimeDemandMaps(),
						) as Plugin),
						apply: 'build' as const,
						enforce: 'post' as const,
						sharedDuringBuild: true,
						applyToEnvironment(environment: { config: { consumer: string } }) {
							return environment.config.consumer === 'client';
						},
					} satisfies Plugin,
				]),
		{
			name: 'markless:replaced-client-pass',
			apply: 'build',
			enforce: 'post',
			sharedDuringBuild: true,
			applyToEnvironment: (environment) => environment.config.consumer === 'client',
			generateBundle: {
				order: 'post',
				handler(_options, bundle) {
					if (!passIsReplaced()) return;
					for (const fileName of Object.keys(bundle)) delete bundle[fileName];
				},
			},
		} satisfies Plugin,
	]);
}

async function prepareDevDependencies(config: UserConfig): Promise<void> {
	includeOptimizedDeps(config, [
		RESUME_ENTRY_SPECIFIER,
		STORAGE_FREE_RESUME_ENTRY_SPECIFIER,
		...(await runtimeFunctionSpecifiers()),
	]);
	await prepareInstalledPackages(config);
}

async function buildMarklessEnvironments(builder: ViteBuilder, options: MarklessViteOptions) {
	const environments = buildEnvironments(builder, options);
	const names = environments.map((environment) => environment.name);
	skipDuplicateBuilds(builder, names);

	for (const environment of environments) {
		if (!environment.isBuilt) {
			await builder.build(environment);
		}
	}
}

function buildEnvironments(builder: ViteBuilder, options: MarklessViteOptions) {
	const environments = new Map<string, BuildEnvironment>();
	for (const name of [
		viteEnvironmentName('client', options),
		viteEnvironmentName('server', options),
	]) {
		const environment = builder.environments[name];
		if (environment) {
			environments.set(name, environment);
		}
	}

	for (const environment of Object.values(builder.environments)) {
		if (marklessEnvironment(environment) === 'server') {
			environments.set(environment.name, environment);
		}
	}

	return [...environments.values()];
}

function skipDuplicateBuilds(builder: ViteBuilder, names: readonly string[]) {
	const guarded = builder as ViteBuilder & {
		[MARKLESS_SKIP_DUPLICATE_BUILDS]?: Set<string>;
	};

	const guardedNames = guarded[MARKLESS_SKIP_DUPLICATE_BUILDS] ?? new Set<string>();
	for (const name of names) {
		guardedNames.add(name);
	}

	if (guarded[MARKLESS_SKIP_DUPLICATE_BUILDS]) return;

	guarded[MARKLESS_SKIP_DUPLICATE_BUILDS] = guardedNames;
	const build = builder.build.bind(builder);
	builder.build = (environment: BuildEnvironment) => {
		if (guardedNames.has(environment.name) && environment.isBuilt) {
			return Promise.resolve([]);
		}
		return build(environment);
	};
}

type BundlerChecks = { checks?: { bundlerTimings?: boolean; pluginTimings?: boolean } };

// The bundler's plugin-timings notice names Markless's own callbacks, which an app author cannot act on.
function bundlerTimingsOffUnlessChosen(config: UserConfig): void {
	const build = (config.build ??= {}) as { rolldownOptions?: BundlerChecks; rollupOptions?: BundlerChecks };
	// Only an explicit `true` keeps it: a client build in its own process sees the `false` this function wrote.
	const chosen = (options: BundlerChecks | undefined) =>
		options?.checks?.bundlerTimings === true || options?.checks?.pluginTimings === true;
	if (chosen(build.rolldownOptions) || chosen(build.rollupOptions)) return;
	const off = (options: BundlerChecks) => {
		options.checks = { ...options.checks, bundlerTimings: false };
	};
	off((build.rolldownOptions ??= {}));
	const worker = (config.worker ??= {}) as { rolldownOptions?: BundlerChecks };
	off((worker.rolldownOptions ??= {}));
}

function configDefaults(
	config: UserConfig,
	options: MarklessViteOptions,
	internalOptions: InternalMarklessRolldownOptions,
) {
	// Vite builtins (dynamic-import-vars) must never parse raw .tsui: on
	// vite >= 8.1 they run before this plugin's transform (found by the
	// dashboard-migration consumer app on vite-plus 8.1.3).
	const dynamicImportVars = ((config.build ??= {}).dynamicImportVarsOptions ??= {});
	const exclude = Array.isArray(dynamicImportVars.exclude)
		? dynamicImportVars.exclude
		: dynamicImportVars.exclude
			? [dynamicImportVars.exclude]
			: [];
	// A client build in its own process resolves this config again from the inline config this hook already wrote to.
	if (!exclude.some((item) => item instanceof RegExp && item.source === MARKLESS_SOURCE_ID.source))
		dynamicImportVars.exclude = [...exclude, MARKLESS_SOURCE_ID];

	if (config.build?.lib || config.build?.ssr) {
		return;
	}

	const build = (config.build ??= {});
	const ssrSymbolInput = ssrTsrxInput(config, options);
	if (ssrSymbolInput) {
		internalOptions.emitResumeModules = true;
		const rolldownOptions = (build.rolldownOptions ??= {});
		rolldownOptions.input = withSsrSymbolInput(
			rolldownOptions.input as RolldownInputConfig,
			ssrSymbolInput,
		);
	}
	build.modulePreload ??= false;
}

function ssrTsrxInput(config: UserConfig, options: MarklessViteOptions): string | null {
	const environments = (config as { environments?: Record<string, unknown> }).environments;
	const ssr = environments?.[viteEnvironmentName('server', options)] as
		| { build?: { rolldownOptions?: { input?: unknown } } }
		| undefined;
	return firstTsrxInput(ssr?.build?.rolldownOptions?.input);
}

function firstTsrxInput(input: unknown): string | null {
	if (typeof input === 'string') {
		return MARKLESS_SOURCE_ID.test(input) ? input : null;
	}
	if (Array.isArray(input)) {
		for (const item of input) {
			const match = firstTsrxInput(item);
			if (match) return match;
		}
		return null;
	}
	if (input && typeof input === 'object') {
		for (const value of Object.values(input as Record<string, unknown>)) {
			const match = firstTsrxInput(value);
			if (match) return match;
		}
	}
	return null;
}

function withSsrSymbolInput(
	input: RolldownInputConfig,
	ssrSymbolInput: string,
): Record<string, string> {
	const symbolInput = withQuery(ssrSymbolInput, { 'markless-symbols': null });
	if (isRolldownInputRecord(input)) {
		if (Object.keys(input).some((name) => /symbol/i.test(name))) return input;
		return { ...input, symbols: symbolInput };
	}
	if (typeof input === 'string') {
		const name = input.endsWith('.html') ? 'index' : 'app';
		return input === ssrSymbolInput
			? { symbols: symbolInput }
			: { [name]: input, symbols: symbolInput };
	}
	if (Array.isArray(input)) {
		return Object.fromEntries([
			...input.map((entry, index) => [`input${index}`, entry]),
			['symbols', symbolInput],
		]);
	}
	return { symbols: symbolInput };
}

function isRolldownInputRecord(input: RolldownInputConfig): input is Record<string, string> {
	return !!input && typeof input === 'object' && !Array.isArray(input);
}

function withOutputDefaults(
	output: MarklessOutputOptions,
	environment: MarklessEnvironment,
): OutputOptions | OutputOptions[] {
	if (Array.isArray(output)) {
		return output.map((item) => outputDefaults(item, environment));
	}

	if (!output) {
		return outputDefaults({}, environment);
	}

	return outputDefaults(output, environment);
}

function defaultOutDir(environment: MarklessEnvironment) {
	if (environment === 'server') {
		return 'dist/server';
	}

	return undefined;
}

function configEnvironmentKind(
	name: string,
	config: EnvironmentOptions,
	options: MarklessViteOptions,
): MarklessEnvironment | null {
	if (config.build?.lib) {
		return null;
	}

	if (name === viteEnvironmentName('client', options)) {
		return 'client';
	}

	if (name === viteEnvironmentName('server', options)) {
		return 'server';
	}

	if (isServerViteEnvironment({ name, config })) {
		return 'server';
	}

	return null;
}

// Every source of a .tsui file a page may hold: the one the watcher last reported, then each a request compiled since.
// Vite gives every environment pass of one edit the same timestamp, so only a later edit counts as a repeat.
type AcceptedTsrxSource = { readonly sources: readonly string[]; readonly timestamp?: number };

async function repeatsAcceptedTsrxSource(
	ctx: {
		file?: string;
		type?: string;
		timestamp?: number;
		read?: () => string | Promise<string>;
	},
	acceptedSources: Map<string, AcceptedTsrxSource>,
): Promise<boolean> {
	if (!ctx.file || !MARKLESS_SOURCE_ID.test(ctx.file)) return false;
	if (ctx.type === 'delete' || typeof ctx.read !== 'function') {
		acceptedSources.delete(ctx.file);
		return false;
	}
	let source: string;
	try {
		source = await ctx.read();
	} catch {
		acceptedSources.delete(ctx.file);
		return false;
	}
	const accepted = acceptedSources.get(ctx.file);
	// An added file changes every glob listing, whatever an earlier change event already read.
	if (
		ctx.type !== 'create' &&
		accepted?.sources.length === 1 &&
		accepted.sources[0] === source &&
		accepted.timestamp !== ctx.timestamp
	)
		return true;
	for (const replaced of accepted?.sources ?? []) if (replaced !== source) forgetReplacedSource(replaced);
	acceptedSources.set(ctx.file, { sources: [source], timestamp: ctx.timestamp });
	return false;
}

function runHook(hook: unknown, context: unknown, ...args: unknown[]) {
	if (typeof hook !== 'function') {
		return null;
	}
	return hook.call(context, ...args);
}

type MarklessVitePluginApi = {
	invalidateGeneratedModules: MarklessRolldownPluginApi['invalidateGeneratedModules'];
	runtimeDemandMaps: MarklessRolldownPluginApi['runtimeDemandMaps'];
	runtimeDemandSources: MarklessRolldownPluginApi['runtimeDemandSources'];
	declareRouteModules: MarklessRolldownPluginApi['declareRouteModules'];
	recordLiteralComponentInstances: MarklessRolldownPluginApi['recordLiteralComponentInstances'];
	/** A host plugin names the root-relative page module it renders at a URL, so a dev edit reloads only the open pages it reached. */
	declarePageForUrl: (
		pageForUrl: (url: string) => string | undefined | Promise<string | undefined>,
	) => void;
	/** Handles a file the watcher has not reported, or not yet, as added; done once the next request sees it. */
	devFileAdded: (file: string) => Promise<void>;
	/** The same for a file that is gone. */
	devFileRemoved: (file: string) => Promise<void>;
	/** Refreshes every compiled file that was saved without a report. */
	devRefreshEdits: () => Promise<void>;
	registerBundleGraphAdder?: (adder: BundleGraphAdder) => void;
	registerDevInjection?: (injection: GlobalInjections) => void;
	registerPreloadGraphEntries?: (adder: PreloadGraphEntriesAdder) => void;
	/** Builds the client environment alone and gives what the later environments read; a build's child process calls it. */
	buildClientOnly?: (
		builder: ViteBuilder,
	) => Promise<ReturnType<MarklessRolldownPluginApi['clientBuildHandoff']>>;
};

function getBuildEnvironment(context: unknown): MarklessEnvironment {
	const pluginContext = context as { environment?: Environment };
	return marklessEnvironment(pluginContext.environment);
}

export type MarklessVitePlugin = ReturnType<typeof markless>[number];
