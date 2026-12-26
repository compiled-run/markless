// Records what a transform produced in the build state and returns the module
// the request asked for.
import {
	type LinkedModuleChildResolution,
	linkedRouteArtifactRegistration,
	planRenderDataModule,
	parseJavaScriptModule,
	renderDataClaimManifest,
} from '@markless/compiler';
import { parseSync } from 'rolldown/utils';
import { invalidateAllGeneratedModules } from '../dev-invalidation.ts';
import {
	delegateLoadOptions,
	linkedInterfaces,
	materializeDelegateChildren,
	moduleLinkArtifact,
	publishModuleLinkArtifact,
	warnDelegateImportFailures,
} from '../link-driver.ts';
import { nativePackingEnabled } from '../packing-option.ts';
import { behaviorsLoader, lateCancelInstall } from '../source-module.ts';
import { isServedRenderDataRequest } from '../served-render-data.ts';
import { registerRenderDataStyles, registerTransformArtifacts } from '../plugin-state.ts';
import type { TransformTsrxModuleInput, TransformTsrxModuleResult } from '../types.ts';
import {
	clientRouteArtifactReference,
	clientRouteLoadsFromServer,
	isClientPrimarySourceRequest,
	isBehaviorsSourceRequest,
	isResumeSourceRequest,
	renderDataReachedFromQuery,
	resolveVirtualId,
} from '../virtual-ids.ts';
import type { TransformPluginContext } from 'rolldown';
import type { CompiledRequest } from './caller-decided.ts';
import type { MarklessHookContext } from './hook-context.ts';
import { sourceBarrelComponents, type LinkedTransformChildren } from './transform-link.ts';
import { type TransformRequest, tracksSourcePublication } from './transform-request.ts';

// A route artifact never ships its own module: the client imports the reference
// the router resolves, so this request stops at registration.
export async function emitClientRouteArtifact(
	request: TransformRequest,
	transformed: TransformTsrxModuleResult,
) {
	const { ctx, pluginContext, source } = request;
	const { clientRouteArtifactMaterializations } = ctx.state;
	const barrelComponents = await sourceBarrelComponents(request, transformed);
	const delegates = await materializeDelegateChildren(
		pluginContext,
		source,
		transformed.artifactChildren,
		{ ...delegateLoadOptions(ctx, pluginContext), interfaces: barrelComponents.interfaces },
	);
	warnDelegateImportFailures(pluginContext, delegates);
	const artifactChildMaterializations = delegates.materializations;
	if (Object.keys(artifactChildMaterializations).length > 0) {
		clientRouteArtifactMaterializations.set(source, artifactChildMaterializations);
	}
	registerClientRouteArtifactSource(ctx, source);
	return {
		code:
			transformed.drawnInBrowser === false
				? clientRouteLoadsFromServer()
				: clientRouteArtifactReference(source),
		map: null,
	};
}

// Register the first-pass artifact before loading children so the existing
// cross-module registry can validate both sides of the composition edge.
export function registerFirstPassArtifacts(
	request: TransformRequest,
	transformed: TransformTsrxModuleResult,
) {
	const { ctx, source, currentEnvironment, renderDataRequest, plan } = request;
	const { internalOptions, dev, state } = ctx;
	const { moduleMetadata } = state;
	const moduleLinkArtifacts = state.moduleLinkArtifacts(currentEnvironment);
	const { cacheKey, manifestSource } = plan;
	if (!renderDataRequest) {
		registerTransformArtifacts(state, {
			owner: cacheKey,
			root: ctx.getRoot(),
			source,
			manifestSource,
			result: transformed,
			dev,
			environment: currentEnvironment,
			finalPublication: false,
			tracksSourceClaimPublication: false,
			devServer: internalOptions.dev === true,
			request: request.id,
			updateDevPrerenderHashes: internalOptions.updateDevPrerenderHashes,
		});
	} else {
		moduleMetadata.recordCaptureMetadata(source, transformed.manifest, { provisional: true });
		moduleMetadata.recordSymbolClaims(
			manifestSource,
			renderDataClaimManifest(transformed.manifest, manifestSource),
		);
		publishModuleLinkArtifact(moduleLinkArtifacts, source, moduleLinkArtifact(transformed), {
			provisionalUntil: request.id,
			dev: internalOptions.dev === true,
		});
	}
}

