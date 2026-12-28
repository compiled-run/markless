// Turns one rolldown transform request into the plan the `transform-plan` pass
// returned and the compiler input the rest of the hook works from.
import { linkedRenderDataReachRoot, planTransformRequest } from '@markless/compiler';
import type { TransformPluginContext } from 'rolldown';
import { withQuery } from 'ufo';
import { normalizeExecutionLogMode } from '../execution-log.ts';
import { moduleIsEntry } from '../link-driver.ts';
import { moduleIdFor } from '../module-id.ts';
import { nativePackingEnabled } from '../packing-option.ts';
import { transformCompileInput } from '../transform.ts';
import type { MarklessEnvironment, TransformTsrxModuleInput } from '../types.ts';
import {
	MARKLESS_ROUTE_SOURCE_QUERY_RE,
	devBrowserFileUrl,
	devBrowserSourceModuleUrl,
	devBrowserVirtualModuleUrl,
	isClientPrimarySourceRequest,
	isMarklessVirtualId,
	isPrerenderWakeSourceRequest,
	isRenderDataSourceRequest,
	isResumeSourceRequest,
	isScalarPlanSourceRequest,
	isSymbolOnlySourceRequest,
	pathname,
	renderDataReachedFromQuery,
} from '../virtual-ids.ts';
import type { MarklessHookContext } from './hook-context.ts';

// One transform request and everything derived from it before the first pass:
// the request kinds the id encodes, the pass's plan, and the compiler input.
export type TransformRequest = {
	readonly ctx: MarklessHookContext;
	readonly pluginContext: TransformPluginContext;
	readonly code: string;
	readonly id: string;
	readonly source: string;
	readonly currentEnvironment: MarklessEnvironment;
	readonly renderDataRequest: boolean;
	readonly prerenderWakeRequest: boolean;
	readonly clientRouteArtifact: boolean;
	readonly materializedRenderDataReach: string | undefined;
	readonly plan: ReturnType<typeof planTransformRequest>;
	readonly transformInput: TransformTsrxModuleInput;
};

