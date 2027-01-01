import { DEVICE_TARGET_FACTS } from '@markless/compiler/native';
import type { LiteralComponentInstance } from './prop-flow.ts';
import { refusedChildReads, type ChildReadGraph } from './child-server-reads.ts';
import type { InputOptions, Plugin } from 'rolldown';
import {
	DEBUGGING_PLAYBOOK_HINT,
	clearCompileCache,
	forgetSource,
	computeExecutionAttribution,
	resetParseCache,
	type LinkedModuleChildResolution,
} from '@markless/compiler';
import { clearParsedChunkCode } from './build/chunk-ast.ts';
import { listFiles } from './build/folder-files.ts';
import { isStoredFile } from './installed-files.ts';
import { retireCompileWorkers } from './build-workers.ts';
import { clearModuleSpecifiers } from './hooks/transform-emit.ts';
import { clearFactoredRenderDataLiterals } from './render-data-literals.ts';
import { clearStrippedCode } from './transform.ts';
import {
	bundleWithBuildFacts,
	createBuildFacts,
	factsForLaterEnvironments,
	withAbsentFactsEmpty,
	writeBuildFacts,
} from './build/build-manifests.ts';
import { executionLogActivationInjection } from './execution-log.ts';
import { outputDefaults } from './build/chunking.ts';
import { nativePackingPlugins, type PackOwnership } from './build/native-packing.ts';
import { watchRenderChunkFailures } from './build/render-barrier.ts';
import {
	chunkImportMapEnabled,
	DEPRECATED_NATIVE_PACKING_WARNING,
	nativePackingEnabled,
} from './packing-option.ts';
import { createMarklessDevGraph } from './dev.ts';
import { invalidateSourceGeneratedModules, preflightSourceEdit } from './dev-invalidation.ts';
import { generateBundleHook } from './hooks/generate-bundle.ts';
import { runtimePartDefines } from './build/runtime-parts.ts';
import { machinePathLeaks, machinePathRoots } from './build/machine-paths.ts';
import {
	staleChunkNamesMessage,
	staleContentHashNames,
	unmappedChunkSpecifiers,
} from './build/content-hash-names.ts';
import type {
	Environment,
	InternalMarklessRolldownOptions,
	MarklessHookContext,
} from './hooks/hook-context.ts';
import type { LinkResolveContext } from './link-driver.ts';
import { browserImportsOf, importsNotToBundle } from './hooks/browser-imports.ts';
import { loadHook, resolveIdHook } from './hooks/resolve-load.ts';
import { refuseMissingLoad, throwMissingImports } from './hooks/missing-imports.ts';
import { resolvePageScript } from './hooks/script-rendered-exports.ts';
import { transformHook } from './hooks/transform-hook.ts';
import { fallbackImportedSource } from './link-driver.ts';
import { createModuleSources } from './module-sources.ts';
import { createPluginState } from './plugin-state.ts';
import { encodedSymbolSource } from './source-module.ts';
import { learnModuleIds, moduleIdFor } from './module-id.ts';
import { importedRouteModules } from './composed-route-modules.ts';
import type {
	ClientBuildHandoff,
	MarklessEnvironment,
	MarklessRolldownOptions,
	MarklessRolldownPluginApi,
	MarklessTransformManifest,
	RuntimeDemandMapManifest,
} from './types.ts';
import { clientSymbolEntries } from './virtual-ids.ts';
import { relinkCallerDecided } from './hooks/caller-relink.ts';
import type { BuiltPrerenderRecords } from './build/prerender.ts';

export type {
	BundleGraphAdder,
	ClientBuildHandoff,
	GlobalInjections,
	PreloadGraphContext,
	PreloadGraphEntries,
	PreloadGraphEntriesAdder,
	MarklessAsset,
	MarklessBuildMetadata,
	MarklessBundle,
	MarklessBundleGraph,
	MarklessDevServer,
	MarklessEnvironment,
	MarklessManifest,
	MarklessRolldownOptions,
	MarklessRolldownPluginApi,
	MarklessTransformManifest,
	MarklessVirtualModule,
	TransformTsrxModuleInput,
	TransformTsrxModuleResult,
} from './types.ts';