export function registerFinalTransformArtifacts(
	request: TransformRequest,
	transformed: TransformTsrxModuleResult,
) {
	const { ctx, source, currentEnvironment, renderDataRequest, plan } = request;
	const { internalOptions, dev, state } = ctx;
	const { moduleMetadata } = state;
	const { cacheKey, manifestSource } = plan;
	if (!renderDataRequest)
		registerTransformArtifacts(state, {
			owner: cacheKey,
			root: ctx.getRoot(),
			source,
			manifestSource,
			result: transformed,
			dev,
			environment: currentEnvironment,
			finalPublication: true,
			tracksSourceClaimPublication: tracksSourcePublication(request),
			replaceOwnedArtifacts: true,
			devServer: internalOptions.dev === true,
			updateDevPrerenderHashes: internalOptions.updateDevPrerenderHashes,
		});
	else {
		moduleMetadata.recordCaptureMetadata(source, transformed.manifest);
		moduleMetadata.recordSymbolClaims(
			manifestSource,
			renderDataClaimManifest(transformed.manifest, manifestSource),
		);
		state.moduleLinkArtifacts(currentEnvironment).set(source, moduleLinkArtifact(transformed));
	}
}

export function recordLinkedTransform(
	request: TransformRequest,
	transformed: TransformTsrxModuleResult,
	linkedTransformInput: TransformTsrxModuleInput,
	linked: LinkedTransformChildren,
) {
	const { ctx, code, source, plan, currentEnvironment } = request;
	const { linkedTransformCache } = ctx.state;
	const moduleLinkArtifacts = ctx.state.moduleLinkArtifacts(currentEnvironment);
	const { cacheKey, manifestSource } = plan;
	const { resolvedInterfaceImports, resolvedChildren, linkedChildHasBrowserTriggers } = linked;
	linkedTransformCache.set(cacheKey, {
		source,
		manifestSource,
		code,
		importedInterfaceHashes: linkedInterfaces(resolvedInterfaceImports, moduleLinkArtifacts)
			.signature,
		importedSymbolClaims: linkedInterfaces(
			resolvedInterfaceImports,
			moduleLinkArtifacts,
			linked.importedClaims,
		).claimSignature,
		input: linkedTransformInput,
		result: transformed,
		linkedChildHasBrowserTriggers,
		resolvedChildren,
		linkedStyleModuleIds: linkedTransformInput.linkedStyleModuleIds ?? [],
	});
}

