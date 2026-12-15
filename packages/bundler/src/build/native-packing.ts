import { gzipSync } from 'node:zlib';
import type { Plugin } from 'rolldown';
import { isAbsolute, relative } from 'pathe';
import { isStartupPack, planRoutePackGroups } from './route-pack-groups.ts';
import { isAppModule } from './byte-attribution.ts';
import { entryReachableModuleIds } from './bundle-graph.ts';
import { lazyModuleFacadesPlugin } from './lazy-module-facades.ts';
import { shortExportNamesPlugin } from './short-export-names.ts';
import { packTopLevelPlugin } from './pack-top-level.ts';
import { dynamicImportersOf, isPlannedCoLocation } from './planned-co-location.ts';
import { MARKLESS_INTERACTION_CLOSURES_ASSET } from './planned-landing.ts';
import {
	isReExportDoor,
	undemandedRuntimeModules,
	withUndemandedReExportDoors,
} from './undemanded-runtime.ts';
import {
	computeInteractionClosures,
	interactionClosuresAsset,
	type InteractionDemandSource,
	type RouteInteractionClosures,
	type UnreachableChildren,
} from './interaction-closures.ts';
import type { RuntimeDemandMapManifest } from '../types.ts';
import { MARKLESS_EXECUTION_LOG_MODULE_ID } from '../execution-log.ts';
import {
	MARKLESS_ROUTE_SOURCE_QUERY_RE,
	isClientRenderDataEntry,
	isRenderDataSourceRequest,
	isResumeSourceRequest,
	isRouteNavigationSourceRequest,
	isSymbolOnlySourceRequest,
	normalizeVirtualId,
	renderDataReachedFromQuery,
	resolverVirtualModuleSourceFile,
	sourceForSymbolVirtualImporter,
	sourceForResumeVirtualImporter,
	sourceForPrerenderWakeVirtualImporter,
	sourceForSettleVirtualImporter,
	sourceForTriggerGroupVirtualImporter,
} from '../virtual-ids.ts';
import { isServedRenderDataRequest } from '../served-render-data.ts';
import { marklessVirtualModuleSourceFile } from '../transform.ts';
import { MARKLESS_ASSETS, trackedFilesRecord, type FileModule } from './tracked-files.ts';
import { MARKLESS_PARTS } from './chunking.ts';
import {
	PARTS_META,
	isPartImport,
	partFileUses,
	partLoaders,
	partsOf,
	partsReport,
	type StepParts,
} from './parts.ts';
import { rootRelativeId } from '../module-id.ts';
import { symbolVirtualModuleSourceFile } from '../source-module.ts';

// Leading V8 compile hint: the browser compiles the whole pack while streaming it, not at first use.
export const EAGER_COMPILE_HINT = '//# allFunctionsCalledOnLoad';

type NativePackingPlugin = Pick<
	Plugin,
	| 'name'
	| 'options'
	| 'buildEnd'
	| 'outputOptions'
	| 'renderStart'
	| 'renderChunk'
	| 'renderError'
	| 'generateBundle'
	| 'onLog'
> & { readonly api?: PackOwnership };

/** The pack each module was planned into, and the routes a shared pack serves. */
export type PackOwnership = {
	readonly packOf: (moduleId: string) => string | undefined;
	readonly packRoutes: (pack: string) => ReadonlyArray<string> | undefined;
};