export function planTransformHookRequest(
	ctx: MarklessHookContext,
	pluginContext: TransformPluginContext,
	code: string,
	id: string,
	currentEnvironment: MarklessEnvironment,
	buildResults?: TransformTsrxModuleInput['buildResults'],
	scriptRenderedExports?: TransformTsrxModuleInput['scriptRenderedExports'],
): TransformRequest {
	const { internalOptions } = ctx;
	const {
		prerenderWakeSources,
		clientSymbolEntrySources,
		clientRouteArtifactSources,
		clientRouteArtifactMaterializations,
	} = ctx.state;
	const source = pathname(id);
	const renderDataRequest = isRenderDataSourceRequest(id);
	const prerenderWakeRequest = isPrerenderWakeSourceRequest(id);
	const clientRouteArtifact = MARKLESS_ROUTE_SOURCE_QUERY_RE.test(id);
	const materializedRenderDataReach =
		currentEnvironment === 'client' && renderDataRequest
			? linkedRenderDataReachRoot({
					source,
					materializedSources: clientRouteArtifactMaterializations,
					reachedFrom: renderDataReachedFromQuery(id),
				})
			: undefined;
	if (currentEnvironment === 'client' && prerenderWakeRequest) {
		clientSymbolEntrySources.add(source);
		prerenderWakeSources.add(source);
	}
	const clientOutput =
		currentEnvironment === 'client' &&
		((clientSymbolEntrySources.has(source) &&
			internalOptions.prerender !== true &&
			!clientRouteArtifactSources.has(source) &&
			isClientPrimarySourceRequest(id) &&
			moduleIsEntry(pluginContext, id)) ||
			isSymbolOnlySourceRequest(id))
			? ('symbols-only' as const)
			: undefined;
	const plan = planTransformRequest({
		environment: currentEnvironment,
		source,
		requestId: id,
		request: {
			resume: isResumeSourceRequest(id),
			prerenderWake: prerenderWakeRequest,
			renderData: renderDataRequest,
			routeArtifact: clientRouteArtifact,
			clientPrimary: isClientPrimarySourceRequest(id),
		},
		options: {
			dev: internalOptions.dev === true,
			prerender: internalOptions.prerender === true,
			prerenderWakeChannel: internalOptions.prerenderWakeChannel === true,
		},
		hasWakeSources: prerenderWakeSources.size > 0,
		renderDataReached: materializedRenderDataReach !== undefined,
		routeArtifactSource: clientRouteArtifactSources.has(source),
		clientOutput,
		getModuleInfoAvailable: typeof pluginContext.getModuleInfo === 'function',
	});
	const { prerenderRecords } = plan;
	const transformInput: TransformTsrxModuleInput = {
		// Must match the emit gate: a packed build emits no symbol chunks, so every published resolver needs literal imports.
		experimentalNativePacking:
			nativePackingEnabled(internalOptions) &&
			currentEnvironment === 'client' &&
			internalOptions.dev !== true,
		filename: source,
		moduleId: moduleIdFor(source, ctx.getRoot()),
		source: code,
		textOf: (file) => ctx.sources.textOf(pluginContext, file),
		serverOnlyProps: internalOptions.serverOnlyProps?.(moduleIdFor(source, ctx.getRoot())),
		pageAddressProps: internalOptions.pageAddressProps?.(moduleIdFor(source, ctx.getRoot())),
		...(currentEnvironment === 'client' && { serverReadFacts: internalOptions.serverReadFacts }),
		...(internalOptions.childServerReads && {
			childServerReads: {
				refused: internalOptions.childServerReads.refused.flatMap((read) =>
					read.source === source ? [{ graphNodeId: read.graphNodeId, reason: read.reason }] : [],
				),
			},
		}),
		elementOnlyAttributes: internalOptions.elementOnlyAttributes,
		deviceTargetFacts: internalOptions.deviceTargetFacts,
		routeRoot:
			internalOptions.unimportedRouteModule?.(moduleIdFor(source, ctx.getRoot())) === true,
		routeModule: internalOptions.routeModules?.(moduleIdFor(source, ctx.getRoot())) === true,
		documentTitle:
			internalOptions.titledDocumentPages?.(moduleIdFor(source, ctx.getRoot())) === true,
		...(scriptRenderedExports ? { scriptRenderedExports } : {}),
		changingProps: changingPropsOf(ctx, source),
		dev: plan.dev,
		authoredPositions: internalOptions.dev === true,
		buildId: internalOptions.buildId,
		executionLog: normalizeExecutionLogMode(internalOptions.executionLog),
		executionLogModuleHooks:
			currentEnvironment === 'client' &&
			normalizeExecutionLogMode(internalOptions.executionLog) !== 'never',
		inlineResumerDebug: internalOptions.inlineResumerDebug === true,
		prerenderRecords,
		directCsr:
			currentEnvironment === 'client' &&
			internalOptions.emitResumeModules !== true &&
			internalOptions.prerender !== true &&
			!renderDataRequest &&
			!prerenderWakeRequest &&
			!isResumeSourceRequest(id) &&
			!isSymbolOnlySourceRequest(id) &&
			!clientRouteArtifact,
		runtimeDemandClass:
			currentEnvironment === 'client' &&
			internalOptions.emitResumeModules === true &&
			!prerenderRecords &&
			!clientRouteArtifactSources.has(source)
				? 'plain-ssr'
				: 'prerender',
		servedScalarPlans: currentEnvironment === 'client' && !prerenderRecords,
		prerenderWakeVariant:
			internalOptions.prerenderWakeChannel === true &&
			(prerenderWakeRequest ||
				(plan.ssrPrerenderArtifacts && clientSymbolEntrySources.has(source))),
		prerenderWakeFacade: prerenderWakeRequest,
		preserveWakeSiblingClaims:
			currentEnvironment === 'client' &&
			(isResumeSourceRequest(id) || isSymbolOnlySourceRequest(id)),
		environment: currentEnvironment,
		clientOutput,
		includeScalarActionPlans: currentEnvironment === 'client' && isScalarPlanSourceRequest(id),
		// The dev source URL keeps resume inside Vite's invalidation graph.
		resumeModuleUrl:
			internalOptions.dev === true && currentEnvironment === 'server'
				? devBrowserSourceModuleUrl(source, ctx.getRoot(), internalOptions.publicPath)
				: currentEnvironment === 'server'
					? internalOptions.productionResumeModuleUrls?.get(source)
					: undefined,
		prerenderWakeModuleUrl:
			currentEnvironment === 'server'
				? internalOptions.productionPrerenderWakeModuleUrls?.get(source)
				: undefined,
		settleModuleUrl:
			currentEnvironment === 'server'
				? internalOptions.productionSettleModuleUrls?.get(source)
				: undefined,
		styleModuleUrl:
			internalOptions.dev === true && currentEnvironment === 'server'
				? (styleModuleId) =>
						withQuery(
							isMarklessVirtualId(styleModuleId)
								? devBrowserVirtualModuleUrl(styleModuleId, internalOptions.publicPath)
								: devBrowserFileUrl(styleModuleId, internalOptions.publicPath),
							{
								direct: null,
							},
						)
				: undefined,
		resolveStylesheetImport: async (request) =>
			(await pluginContext.resolve(request, source))?.id,
		headInjections:
			internalOptions.dev === true && currentEnvironment === 'server'
				? internalOptions.devInjections
				: undefined,
		devResumeReexport: plan.devResumeReexport,
		prerenderRecordData:
			currentEnvironment === 'client' ? ctx.prerenderRecordsBySource?.get(source) : undefined,
		serverRenderedPages: internalOptions.routeModules !== undefined,
		pagesNameRecords: internalOptions.routeModules !== undefined && internalOptions.dev !== true,
		// A route artifact emits its first pass unlinked, so its refusals have to stand.
		linkPending: !clientRouteArtifact,
		...(buildResults ? { buildResults } : {}),
	};
	return {
		ctx,
		pluginContext,
		code,
		id,
		source,
		currentEnvironment,
		renderDataRequest,
		prerenderWakeRequest,
		clientRouteArtifact,
		materializedRenderDataReach,
		plan,
		transformInput,
	};
}