export async function emitTransformResult(
	request: TransformRequest,
	transformed: TransformTsrxModuleResult,
	resolvedChildren: ReadonlyArray<LinkedModuleChildResolution>,
	/** Filled with the generated modules this result adds to the graph as chunks. */
	chunks: Array<TransformTsrxModuleResult['virtualModules'][number]>,
) {
	const {
		ctx,
		id,
		source,
		currentEnvironment,
		renderDataRequest,
		prerenderWakeRequest,
		plan,
	} = request;
	const { internalOptions, dev, state } = ctx;
	const {
		virtualModules,
		clientSymbolEntrySources,
		importedChildSources,
		transformedClientPrimarySources,
	} = state;
	const { cacheKey, manifestSource } = plan;
	if (currentEnvironment === 'client' && isClientPrimarySourceRequest(id)) {
		transformedClientPrimarySources.add(source);
	}
	if (currentEnvironment === 'client' && renderDataRequest) {
		const servedRequest = isServedRenderDataRequest(id);
		const renderDataModule = transformed.virtualModules.find(
			(module) => module.type === (servedRequest ? 'render-data-served' : 'render-data'),
		);
		if (renderDataModule) {
			const nativeModules = renderDataNativeDependencies(
				transformed,
				renderDataModule.source,
			);
			if (nativeModules.length > 0)
				registerTransformArtifacts(state, {
					owner: cacheKey,
					root: ctx.getRoot(),
					source,
					manifestSource,
					result: { ...transformed, virtualModules: nativeModules },
					dev,
					environment: currentEnvironment,
					finalPublication: true,
					recordSymbolClaims: false,
					tracksSourceClaimPublication: false,
				});
			const styleModules = transformed.virtualModules.filter(
				(module) => module.type === 'style',
			);
			registerRenderDataStyles(state, {
				owner: cacheKey,
				source,
				modules: styleModules,
				dev,
			});
			const renderData = planRenderDataModule({
				source,
				emittedModule: manifestSource,
				moduleSource: renderDataModule.source,
				styleModules: styleModules.map((module) => module.id),
				manifest: transformed.manifest,
				linkedModules: virtualModules.keys(),
			});
			throwIfRenderDataUnlinked(renderData);
			const styleImports = [...transformed.stylesheetImports, ...renderData.styleModules].map(
				(styleModule) => `import ${JSON.stringify(styleModule)};`,
			);
			if (sharesCanonicalRenderData(request, renderDataModule)) {
				registerTransformArtifacts(state, {
					owner: cacheKey,
					root: ctx.getRoot(),
					source,
					manifestSource,
					result: { ...transformed, virtualModules: [renderDataModule] },
					dev,
					environment: currentEnvironment,
					finalPublication: true,
					recordSymbolClaims: false,
					tracksSourceClaimPublication: false,
				});
				return {
					code: [
						...styleImports,
						`export * from ${JSON.stringify(renderDataModule.id)};`,
					].join('\n'),
					map: null,
				};
			}
			return { code: [...styleImports, renderDataModule.source].join('\n'), map: null };
		}
	}
	for (const child of resolvedChildren) {
		dev.record(
			child.source,
			[transformed.manifest.resolver.virtualModuleId],
			currentEnvironment,
		);
	}
	// In the cascade order the source's imports run: each import in source order, then the module's own <style>.
	const childClosure = (child: LinkedModuleChildResolution) => [
		...(state.styleClosures.get(child.source) ?? []),
	];
	state.styleClosures.set(
		source,
		new Set([
			...(transformed.importOrder ?? []).flatMap((entry) =>
				'stylesheet' in entry
					? [entry.stylesheet]
					: resolvedChildren
							.filter((child) => child.specifier === entry.specifier)
							.flatMap(childClosure),
			),
			...transformed.stylesheetImports,
			...resolvedChildren.flatMap(childClosure),
			...transformed.virtualModules.flatMap((module) =>
				module.type === 'style' ? [module.id] : [],
			),
		]),
	);
	if (currentEnvironment === 'client' && isBehaviorsSourceRequest(id))
		return { code: behaviorsLoaderModule(transformed), map: null };
	if (currentEnvironment === 'client' && isResumeSourceRequest(id)) {
		const resumeModule = transformed.virtualModules.find((module) => module.type === 'resume');
		if (resumeModule) return { code: resumeModule.source, map: null };
	}
	if (currentEnvironment === 'client' && prerenderWakeRequest) {
		const wakeModule = transformed.virtualModules.find(
			(module) => module.type === 'prerender-wake',
		);
		return wakeModule
			? {
					code: `export { resumeContainerEvent } from ${JSON.stringify(wakeModule.id)};`,
					map: null,
				}
			: {
					code: [
						'export async function resumeContainerEvent() {',
						"\tthrow new Error('MARKLESS_PRERENDER_WAKE_ROUTE_INELIGIBLE');",
						'}',
					].join('\n'),
					map: null,
				};
	}

	if (currentEnvironment === 'client' && !internalOptions.dev) {
		// A bundled symbol reaches the graph through its bundle's chunk root; emitting
		// it as its own entry too would restore the per-symbol chunk it replaces.
		const bundledSymbolModuleIds = new Set(
			transformed.virtualModules.flatMap((item) =>
				item.type === 'symbol-bundle' ? [...(item.bundledSymbolModuleIds ?? [])] : [],
			),
		);
		chunks.push(...transformed.virtualModules.filter((item) => {
			if (
				nativePackingEnabled(internalOptions) &&
				(item.type === 'symbol' ||
					item.type === 'symbol-bundle' ||
					item.type === 'resolver')
			)
				return false;
			if (item.type === 'symbol') return !bundledSymbolModuleIds.has(item.id);
			if (item.type === 'symbol-bundle') return true;
			if (item.type === 'trigger-group') return true;
			if (item.type === 'settle') return clientSymbolEntrySources.has(source);
			if (item.type === 'resolver') {
				return (
					(importedChildSources.has(source) ||
						(transformed.manifest.captureMetadata?.boundResolverRows?.length ?? 0) >
							0)
				);
			}
			return (
				(item.type === 'resume' || item.type === 'prerender-wake') &&
				internalOptions.emitResumeModules === true &&
				clientSymbolEntrySources.has(source)
			);
		}));
	}

	return transformed;
}

