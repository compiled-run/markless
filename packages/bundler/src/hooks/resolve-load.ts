// Answers rolldown's id questions: resolves the ids Markless mints, serves the
// virtual module behind one, and re-requests through the dev server whatever the
// build state no longer holds.
import type { PluginContext } from 'rolldown';
import { markdownFileOfValue } from '@markless/compiler/source-files';
import { withQuery } from 'ufo';
import { marklessRuntimeSpecifierId } from '../build/delegate-loader.ts';
import { MARKLESS_EXECUTION_SIZES } from '../build/execution-sizes.ts';
import {
	MARKLESS_EXECUTION_LOG_MODULE_ID,
	executionLogVirtualModuleSource,
} from '../execution-log.ts';
import type { ImportedChild } from '../plugin-state.ts';
import {
	isSharedInlineSourcesModuleId,
	sharedInlineSourcesModuleSource,
} from '../shared-inline-sources.ts';
import {
	BROWSER_RUN_SITE_META,
	MARKLESS_VIRTUAL_PREFIX,
	symbolVirtualModuleSourceFile,
} from '../source-module.ts';
import { COMPILED_RECORDS_PREFIX, SHARED_RECORDS_PREFIX } from '../served-render-data.ts';
import { rewriteTemplateDynamicImports } from '../template-dynamic-imports.ts';
import { marklessVirtualModuleSourceFile } from '../transform.ts';
import type { MarklessEnvironment } from '../types.ts';
import {
	RUNTIME_FUNCTIONS_PREFIX,
	TSRX_SOURCE_FILE,
	normalizeVirtualId,
	pathname,
	resolveVirtualId,
	resolverVirtualModuleSourceFile,
	sharedReachedRenderDataRequest,
	sourceForPrerenderWakeVirtualImporter,
	sourceForResumeVirtualImporter,
	sourceForSymbolVirtualImporter,
	sourceForTriggerGroupVirtualImporter,
	virtualModuleSourceForLoad,
} from '../virtual-ids.ts';
import { awaitCallers } from './caller-decided.ts';
import { fullFormOfServed } from './render-data-forms.ts';
import type { MarklessHookContext } from './hook-context.ts';

export async function resolveIdHook(
	ctx: MarklessHookContext,
	pluginContext: PluginContext,
	source: string,
	importer: string | undefined,
) {
	const { importedChildSources } = ctx.state;
	const runtimeCatalogId = marklessRuntimeSpecifierId(source);
	if (runtimeCatalogId)
		return (
			(await optimizedRuntimeImport(pluginContext, source, runtimeCatalogId)) ?? {
				id: runtimeCatalogId,
				// As @markless/web's package.json says: its own relative imports carry that flag, and Rolldown keeps the first one it hears.
				moduleSideEffects: false,
			}
		);
	const normalized = normalizeVirtualId(source);
	if (isSharedInlineSourcesModuleId(normalized)) return { id: resolveVirtualId(normalized) };
	if (normalized === MARKLESS_EXECUTION_LOG_MODULE_ID) {
		return {
			id: resolveVirtualId(MARKLESS_EXECUTION_LOG_MODULE_ID),
			moduleSideEffects: true,
		};
	}
	// Resolving never compiles: Vite shares one pending resolve per url, and the owner's compile resolves this same id.
	const virtualModule = ctx.state.virtualModules.get(normalized);
	if (virtualModule || loadRegeneratesVirtualModule(ctx, normalized)) {
		const style =
			virtualModule?.type === 'style' ||
			normalized.startsWith(`${MARKLESS_VIRTUAL_PREFIX}style:`);
		const directQuery = style && /(?:[?&])direct(?:[=&]|$)/.test(source) ? '?direct' : '';
		return {
			id: `${resolveVirtualId(normalized)}${directQuery}`,
			moduleSideEffects: true,
		};
	}
	throwIfChildSymbolMissing(importedChildSources, normalized);

	const sharedReach = sharedReachedRenderDataRequest(source);
	if (sharedReach) return await pluginContext.resolve(sharedReach, importer, { skipSelf: true });

	// Aliases such as tsconfig paths resolve by the importer's own path, so every import resolves from the file that wrote it.
	const authoredSource =
		sourceForSymbolVirtualImporter(importer) ??
		sourceForTriggerGroupVirtualImporter(importer) ??
		sourceForResumeVirtualImporter(importer) ??
		sourceForPrerenderWakeVirtualImporter(importer);
	const markdown = markdownFileOfValue(source);
	if (markdown) {
		const from = authoredSource ?? importer;
		// Where no plugin keeps a Markdown file's values apart, the module made of the file has them.
		return (
			(await pluginContext.resolve(source, from, { skipSelf: true })) ??
			(await pluginContext.resolve(markdown, from, { skipSelf: true }))
		);
	}
	if (authoredSource && !source.startsWith('\0')) {
		return await pluginContext.resolve(source, authoredSource, { skipSelf: true });
	}

	return null;
}

type DepsOptimizerContext = {
	readonly environment?: {
		readonly depsOptimizer?: { isOptimizedDepFile(id: string): boolean };
	};
};