export type MarklessRolldownPlugin = Plugin & { api: MarklessRolldownPluginApi };

export const marklessClient = (options: MarklessRolldownOptions = {}) =>
	createMarklessRolldownPlugin({ environment: 'client', options });
export const marklessServer = (options: MarklessRolldownOptions = {}) =>
	createMarklessRolldownPlugin({ environment: 'server', options });
export const marklessLib = (options: MarklessRolldownOptions = {}) =>
	createMarklessRolldownPlugin({ environment: 'lib', options });

export function createMarklessRolldownPlugin(input: {
	environment: Environment;
	options?: MarklessRolldownOptions;
	prerenderRecordsBySource?: ReadonlyMap<string, BuiltPrerenderRecords>;
}): MarklessRolldownPlugin {
	const environment = input.environment;
	const internalOptions = (input.options ?? {}) as InternalMarklessRolldownOptions;
	// A build compiles for the web: `@markless/device` folds to its constants and its features are absent.
	internalOptions.deviceTargetFacts ??= DEVICE_TARGET_FACTS;
	const sources = internalOptions.sources ?? createModuleSources();
	const state = createPluginState();
	const { importedChildren, clientSymbolEntrySources } = state;
	const dev = createMarklessDevGraph();
	// Every entry is written by the link driver, so the linked-child fields are
	// present even though the shared state map is typed by its narrower shape.
	const linkedChildren = importedChildren as Map<string, LinkedModuleChildResolution>;
	let root = internalOptions.rootDir;
	const name = pluginName(environment);

	function getEnvironment(context: unknown) {
		if (typeof environment === 'function') {
			return environment(context);
		}

		return environment;
	}

	function getRoot() {
		return root ?? internalOptions.rootDir;
	}
	let declaredPacks: PackOwnership | undefined;
	const [packing, facades] =
		environment === 'client' &&
		nativePackingEnabled(internalOptions) &&
		!internalOptions.dev
			? nativePackingPlugins(
					() => getRoot() ?? '',
					runtimeDemandMaps,
					runtimeDemandSources,
					directCsrOnly,
					undefined,
					unreachableChildren,
				)
			: [];

	function unreachableChildren(
		files: ReadonlySet<string>,
		roots: ReadonlySet<string>,
		importers: ReadonlyMap<string, ReadonlySet<string>>,
	) {
		return state.moduleMetadata.propFlow.unreachableChildren(files, roots, importers);
	}

	function* runtimeDemandMaps() {
		for (const manifest of state.moduleMetadata.symbolClaimManifests())
			yield manifest.runtimeDemandMap;
	}

	// Some compiled module of this build keys a @for by fields joined into a string.
	function joinedRepeatKeys() {
		for (const manifest of state.moduleMetadata.symbolClaimManifests())
			if (manifest.runtimeDemandMap?.joinedRepeatKeys) return true;
		return false;
	}

	// Some compiled module of this build has a nested @for over an expression of its enclosing rows.
	function nestedRowCollections() {
		for (const manifest of state.moduleMetadata.symbolClaimManifests())
			if (manifest.runtimeDemandMap?.nestedRowCollections) return true;
		return false;
	}

	// Some compiled module of this build hands a component in a @for row a value that also reads page state.
	function rowPropValues() {
		for (const map of runtimeDemandMaps()) if (map?.rowPropValues) return true;
		return false;
	}

	// Some compiled module of this build hands on a callback it may not have received to a component that tells the difference.
	function relayedCallbacks() {
		for (const map of runtimeDemandMaps()) if (map?.relayedCallbacks) return true;
		return false;
	}

	// Some compiled module of this build binds an element handle in a @for row.
	function rowHandles() {
		for (const map of runtimeDemandMaps()) if (map?.rowHandles) return true;
		return false;
	}

	// Some compiled module of this build has attach on an element in a @for row.
	function rowBehaviors() {
		for (const manifest of state.moduleMetadata.symbolClaimManifests())
			if (manifest.runtimeDemandMap?.rowBehaviors) return true;
		return false;
	}

	let indexHtml: string | undefined;
	let clientBuildFacts: ReadonlyMap<string, string> = new Map();
	const handedOnFacts = new Map<string, string>();

	// Some arm of this build that the browser renders, or with `linksNext` will in the next pass, holds a component that seeds a shared() instance.
	function freshSharedSeeds(linksNext = false) {
		for (const manifest of state.moduleMetadata.symbolClaimManifests())
			if (manifest.runtimeDemandMap?.freshSharedSeeds) return true;
		return linksNext && state.moduleMetadata.propFlow.changingPropsBranches().some((branch) => branch.seedsShared);
	}

	// Some compiled module of this build has a @for that can change but ships no way to build a new row.
	function unbuiltRows() {
		for (const manifest of state.moduleMetadata.symbolClaimManifests())
			if (manifest.runtimeDemandMap?.unbuiltRows) return true;
		return false;
	}

	// Some @if of this build that the browser renders, or with `linksNext` will in the next pass, holds a component with shared() state in a component handed a value it follows.
	function armWidgets(linksNext = false) {
		const { propFlow } = state.moduleMetadata;
		for (const { source, runtimeDemandMap } of state.moduleMetadata.symbolClaimManifests())
			if (runtimeDemandMap?.armWidgets?.some((owner) => propFlow.handsFollowedProps(source.split('?')[0]!, owner))) return true;
		return linksNext && propFlow.changingPropsBranches().some((branch) => branch.rootsWidgets);
	}

	// Some compiled module of this build has a handler that cancels in an @if, a @try or a row.
	function blockCancels() {
		for (const map of runtimeDemandMaps()) if (map?.blockCancels) return true;
		return false;
	}

	// Some compiled module of this build draws rows with a component that can start with an @if closed around a list.
	function closedRowLists() {
		for (const map of runtimeDemandMaps()) if (map?.closedRowLists) return true;
		return false;
	}

	// Some compiled module of this build has a component that starts a widget.
	function widgets() {
		for (const map of runtimeDemandMaps()) if (map?.widgets) return true;
		return false;
	}

	// Some component of this build hands its rest props on into a block or a list row.
	function lateSpreads() {
		for (const map of runtimeDemandMaps()) if (map?.lateSpreads) return true;
		return false;
	}

	// Some element of this build binds a name only its property follows.
	function elementProperties() {
		for (const map of runtimeDemandMaps()) if (map?.elementProperties) return true;
		return false;
	}

	// The props some caller of this build changes that decide an @if only the browser can render, by file.
	function changingProps() {
		return state.moduleMetadata.propFlow.changingProps();
	}

	// Every compiled module of this build mounts through the direct-DOM renderer.
	function directCsrOnly() {
		let compiled = false;
		for (const manifest of state.moduleMetadata.symbolClaimManifests()) {
			if (manifest.directCsr !== true) return false;
			compiled = true;
		}
		return compiled;
	}

	// A list drawn from props that no caller of this build changes never gets a new row, so nothing plans the code that builds one.
	function plannedDemandMap(source: string, map: RuntimeDemandMapManifest | undefined) {
		const rows = map?.propDecidedRows;
		const { propFlow } = state.moduleMetadata;
		return rows?.owners.every(({ componentName, props }) =>
			propFlow.neverChanges(source.split('?')[0]!, componentName, props),
		)
			? rows.map
			: map;
	}

	function* runtimeDemandSources() {
		for (const manifest of state.moduleMetadata.symbolClaimManifests())
			yield {
				source: manifest.source,
				map: plannedDemandMap(manifest.source, manifest.runtimeDemandMap),
				...(manifest.symbolGroups
					? { symbolGroups: new Map(Object.entries(manifest.symbolGroups)) }
					: {}),
			};
	}

	// `resolveSpecifier`/`encodeSource` are the bundler's; the compiler pass owns
	// only the graph flattening.
	function attributionTables(manifests: Iterable<MarklessTransformManifest>) {
		return computeExecutionAttribution({
			moduleManifests: manifests,
			childTable: importedChildren.values(),
			root: getRoot(),
			resolveSpecifier: fallbackImportedSource,
			encodeSource: (source) => encodedSymbolSource(moduleIdFor(source, getRoot())),
		}).tables;
	}

	const context: MarklessHookContext = {
		state,
		internalOptions,
		sources,
		listFiles,
		isFile: isStoredFile,
		dev,
		environment,
		linkedChildren,
		prerenderRecordsBySource: input.prerenderRecordsBySource,
		getEnvironment,
		getRoot,
		attributionTables,
	};

	const plugin = {
		api: {
			invalidateGeneratedModules(
				parent: string,
				currentEnvironment?: MarklessEnvironment,
				nextSource?: string,
			) {
				return invalidateSourceGeneratedModules(
					context,
					parent,
					currentEnvironment,
					nextSource,
				);
			},
			preflightSourceEdit(parent: string, nextSource: string) {
				return preflightSourceEdit(context, parent, nextSource);
			},
			runtimeDemandMaps,
			runtimeDemandSources,
			directCsrOnly,
			joinedRepeatKeys,
			nestedRowCollections,
			rowPropValues,
			relayedCallbacks,
			rowHandles,
			rowBehaviors,
			freshSharedSeeds,
			unbuiltRows,
			armWidgets,
			blockCancels,
			closedRowLists,
			widgets,
			lateSpreads,
			elementProperties,
			changingProps,
			unreachableChildren,
			relinkCallerDecided: (busy: boolean, prepare: () => Promise<string | undefined>) =>
				relinkCallerDecided(context, busy, prepare),
			browserImportsOf: (
				resolveContext: LinkResolveContext,
				file: string,
				source: string,
				envDir: string | undefined,
			) => browserImportsOf(context, resolveContext, file, source, envDir),
			importsNotToBundle: (
				resolveContext: LinkResolveContext,
				file: string,
				specifiers: readonly string[],
				envDir: string | undefined,
			) => importsNotToBundle(context, resolveContext, file, specifiers, envDir),
			refusedChildReads: (graph: ChildReadGraph) =>
				refusedChildReads(graph, state.moduleMetadata.propFlow, getRoot(), true, (file) =>
					sources.textOf(graph, file),
				),
			styleOrder: (source: string) => state.styleClosures.get(source),
			recordLiteralComponentInstances: (
				source: string,
				instances: ReadonlyArray<LiteralComponentInstance>,
			) => state.moduleMetadata.propFlow.recordLiteralInstances(source, instances),
			chunkImportMap: () => chunkImportMapEnabled(internalOptions),
			enableChunkImportMap: () => {
				internalOptions.chunkImportMap = true;
			},
			deliverStylesheetsInDocuments: () => {
				internalOptions.documentStylesheets = true;
			},
			writeBuildFactsBeside: (outDir: string) => {
				internalOptions.buildFactsBeside = outDir;
			},
			declareServerOnlyProps: (
				resolve: InternalMarklessRolldownOptions['serverOnlyProps'],
			) => {
				internalOptions.serverOnlyProps = resolve;
			},
			declarePageAddressProps: (
				resolve: InternalMarklessRolldownOptions['pageAddressProps'],
			) => {
				internalOptions.pageAddressProps = resolve;
			},
			declareElementOnlyAttributes: (
				attributes: InternalMarklessRolldownOptions['elementOnlyAttributes'],
			) => {
				internalOptions.elementOnlyAttributes = attributes;
			},
			declareRouteModules: (isRoute: (moduleId: string) => boolean) => {
				internalOptions.routeModules = isRoute;
			},
			declareTitledDocumentPages: (isTitled: (moduleId: string) => boolean) => {
				internalOptions.titledDocumentPages = isTitled;
			},
			declarePackOwnership: (packs: PackOwnership) => {
				declaredPacks = packs;
			},
			indexHtml: () => indexHtml,
			clientBuildFact: (file: string) => clientBuildFacts.get(file) ?? handedOnFacts.get(file),
			handOnClientBuildFact: (file: string, source: string) => {
				handedOnFacts.set(file, source);
			},
			clientBuildHandoff: () => ({
				buildFacts: [...factsForLaterEnvironments(clientBuildFacts), ...handedOnFacts],
				resumeModuleUrls: [...(internalOptions.productionResumeModuleUrls ?? [])],
				prerenderWakeModuleUrls: [
					...(internalOptions.productionPrerenderWakeModuleUrls ?? []),
				],
				settleModuleUrls: [...(internalOptions.productionSettleModuleUrls ?? [])],
				prerenderWakeCapabilities: [...state.prerenderWakeCapabilities],
				styleClosures: [...state.styleClosures].map(([source, ids]) => [source, [...ids]]),
				...(internalOptions.joinedKeysRebuild && { changingProps: [...(internalOptions.changingProps ?? [])] }),
				printedWarnings: state.compilerWarnings.printed(),
				...(indexHtml === undefined ? {} : { indexHtml }),
			}),
			adoptClientBuildHandoff: (handoff: ClientBuildHandoff) => {
				clientBuildFacts = new Map(handoff.buildFacts);
				indexHtml = handoff.indexHtml;
				const fill = (
					target: Map<string, string> | undefined,
					rows: ClientBuildHandoff['resumeModuleUrls'],
				) => {
					const map = target ?? new Map<string, string>();
					for (const [source, url] of rows) map.set(source, url);
					return map;
				};
				internalOptions.productionResumeModuleUrls = fill(
					internalOptions.productionResumeModuleUrls,
					handoff.resumeModuleUrls,
				);
				internalOptions.productionPrerenderWakeModuleUrls = fill(
					internalOptions.productionPrerenderWakeModuleUrls,
					handoff.prerenderWakeModuleUrls,
				);
				internalOptions.productionSettleModuleUrls = fill(
					internalOptions.productionSettleModuleUrls,
					handoff.settleModuleUrls,
				);
				for (const [source, capable] of handoff.prerenderWakeCapabilities)
					state.prerenderWakeCapabilities.set(source, capable);
				for (const [source, ids] of handoff.styleClosures)
					state.styleClosures.set(source, new Set(ids));
				// The server's records must say which arms the client renders in the browser.
				if (handoff.changingProps)
					internalOptions.changingProps = new Map(handoff.changingProps);
				state.compilerWarnings.adopt(handoff.printedWarnings);
			},
		},
		name,
		options(input: InputOptions) {
			if (facades) watchRenderChunkFailures(input.plugins);
			const currentEnvironment = getEnvironment(this);
			if (currentEnvironment === 'lib') return input;
			const asked = input.experimental?.attachDebugInfo;
			if (internalOptions.dev !== true && asked !== undefined && asked !== 'none')
				this.warn?.(
					`experimental.attachDebugInfo: '${asked}' is ignored in production builds: its region comments name modules by id, and Markless's generated module ids carry this checkout's source paths.`,
				);
			const defined: InputOptions = {
				...input,
				transform: {
					...input.transform,
					define: {
						...input.transform?.define,
						// Dev and the server serve one runtime for every page they may meet, so they always carry every part.
						...runtimePartDefines(
							(part) =>
								internalOptions.dev === true ||
								getEnvironment(this) !== 'client' ||
								internalOptions[part] === true,
						),
					},
				},
			};
			const withoutRegions: InputOptions =
				internalOptions.dev === true
					? defined
					: {
							...defined,
							experimental: { ...defined.experimental, attachDebugInfo: 'none' },
						};
			const withoutChunkFolding: InputOptions = {
				...withoutRegions,
				experimental: {
					...withoutRegions.experimental,
					chunkOptimization: { mergeCommonChunks: true, avoidRedundantChunkLoads: false },
				},
			};
			if (currentEnvironment !== 'client') {
				// That pass spares a browser a second download. On a server it saves nothing, and it warns that the runtime's
				// re-exports leave it nothing to fold.
				return internalOptions.dev === true ? withoutRegions : withoutChunkFolding;
			}

			return {
				// Packs decide what loads together. The pass gives up with a warning when two of them import each other, and
				// changes no byte of a packed build otherwise; facade merging stays on.
				...(packing || declaredPacks ? withoutChunkFolding : withoutRegions),
				preserveEntrySignatures: packing
					? 'allow-extension'
					: (input.preserveEntrySignatures ?? 'allow-extension'),
			};
		},
		async buildStart(input) {
			if (internalOptions.experimentalNativePacking !== undefined)
				this.warn(DEPRECATED_NATIVE_PACKING_WARNING);
			if (!root) {
				root = internalOptions.rootDir ?? input.cwd;
			}
			state.reset();
			sources.forget(this);
			// A dev server starts from no files.
			state.scripts.entries = Object.values(input.input ?? {});
			dev.reset();
			clearParsedChunkCode();

			const currentRoot = getRoot();
			if (getEnvironment(this) === 'client') {
				clientBuildFacts = new Map();
				handedOnFacts.clear();
				for (const source of clientSymbolEntries(input.input, currentRoot)) {
					clientSymbolEntrySources.add(source);
				}
			}
			if (currentRoot)
				await learnModuleIds(
					currentRoot,
					async (file) =>
						(await this.resolve(file, undefined, { skipSelf: true }).catch(() => null))?.id,
					(file) => sources.textOf(this, file),
				);
			const isRoute = internalOptions.routeModules;
			// Dev and build decide which pages only the router renders from the same importer scan, so both reach one verdict.
			if (isRoute && currentRoot) {
				const imported = await importedRouteModules({
					root: currentRoot,
					isRoute: (file) => isRoute(moduleIdFor(file, currentRoot)),
					resolve: async (specifier, importer) =>
						(
							await this.resolve(specifier, importer, { skipSelf: true }).catch(
								() => null,
							)
						)?.id,
				});
				const importedIds = new Set(
					[...imported].map((file) => moduleIdFor(file, currentRoot)),
				);
				internalOptions.unimportedRouteModule = (moduleId) =>
					isRoute(moduleId) && !importedIds.has(moduleId);
			} else internalOptions.unimportedRouteModule = undefined;
		},
		async buildEnd(error) {
			state.compilerWarnings.flush(this);
			const hook = packing?.buildEnd;
			await (typeof hook === 'function' ? hook : hook?.handler)?.call(this, error);
			// Kept only to reuse a compile within the module graph; render and later environments never read it.
			if (internalOptions.dev !== true) {
				state.linkedTransformCache.clear();
				internalOptions.callerDecided?.compiles.clear();
				sources.forget(this);
				releaseTransformMemos();
				await retireCompileWorkers();
			}
		},
		renderStart: facades?.renderStart,
		renderChunk: facades?.renderChunk,
		renderError: facades?.renderError,
		outputOptions(output) {
			const defaults = outputDefaults(output, getEnvironment(this));
			const hook = packing?.outputOptions;
			const handler = typeof hook === 'function' ? hook : hook?.handler;
			return handler?.call(this, defaults) ?? defaults;
		},
		async resolveId(source, importer) {
			return (
				(await resolvePageScript(this, source, importer, state.scripts)) ??
				(await resolveIdHook(context, this, source, importer))
			);
		},
		async load(id) {
			return (await loadHook(context, this, id)) ?? refuseMissingLoad(id, isStoredFile);
		},
		async transform(code, id) {
			return await transformHook(context, this, code, id);
		},
		generateBundle: {
			order: 'post',
			async handler(output, bundle, isWrite) {
				const hook = facades?.generateBundle;
				const handler = typeof hook === 'function' ? hook : hook?.handler;
				await handler?.call(this, output, bundle, isWrite);
				// A build that writes nothing hands its caller the facts in the bundle.
				const facts =
					isWrite && getEnvironment(this) === 'client'
						? createBuildFacts({
								executionLogActive:
									executionLogActivationInjection(internalOptions.executionLog) !==
									null,
							})
						: undefined;
				await generateBundleHook(
					context,
					this,
					bundle,
					{ hashCharacters: output.hashCharacters, assetFileNames: output.assetFileNames },
					packing?.api ?? declaredPacks,
					(asset) => {
						if (facts?.keep(asset) ?? true) this.emitFile(asset);
					},
				);
				if (facts) {
					facts.takeFrom(bundle);
					clientBuildFacts = facts.sources;
				}
				// Each cached tree holds its parser's native buffer; a large site's chunks outgrew the heap held together.
				clearParsedChunkCode();
			},
		},
		async writeBundle(output, bundle) {
			if (getEnvironment(this) !== 'client') return;
			if (internalOptions.clientBuildRunsAgain?.()) return;
			const page = bundle['index.html'];
			indexHtml = page?.type === 'asset' ? String(page.source) : undefined;
			const complete = bundleWithBuildFacts(bundle, clientBuildFacts);
			const root = getRoot();
			const leaks = root
				? machinePathLeaks(complete,machinePathRoots(root), this.getModuleIds())
				: [];
			if (leaks.length > 0)
				this.error(
					`Markless client output spells this machine's checkout path, so it would differ between machines: ${leaks.join(', ')}. Every id written into client output must be root-relative (moduleIdFor / rootRelativeId).`,
				);
			const stale = await staleContentHashNames(bundle, {
				hashCharacters: output.hashCharacters,
				assetFileNames: output.assetFileNames,
			});
			if (stale.length > 0) this.error(staleChunkNamesMessage(stale));
			const unmapped = unmappedChunkSpecifiers(complete);
			if (unmapped.length > 0)
				this.error(
					`Markless emitted chunks that import specifiers its import map does not resolve to an emitted chunk: ${unmapped.join(', ')}. A plugin changed chunk code or file names after the Markless finalize pass. ${DEBUGGING_PLAYBOOK_HINT}`,
				);
			if (output.dir) {
				await writeBuildFacts(
					internalOptions.buildFactsBeside ?? output.dir,
					withAbsentFactsEmpty(clientBuildFacts),
				);
			}
			clientBuildFacts = factsForLaterEnvironments(clientBuildFacts);
		},
	} satisfies Plugin & { api: MarklessRolldownPluginApi };

	return plugin;
}