export function emitChunks(
	{ state, internalOptions }: MarklessHookContext,
	pluginContext: TransformPluginContext,
	source: string,
	chunks: CompiledRequest['chunks'],
): void {
	for (const { id, type } of chunks) {
		if (type === 'resolver') {
			if (state.emittedClientResolverSources.has(source)) continue;
			state.emittedClientResolverSources.add(source);
		}
		pluginContext.emitFile({
			type: 'chunk',
			id,
			preserveSignature: nativePackingEnabled(internalOptions) ? 'allow-extension' : 'strict',
		});
		internalOptions.graphChunkEmitted?.(resolveVirtualId(id));
	}
}

// An unmaterialized render-data request is its source's canonical render-data module under a
// second name; re-exporting it keeps a page that loads both from shipping the data twice.
function sharesCanonicalRenderData(
	request: TransformRequest,
	renderDataModule: TransformTsrxModuleResult['virtualModules'][number],
): boolean {
	if (request.ctx.internalOptions.dev === true || request.materializedRenderDataReach)
		return false;
	if (renderDataReachedFromQuery(request.id) !== undefined) return false;
	if (
		(renderDataModule.type !== 'render-data' &&
			renderDataModule.type !== 'render-data-served') ||
		renderDataModule.canonicalRenderData !== true
	)
		return false;
	const registered = request.ctx.state.virtualModules.get(renderDataModule.id);
	return (
		registered?.canonicalRenderData !== true ||
		registered.provisional === true ||
		registered.source === renderDataModule.source
	);
}

// Applies the `claim-manifest` route-artifact verdict: the pass decides whether
// a source may still take ownership, the plugin performs the invalidation.
function registerClientRouteArtifactSource(ctx: TransformRequest['ctx'], source: string): void {
	const { internalOptions } = ctx;
	const { clientRouteArtifactSources, transformedClientPrimarySources } = ctx.state;
	const registration = linkedRouteArtifactRegistration({
		source,
		registered: clientRouteArtifactSources.has(source),
		primaryTransformed: transformedClientPrimarySources.has(source),
		dev: internalOptions.dev === true,
	});
	if (registration.action === 'already-registered') return;
	if (registration.action === 'late') throw new Error(registration.diagnostics[0]!.message);
	if (registration.action === 'reinvalidate') {
		invalidateAllGeneratedModules(ctx, source, 'client');
		transformedClientPrimarySources.delete(source);
		internalOptions.devServer?.invalidateModule?.(source, 'client');
	}
	clientRouteArtifactSources.add(source);
}