export function nativePackingPlugins(
	root: () => string,
	demandMaps: () => Iterable<RuntimeDemandMapManifest | undefined> = () => [],
	demandSources: () => Iterable<InteractionDemandSource> = () => [],
	directCsrOnly: () => boolean = () => false,
	maxPackBytes: () => number | undefined = () => undefined,
	unreachableChildren?: UnreachableChildren,
	// Whether a module id is a stylesheet; Vite owns that convention, so only its adapter passes it.
	isStylesheet?: (id: string) => boolean,
	styleOrder?: (source: string) => Iterable<string> | undefined,
	// The file a module stands for, when the build made it a file module (recorded on the module's meta).
	fileModuleOf?: (meta: Readonly<Record<string, unknown>> | undefined) => FileModule | undefined,
	// Whether Vite loaded the module as one of its asset types; its emitted file is found by source path at generate time.
	isViteAssetModule?: (meta: Readonly<Record<string, unknown>> | undefined) => boolean,
): NativePackingPlugin[] {
	let groups = new Map<string, string>();
	let moduleRoutes = new Map<string, ReadonlySet<string>>();
	let stylesheetModules = new Map<string, Set<string>>();
	let routeStyleOrders = new Map<string, readonly string[]>();
	let routeSets = new Map<string, ReadonlyArray<string>>();
	let eagerLazyRoutes = new Map<string, ReadonlyArray<string>>();
	let closures: RouteInteractionClosures[] | undefined;
	let fileModules = new Map<string, FileModule>();
	let viteAssetModules = new Set<string>();
	let stepParts = new Map<string, StepParts>();
	let partImports: (readonly [string, string])[] = [];
	let partitioned = false;
	let dynamicImporters = new Map<string, readonly string[]>();
	const facades = lazyModuleFacadesPlugin(
		root,
		(id) => groups.get(id),
		(pack) => routeSets.get(pack),
		(pack) => eagerLazyRoutes.get(pack),
		// A page module keeps Rolldown's namespace read: its facade chunk never collapsed, and a loader would run at landing.
		() => (partitioned ? (id) => !MARKLESS_ROUTE_SOURCE_QUERY_RE.test(id) : undefined),
	);
	return [
		{
			name: 'markless:route-packs',
			api: { packOf: (id) => groups.get(id), packRoutes: (pack) => routeSets.get(pack) },
			options(input) {
				return { ...input, preserveEntrySignatures: 'allow-extension' };
			},
			async buildEnd(error) {
				groups = new Map();
				moduleRoutes = new Map();
				routeStyleOrders = new Map();
				routeSets = new Map();
				eagerLazyRoutes = new Map();
				closures = undefined;
				fileModules = new Map();
				viteAssetModules = new Set();
				stepParts = new Map();
				partImports = [];
				partitioned = false;
				dynamicImporters = new Map();
				if (error) return;
				const modules = new Map<
					string,
					{
						dependencies: readonly string[];
						dynamicDependencies: readonly string[];
						source?: string;
						owner?: string;
						reachedFrom?: string;
						navigationOnly?: boolean;
						firstEvent?: boolean;
						handler?: boolean;
						size?: number;
						app?: boolean;
						stylesheet?: boolean;
						reExportsOnly?: boolean;
					}
				>();
				const routes = new Map<string, string[]>();
				const routeSources = new Set<string>();
				const entrySources = new Set<string>();
				const entryIds = new Set<string>();
				for (const id of entryReachableModuleIds(this)) {
					const info = this.getModuleInfo(id);
					if (!info || ('isExternal' in info && info.isExternal)) continue;
					const file = fileModuleOf?.(info.meta);
					if (file) fileModules.set(id, file);
					else if (isViteAssetModule?.(info.meta)) viteAssetModules.add(id);
					const parts = info.meta?.[PARTS_META] as StepParts | undefined;
					if (parts) stepParts.set(id, parts);
					for (const target of info.dynamicallyImportedIds)
						if (isPartImport(root(), id, target)) partImports.push([id, target]);
					const handlerSource = sourceForSymbolVirtualImporter(id);
					const eventSource =
						handlerSource ??
						sourceForResumeVirtualImporter(id) ??
						sourceForPrerenderWakeVirtualImporter(id) ??
						sourceForSettleVirtualImporter(id) ??
						sourceForTriggerGroupVirtualImporter(id);
					const source =
						eventSource ??
						resolverVirtualModuleSourceFile(normalizeVirtualId(id)) ??
						(isAbsolute(id) ? id.split('?')[0] : undefined);
					// Full render data only a client render imports is no sibling of its source: a page that runs the source's handlers never loads it.
					const clientRenderOnly =
						isRenderDataSourceRequest(id) && !isServedRenderDataRequest(id);
					modules.set(id, {
						firstEvent:
							!!eventSource ||
							!!info.isEntry ||
							isResumeSourceRequest(id) ||
							isSymbolOnlySourceRequest(id),
						handler: !!handlerSource,
						dependencies: info.importedIds,
						dynamicDependencies: info.dynamicallyImportedIds,
						source: clientRenderOnly ? undefined : source,
						owner:
							clientRenderOnly || !source
								? (source ?? marklessVirtualModuleSourceFile(id, root()) ?? undefined)
								: undefined,
						reachedFrom: renderDataReachedFromQuery(id),
						size: info.code?.length ?? 0,
						app: isAppModule(id, root()),
						stylesheet: isStylesheet?.(id) ?? false,
						reExportsOnly: isReExportDoor(info),
					});
					if (!source) continue;
					if (MARKLESS_ROUTE_SOURCE_QUERY_RE.test(id)) routeSources.add(source);
					if (info.isEntry) {
						entrySources.add(source);
						entryIds.add(id);
					}
				}
				// A direct-DOM mount never takes render()'s other paths or the runtime loaders app modules install, so
				// that framework code stays out of the startup packs and loads only if something does reach it.
				const renderFallbacks = new Set<string>();
				if (!routeSources.size && directCsrOnly()) {
					for (const entry of ['@markless/web/render', '@markless/core']) {
						const resolved = await this.resolve(entry);
						for (const target of (resolved &&
							modules.get(resolved.id)?.dynamicDependencies) ??
							[])
							renderFallbacks.add(target);
					}
					for (const module of modules.values())
						if (module.app)
							for (const target of module.dynamicDependencies)
								if (!modules.get(target)?.app) renderFallbacks.add(target);
				}
				const roots = routeSources.size ? routeSources : entrySources;
				for (const [id, module] of modules) {
					if (routeSources.size && isRouteNavigationSourceRequest(id))
						module.navigationOnly = true;
					if (!module.source || !roots.has(module.source)) continue;
					// A bare module belongs to the entry importing it, not to resume or wake entries sharing its source.
					if (
						!routeSources.size &&
						!entryIds.has(id) &&
						isAbsolute(id) &&
						!id.includes('?')
					)
						continue;
					const route = relative(root(), module.source);
					const ids = routes.get(route) ?? [];
					ids.push(id);
					routes.set(route, ids);
				}
				closures = computeInteractionClosures({
					root: root(),
					modules,
					routes,
					demand: demandSources(),
					landingArmsServed: routeSources.size > 0,
					...(unreachableChildren ? { unreachableChildren } : {}),
				});
				// Entry-rooted builds resolve symbols through their source's symbol chunk, so their first use counts as unknown.
				partitioned = routeSources.size > 0;
				const moduleCode = (id: string) => this.getModuleInfo(id)?.code ?? '';
				groups = planRoutePackGroups({
					modules,
					routes,
					compressedBytes: (ids) => gzipSync(ids.map(moduleCode).join('\n')).length,
					routeSets,
					eagerLazyRoutes,
					moduleRoutes,
					maxPackBytes: maxPackBytes(),
					...(styleOrder ? { styleOrder: buildStyleOrder(styleOrder, modules.keys()) } : {}),
					routeStyleOrders,
					pagesLoadOneRoute: routeSources.size > 0,
					closures: partitioned ? closures : [],
					undemandedDynamicTargets: withUndemandedReExportDoors(
						modules,
						new Set([
							...undemandedRuntimeModules({
								demandMaps: demandMaps(),
								moduleIds: modules.keys(),
							}),
							...renderFallbacks,
							...[...modules.keys()].filter(isClientRenderDataEntry),
						]),
					),
				});
				dynamicImporters = dynamicImportersOf(modules);
			},
			onLog(_level, log) {
				if (isPlannedCoLocation(log, (id) => groups.get(id), dynamicImporters))
					return false;
			},
			renderStart() {
				stylesheetModules = new Map();
			},
			renderChunk: {
				// After Vite's CSS plugin: a chunk's importedCss then names only the sheet built from its own style modules.
				order: 'post',
				handler(_code, chunk) {
					const sheets = (chunk as { viteMetadata?: { importedCss?: Iterable<string> } })
						.viteMetadata?.importedCss;
					if (!isStylesheet || !sheets) return null;
					const ids = chunk.moduleIds.filter(isStylesheet);
					for (const sheet of sheets) {
						const modules = stylesheetModules.get(sheet) ?? new Set();
						for (const id of ids) modules.add(id);
						stylesheetModules.set(sheet, modules);
					}
					return null;
				},
			},
			outputOptions(output) {
				if (output.format && !['es', 'esm', 'module'].includes(output.format))
					throw new Error('Markless native packing requires ES module output.');
				if (typeof output.codeSplitting === 'boolean')
					throw new Error(
						'Markless native packing requires output.codeSplitting to be an object.',
					);
				const userPostBanner = output.postBanner;
				return {
					...output,
					postBanner: async (chunk) => {
						const user =
							typeof userPostBanner === 'function'
								? await userPostBanner(chunk)
								: (userPostBanner ?? '');
						const critical = chunk.moduleIds.some((id) => {
							const group = groups.get(id);
							return group !== undefined && isStartupPack(group);
						});
						if (!critical) return user;
						return user ? `${EAGER_COMPILE_HINT}\n${user}` : EAGER_COMPILE_HINT;
					},
					strictExecutionOrder: true,
					minifyInternalExports: false,
					codeSplitting: {
						...output.codeSplitting,
						groups: [
							{
								debugName: 'markless-native-packs',
								name: (id) =>
									normalizeVirtualId(id) === MARKLESS_EXECUTION_LOG_MODULE_ID
										? null
										: (groups.get(id) ?? null),
								priority: 1000,
								includeDependenciesRecursively: false,
							},
							...(output.codeSplitting?.groups ?? []),
						],
					},
				};
			},
			async generateBundle(_output, bundle) {
				if (!closures) return;
				const moduleHashes = new Map<string, string>();
				for (const route of closures)
					for (const consumer of route.consumers)
						for (const id of consumer.modules)
							if (!moduleHashes.has(id)) moduleHashes.set(id, '');
				// An empty hash means the code was not available: a reader must treat that module as changed.
				for (const id of moduleHashes.keys()) {
					const code = this.getModuleInfo(id)?.code;
					moduleHashes.set(id, typeof code === 'string' ? await codeHash(code) : '');
				}
				const stylesheetRoutes = new Map<string, readonly string[]>();
				for (const [sheet, ids] of stylesheetModules) {
					const routes = [...ids].map((id) => moduleRoutes.get(id));
					if (routes.length === 0 || routes.some((reaching) => reaching === undefined)) continue;
					stylesheetRoutes.set(sheet, [...new Set(routes.flatMap((reaching) => [...reaching!]))]);
				}
				const sheetOf = new Map<string, string>();
				for (const [sheet, ids] of stylesheetModules) for (const id of ids) sheetOf.set(id, sheet);
				const stylesheetOrder = new Map<string, readonly string[]>();
				for (const [route, ids] of routeStyleOrders) {
					const sheets = [...new Set(ids.flatMap((id) => sheetOf.get(id) ?? []))];
					if (sheets.length > 1) stylesheetOrder.set(route, sheets);
				}
				const chunkOf = new Map<string, string[]>();
				const add = (id: string, fileName: string) =>
					chunkOf.set(id, [...(chunkOf.get(id) ?? []), fileName]);
				for (const chunk of Object.values(bundle))
					if (chunk.type === 'chunk')
						for (const id of chunk.moduleIds) add(id, chunk.fileName);
				// A module-free facade chunk is the file an import() of its module fetches first.
				for (const chunk of Object.values(bundle))
					if (chunk.type === 'chunk' && !chunk.moduleIds.length && chunk.facadeModuleId)
						add(chunk.facadeModuleId, chunk.fileName);
				const allFileModules = new Map([
					...fileModules,
					...viteFileModules(root(), viteAssetModules, bundle),
				]);
				const display = (id: string) =>
					rootRelativeId(
						symbolVirtualModuleSourceFile(normalizeVirtualId(id)) ?? normalizeVirtualId(id),
						root(),
					);
				const parts = partsOf(stepParts.values());
				const loaders = partLoaders(closures, stepParts, parts);
				const files = trackedFilesRecord({
					fileModules: allFileModules,
					closures,
					partUses: partFileUses(loaders, parts),
					display,
				});
				if (files)
					this.emitFile({
						type: 'asset',
						fileName: MARKLESS_ASSETS,
						source: JSON.stringify(files),
					});
				const report = partsReport({
					steps: stepParts,
					parts,
					loaders,
					imports: partImports,
					fileBytes: (id) => allFileModules.get(id)?.bytes,
					display,
				});
				if (report) {
					this.emitFile({
						type: 'asset',
						fileName: MARKLESS_PARTS,
						source: JSON.stringify(report, null, '\t'),
					});
					for (const part of report.parts)
						for (const wait of part.waitsOn)
							if (wait.diagnostic) this.warn(`${wait.diagnostic.code}: ${wait.diagnostic.message}`);
				}
				this.emitFile({
					type: 'asset',
					fileName: MARKLESS_INTERACTION_CLOSURES_ASSET,
					source: interactionClosuresAsset({
						root: root(),
						closures,
						packs: groups,
						partition: partitioned ? 'tiers' : 'unsplit:entry-roots',
						chunkOf,
						moduleHashes,
						stylesheetRoutes,
						stylesheetOrder,
					}),
				});
			},
		},
		facades,
		packTopLevelPlugin(),
		shortExportNamesPlugin(() => facades.api.removedChunks()),
	];
}