// Memos that spare repeat work while a module graph is built; rendering chunks reads none of them, and a later
// environment's compiles come back from the persistent compile store.
function releaseTransformMemos(): void {
	clearCompileCache();
	resetParseCache();
	clearEmittedCodeMemos();
}

function clearEmittedCodeMemos(): void {
	clearStrippedCode();
	clearModuleSpecifiers();
	clearFactoredRenderDataLiterals();
}

/** A dev session outlives every version of a file, so each save drops what was remembered about the one it replaced. */
export function forgetReplacedSource(source: string): void {
	forgetSource(source);
	clearEmittedCodeMemos();
}

function pluginName(environment: Environment) {
	if (typeof environment === 'function') {
		return 'markless:rolldown';
	}

	return `markless:rolldown:${environment}`;
}

export {
	MARKLESS_BUILD_METADATA_FILES,
	MARKLESS_COMPILED_RECORDS,
	MARKLESS_BUNDLE_GRAPH,
	MARKLESS_BUILD_PREFIX,
	MARKLESS_PUBLIC_BUILD_METADATA_FILES,
	outputDefaults,
} from './build/chunking.ts';
export { createBuildMetadata } from './build/build-metadata.ts';
export { convertManifestToBundleGraph, createPreloadGraphAdder } from './build/bundle-graph.ts';
export { collectHeadLinkInjections } from './build/head-links.ts';
export {
	marklessBuildManifestDir,
	marklessBuildManifestPath,
	marklessImportMapPath,
	writeBuildFacts,
} from './build/build-manifests.ts';
/** The missing-import check for a plugin that compiles its own kind of page. */
export const refuseMissingImports = (
	importer: Omit<Parameters<typeof throwMissingImports>[0], 'listFiles' | 'isFile'>,
): Promise<void> =>
	throwMissingImports({
		...importer,
		listFiles,
		isFile: isStoredFile,
	});
export { browserGlobalInFile } from './browser-global.ts';
export { bundledFile } from './bundled-file.ts';
export { listFiles, readTextFiles, writeFiles } from './build/folder-files.ts';
export { browserExternalId } from './vite/browser-node-guard.ts';
export {
	MARKLESS_CHUNK_SPECIFIER_PREFIX,
	MARKLESS_IMPORT_MAP_ASSET,
	importMapScript,
	insertImportMapScript,
} from './build/content-hash-names.ts';
export {
	MARKLESS_VIRTUAL_PREFIX,
	prerenderWakeVirtualModuleId,
	resumeVirtualModuleId,
	throwIfBlocked,
	transformTsrxModule,
} from './transform.ts';