// A render-data module that links a scoped style this build never registered
// would ship markup with no CSS behind it, so the pass diagnostic fails the
// load rather than serving the silent version.
function throwIfRenderDataUnlinked(renderData: {
	readonly diagnostics: ReadonlyArray<{ readonly message: string }>;
}) {
	const unlinked = renderData.diagnostics[0];
	if (unlinked) throw new Error(unlinked.message);
}

function renderDataNativeDependencies(
	transformed: TransformTsrxModuleResult,
	source: string,
): TransformTsrxModuleResult['virtualModules'] {
	const modules = new Map(transformed.virtualModules.map((module) => [module.id, module]));
	const selected = new Map<string, TransformTsrxModuleResult['virtualModules'][number]>();
	const visit = (code: string) => {
		for (const id of moduleSpecifiers(code)) {
			if (selected.has(id)) continue;
			const module = modules.get(id);
			if (
				!module ||
				(module.type !== 'symbol' &&
					module.type !== 'symbol-bundle' &&
					module.type !== 'render-data-served' &&
					module.type !== 'render-data-shared')
			)
				continue;
			selected.set(id, module);
			visit(module.source);
		}
	};
	visit(source);
	return [...selected.values()];
}

// Symbol modules recur across a source's render-data variants; scan each text once.
const specifiersByCode = new Map<string, readonly string[]>();
const SPECIFIERS_LIMIT = 2048;

export function clearModuleSpecifiers(): void {
	specifiersByCode.clear();
}

export function moduleSpecifiers(code: string): readonly string[] {
	let specifiers = specifiersByCode.get(code);
	if (specifiers) return specifiers;
	specifiers = recordedModuleSpecifiers(code) ?? treeModuleSpecifiers(code);
	if (specifiersByCode.size >= SPECIFIERS_LIMIT)
		specifiersByCode.delete(specifiersByCode.keys().next().value!);
	specifiersByCode.set(code, specifiers);
	return specifiers;
}

// The parser's module record lists import and re-export sources without building the data literals' tree.
function recordedModuleSpecifiers(code: string): string[] | undefined {
	const { module, errors } = parseSync('module.js', code);
	if (errors.length) return undefined;
	const statements: Array<{ readonly start: number; readonly source: string }> = [];
	for (const statement of module.staticImports)
		statements.push({ start: statement.start, source: statement.moduleRequest.value });
	for (const statement of module.staticExports) {
		if (statement.entries.length === 0) return undefined;
		const request = statement.entries[0]!.moduleRequest;
		if (request) statements.push({ start: statement.start, source: request.value });
	}
	return statements.sort((a, b) => a.start - b.start).map((statement) => statement.source);
}

function treeModuleSpecifiers(code: string): string[] {
	const program = parseJavaScriptModule(code) as unknown as {
		body: Array<{ type: string; source?: { value?: unknown } }>;
	};
	return program.body.flatMap((statement) =>
		(statement.type === 'ImportDeclaration' ||
			statement.type === 'ExportNamedDeclaration' ||
			statement.type === 'ExportAllDeclaration') &&
		typeof statement.source?.value === 'string'
			? [statement.source.value]
			: [],
	);
}

// Empty when the analysis found no attach, no onVisible and no handler that cancels from a block, so an importer that needs none ships nothing.
function behaviorsLoaderModule(transformed: TransformTsrxModuleResult): string {
	const { behaviorRecords, behaviorCallbacks, blockCancels } = transformed.moduleGraphInterface;
	const lines = [
		behaviorsLoader(transformed.manifest.runtimeDemandMap, behaviorRecords, behaviorCallbacks),
		lateCancelInstall(blockCancels),
	].filter((line) => line !== null);
	return lines.length > 0 ? lines.join('\n') : 'export {};';
}