// The dev optimizer's resume entries carry their own copy of this module; the raw file would be a second one.
async function optimizedRuntimeImport(
	pluginContext: PluginContext,
	source: string,
	file: string,
): Promise<{ readonly id: string } | null> {
	const optimizer = (pluginContext as unknown as DepsOptimizerContext).environment?.depsOptimizer;
	if (!optimizer || !source.startsWith(RUNTIME_FUNCTIONS_PREFIX)) return null;
	const resolved = await pluginContext.resolve(source, file, { skipSelf: true });
	return resolved && optimizer.isOptimizedDepFile(resolved.id.split('?')[0]!) ? resolved : null;
}

export async function loadHook(ctx: MarklessHookContext, pluginContext: PluginContext, id: string) {
	const { internalOptions } = ctx;
	const { moduleMetadata, executionLogEstimatedSizes } = ctx.state;
	if (normalizeVirtualId(id) === MARKLESS_EXECUTION_LOG_MODULE_ID) {
		const embedsDevSizes =
			internalOptions.dev === true && ctx.getEnvironment(pluginContext) === 'client';
		return executionLogVirtualModuleSource({
			moduleSizes: embedsDevSizes ? executionLogEstimatedSizes : undefined,
			attribution: embedsDevSizes
				? ctx.attributionTables(moduleMetadata.symbolClaimMap().values())
				: undefined,
			sizesUrl:
				internalOptions.dev === true
					? undefined
					: (internalOptions.publicPath?.(MARKLESS_EXECUTION_SIZES) ??
						`/${MARKLESS_EXECUTION_SIZES}`),
		});
	}
	const normalizedId = normalizeVirtualId(id);
	const sharedInlineSources = await sharedInlineSourcesModuleSource(
		normalizedId,
		internalOptions.dev !== true && internalOptions.routeModules !== undefined
			? (internalOptions.publicPath ?? ((fileName) => `/${fileName}`))
			: undefined,
	);
	if (sharedInlineSources !== null) return sharedInlineSources;
	const resolverSource = resolverVirtualModuleSourceFile(normalizedId);
	const symbolSource = symbolVirtualModuleSourceFile(normalizedId);
	const renderDataSource =
		normalizedId.startsWith(`${MARKLESS_VIRTUAL_PREFIX}render-data:`) ||
		normalizedId.startsWith(`${MARKLESS_VIRTUAL_PREFIX}render-data-served:`) ||
		normalizedId.startsWith(SHARED_RECORDS_PREFIX) ||
		normalizedId.startsWith(COMPILED_RECORDS_PREFIX)
			? marklessVirtualModuleSourceFile(normalizedId, ctx.getRoot())
			: null;
	const ownerSource = resolverSource ?? symbolSource ?? renderDataSource;
	const payloadSource = normalizedId.startsWith(`${MARKLESS_VIRTUAL_PREFIX}payload:`)
		? marklessVirtualModuleSourceFile(normalizedId, ctx.getRoot())
		: null;
	const publishingSource = ownerSource ?? payloadSource;
	// The id resolves from its owner's first pass; only a final publication ships.
	if (publishingSource) {
		await moduleMetadata.awaitSourceClaimsPublished(
			ctx.getEnvironment(pluginContext),
			publishingSource,
		);
	}
	if (ctx.internalOptions.callerDecided)
		await awaitCallers(ctx, pluginContext, id, marklessVirtualModuleSourceFile(normalizedId, ctx.getRoot()));
	const fullForm = await fullFormOfServed(ctx, pluginContext, id, normalizedId);
	if (fullForm) return `export * from ${JSON.stringify(fullForm)};`;
	if (
		resolverSource &&
		ctx.getEnvironment(pluginContext) === 'client' &&
		internalOptions.dev !== true &&
		internalOptions.prerenderWakeChannel === true &&
		typeof pluginContext.getModuleInfo === 'function'
	) {
		const queryClaimSources = [
			withQuery(resolverSource, { 'markless-resume': null }),
			withQuery(resolverSource, { 'markless-prerender-wake': null }),
			withQuery(resolverSource, { 'markless-symbols': null }),
		];
		moduleMetadata.expectSourceSymbolClaims(
			'client',
			resolverSource,
			queryClaimSources.filter((source) => pluginContext.getModuleInfo(source) != null),
		);
		await moduleMetadata.sealSourceSymbolClaims('client', resolverSource);
	}
	const module = await virtualModuleForLoad(ctx, normalizedId, ctx.getEnvironment(pluginContext));
	if (module?.provisional === true) {
		const kind =
			module.type === 'symbol'
				? 'SYMBOL'
				: module.type === 'resolver'
					? 'RESOLVER'
					: 'RENDER_DATA';
		throw new Error(
			`MARKLESS_${kind}_UNPUBLISHED: ${module.type} ${JSON.stringify(normalizedId)} was loaded before its owner ${JSON.stringify(ownerSource)} published a final compile.`,
		);
	}
	if (module) {
		const childRead = module.childServerRead;
		const browserRuns =
			childRead &&
			typeof moduleMetadata.propFlow.childRead(childRead.source, childRead.graphNodeId, false) === 'string';
		const code = virtualModuleSourceForLoad(browserRuns ? { ...module, source: childRead.browserSource } : module, {
			dev: internalOptions.dev === true && ctx.getEnvironment(pluginContext) === 'client',
			publicPath: internalOptions.publicPath,
		});
		const authoringSource =
			ownerSource ??
			sourceForResumeVirtualImporter(normalizedId) ??
			sourceForPrerenderWakeVirtualImporter(normalizedId) ??
			sourceForTriggerGroupVirtualImporter(normalizedId);
		const root = ctx.getRoot();
		const loaded =
			authoringSource && root
				? rewriteTemplateDynamicImports(code, authoringSource, root)
				: code;
		// The map is of the module's own code; an edited import or another module's code would shift under it.
		const map = loaded === module.source ? module.map?.() : undefined;
		return module.browserRunSite || map
			? {
					code: loaded,
					...(map ? { map } : {}),
					...(module.browserRunSite ? { meta: { [BROWSER_RUN_SITE_META]: module.browserRunSite } } : {}),
				}
			: loaded;
	}
	throwIfChildSymbolMissing(ctx.state.importedChildSources, normalizedId);
	return null;
}