// Render data and route artifacts are facades that never publish the source's claims.
export function tracksSourcePublication(request: TransformRequest): boolean {
	return !request.renderDataRequest && !request.clientRouteArtifact;
}

// A dev server compiles a module before it has seen every caller, so there any prop may change. A client build that compiles again for its callers starts from none; the server build uses what it found, or it would compile every file again.
function changingPropsOf({ internalOptions: { changingProps, dev, joinedKeysRebuild } }: MarklessHookContext, source: string) {
	if (dev === true) return true;
	return changingProps || joinedKeysRebuild === true ? (changingProps?.get(source) ?? {}) : undefined;
}

/** What a module's own first transform compiles it with, for readers that need only its interface. */
export function interfaceCompileInput(ctx: MarklessHookContext) {
	const { internalOptions } = ctx;
	return (filename: string, source: string) => {
		const moduleId = moduleIdFor(filename, ctx.getRoot());
		return transformCompileInput({
			filename,
			moduleId,
			source,
			buildId: internalOptions.buildId,
			serverOnlyProps: internalOptions.serverOnlyProps?.(moduleId),
			pageAddressProps: internalOptions.pageAddressProps?.(moduleId),
			elementOnlyAttributes: internalOptions.elementOnlyAttributes,
			deviceTargetFacts: internalOptions.deviceTargetFacts,
			routeRoot: internalOptions.unimportedRouteModule?.(moduleId) === true,
			documentTitle: internalOptions.titledDocumentPages?.(moduleId) === true,
			changingProps: changingPropsOf(ctx, filename),
			authoredPositions: internalOptions.dev === true,
			executionLog: normalizeExecutionLogMode(internalOptions.executionLog),
		});
	};
}