// Vite records the source path of each file it emits; a Vite asset module it inlined or served from public/ has none.
function viteFileModules(
	root: string,
	ids: ReadonlySet<string>,
	bundle: Record<
		string,
		{
			type: string;
			fileName: string;
			originalFileNames?: readonly string[];
			source?: string | Uint8Array;
		}
	>,
): [string, FileModule][] {
	const emitted = new Map<string, { fileName: string; bytes: number }>();
	for (const output of Object.values(bundle))
		if (output.type === 'asset')
			for (const source of output.originalFileNames ?? [])
				emitted.set(source, {
					fileName: output.fileName,
					bytes:
						typeof output.source === 'string'
							? new TextEncoder().encode(output.source).length
							: (output.source?.length ?? 0),
				});
	const files: [string, FileModule][] = [];
	for (const id of ids) {
		const source = relative(root, id.split('?')[0]!);
		const file = emitted.get(source);
		if (file) files.push([id, { source, ...file }]);
	}
	return files;
}

// A transform names its style modules by virtual id; the build graph names them with Rolldown's `\0` prefix.
function buildStyleOrder(
	styleOrder: (source: string) => Iterable<string> | undefined,
	moduleIds: Iterable<string>,
): (source: string) => Iterable<string> | undefined {
	const built = new Map<string, string>();
	for (const id of moduleIds) built.set(normalizeVirtualId(id), id);
	return (source) => {
		const ids = styleOrder(source);
		return ids && [...ids].map((id) => built.get(normalizeVirtualId(id)) ?? id);
	};
}

async function codeHash(code: string): Promise<string> {
	const digest = new Uint8Array(
		await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(code)),
	);
	return [...digest.subarray(0, 12)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