// In dev a load recompiles the owner of a virtual id the build state no longer holds.
function loadRegeneratesVirtualModule(ctx: MarklessHookContext, normalizedId: string): boolean {
	if (ctx.internalOptions.dev !== true) return false;
	const source = marklessVirtualModuleSourceFile(normalizedId, ctx.getRoot());
	return source !== null && TSRX_SOURCE_FILE.test(source);
}

function throwIfChildSymbolMissing(
	importedChildSources: ReadonlySet<string>,
	normalizedId: string,
) {
	const missingSymbolSource = symbolVirtualModuleSourceFile(normalizedId);
	if (missingSymbolSource && importedChildSources.has(missingSymbolSource)) {
		throw new Error(
			`MARKLESS_CHILD_SYMBOL_MISSING: Linked child ${JSON.stringify(missingSymbolSource)} does not provide requested symbol module ${JSON.stringify(normalizedId)}. Rebuild the child with the current Markless compiler and clear any stale build cache.`,
		);
	}
}

async function virtualModuleForLoad(
	ctx: MarklessHookContext,
	normalizedId: string,
	currentEnvironment: MarklessEnvironment,
) {
	const { internalOptions } = ctx;
	const { virtualModules, regeneratingVirtualModules } = ctx.state;
	if (internalOptions.dev !== true) return virtualModules.get(normalizedId);

	// The registration of the moment would serve the browser a server-flavour render-data module that Vite then caches.
	const inFlight = regeneratingVirtualModules.get(normalizedId);
	if (inFlight) await inFlight;
	const registered = virtualModules.get(normalizedId);
	const source = marklessVirtualModuleSourceFile(normalizedId, ctx.getRoot());
	const awaitsClientEmission =
		currentEnvironment === 'client' &&
		registered?.type === 'render-data' &&
		registered.canonicalRenderData !== true;
	if (registered && !awaitsClientEmission) return registered;
	if (!source || !TSRX_SOURCE_FILE.test(source) || regeneratingVirtualModules.has(normalizedId)) {
		return registered;
	}

	const regeneration = (async () => {
		// Without dropping the cached result the re-request never reaches transform.
		internalOptions.devServer?.invalidateModule?.(source, currentEnvironment);
		await internalOptions.devServer?.transformRequest(source, currentEnvironment);
	})();
	regeneratingVirtualModules.set(normalizedId, regeneration);
	try {
		await regeneration;
	} finally {
		regeneratingVirtualModules.delete(normalizedId);
	}
	return virtualModules.get(normalizedId) ?? registered;
}

export async function recoverImportedChildMetadata(
	ctx: Pick<MarklessHookContext, 'internalOptions' | 'state'>,
	child: ImportedChild,
	currentEnvironment: MarklessEnvironment,
) {
	const { devServer } = ctx.internalOptions;
	const { moduleMetadata, recoveringChildMetadata } = ctx.state;
	const { source } = child;
	const missing = () => moduleMetadata.captureMetadataForSource(source) === undefined;
	if (!TSRX_SOURCE_FILE.test(source) || !missing()) return;
	const parent = pathname(child.parent);
	const key = `${currentEnvironment}\0${source}`;
	let recovery = recoveringChildMetadata.get(key);
	// The running compile waits for this parent, so it cannot finish first.
	if (recovery && moduleMetadata.waitsOn(currentEnvironment, source, parent)) return;
	if (!recovery) {
		recovery = (async () => {
			let drops: number;
			do {
				drops = moduleMetadata.captureMetadataDrops(source);
				devServer?.invalidateModule?.(source, currentEnvironment);
				await devServer?.transformRequest(source, currentEnvironment);
				// A save during the compile drops what it recorded.
			} while (missing() && moduleMetadata.captureMetadataDrops(source) !== drops);
		})().finally(() => recoveringChildMetadata.delete(key));
		recoveringChildMetadata.set(key, recovery);
	}
	const running = recovery;
	await moduleMetadata.whileWaiting(currentEnvironment, parent, source, () => running);
}
