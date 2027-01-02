// Runs the transform hook as named steps: plans the request, produces the
// first-pass transform, then drives the link and emit steps in order.
import {
	compileTsrxModuleLinkArtifact,
	importSpecifierSpans,
	isReExportOnlyModule,
	overlayBarrelInterfaces,
} from '@markless/compiler';
import { refuseOldEnding } from '@markless/compiler/source-files';
import type { TransformPluginContext } from 'rolldown';
import { importedModuleConstants, missingConstantSources } from './module-constants.ts';
import { normalize } from 'pathe';
import { isMissingImport, throwMissingImports } from './missing-imports.ts';
import { importedFunctionWrites, missingFunctionWriteSources } from './function-writes.ts';
import {
	MARKLESS_EXECUTION_LOG_MODULE_ID,
	injectExecutionLogModuleHook,
	normalizeExecutionLogMode,
} from '../execution-log.ts';
import {
	fallbackImportedSource,
	forceImportedModules,
	linkBarrelComponentInterfaces,
	linkModuleGraph,
	linkedInterfaceClaims,
	linkedInterfaces,
	mergeLinkedModuleChildren,
	moduleIsEntry,
	publishModuleLinkArtifact,
	resolveImportedModuleInterfaces,
} from '../link-driver.ts';
import { yieldToEventLoop } from '../event-loop.ts';
import { learnModuleId } from '../module-id.ts';
import type { ModuleSources } from '../module-sources.ts';
import { MARKLESS_VIRTUAL_PREFIX, throwIfLinkPending, transformTsrxModule } from '../transform.ts';
import type {
	MarklessEnvironment,
	TransformTsrxModuleInput,
	TransformTsrxModuleResult,
} from '../types.ts';
import {
	STRING_EXPORT_QUERY,
	TSRX_SOURCE_FILE,
	executionLogRuntimeModuleId,
	isMarklessRuntimeModule,
	normalizeVirtualId,
	pathname,
	serverSharedSourceRequest,
} from '../virtual-ids.ts';
import { type CompiledRequest, deliverCompile } from './caller-decided.ts';
import type { MarklessHookContext } from './hook-context.ts';
import {
	emitChunks,
	emitClientRouteArtifact,
	emitTransformResult,
	recordLinkedTransform,
	registerFinalTransformArtifacts,
	registerFirstPassArtifacts,
} from './transform-emit.ts';
import {
	linkTransformChildren,
	materializeOwnDelegateChildren,
	sealWakeAggregate,
} from './transform-link.ts';
import {
	type TransformRequest,
	interfaceCompileInput,
	planTransformHookRequest,
	tracksSourcePublication,
} from './transform-request.ts';

function scriptRenderedExportsFor(
	ctx: MarklessHookContext,
	pluginContext: TransformPluginContext,
	source: string,
): Promise<readonly string[] | undefined> | undefined {
	const read = ctx.internalOptions.scriptRenderedExports;
	if (!read) return undefined;
	const known = ctx.state.scriptRenderedExports.get(source);
	if (known) return known;
	const reading = read(pluginContext, ctx.sources, source, ctx.state.scripts);
	ctx.state.scriptRenderedExports.set(source, reading);
	return reading;
}

export async function transformHook(
	ctx: MarklessHookContext,
	pluginContext: TransformPluginContext,
	code: string,
	id: string,
) {
	await learnModuleId(pathname(id), ctx.getRoot(), (file) => ctx.sources.textOf(pluginContext, file));
	const currentEnvironment = ctx.getEnvironment(pluginContext);
	const virtualId = normalizeVirtualId(id);
	refuseOldEnding(pathname(id));
	if (!TSRX_SOURCE_FILE.test(id) || STRING_EXPORT_QUERY.test(id)) {
		return transformNonTsrxModule(ctx, pluginContext, code, id, currentEnvironment);
	}
	if (virtualId.startsWith(MARKLESS_VIRTUAL_PREFIX)) {
		return null;
	}
	// From here on a save waits for this compile, so the text checked next cannot be replaced while it is compiled.
	ctx.state.runningCompiles.start(pathname(id));
	try {
		return await compileSource(ctx, pluginContext, await savedText(ctx, pluginContext, code, id), id);
	} finally {
		ctx.state.runningCompiles.finish(pathname(id));
	}
}

// A file can be saved after a request read it and before its compile began. Compiled after the save's
// clean-up, that text would leave its facts beside those of the new one, so the new text is compiled instead.
async function savedText(
	ctx: MarklessHookContext,
	pluginContext: TransformPluginContext,
	code: string,
	id: string,
): Promise<string> {
	const saved = ctx.internalOptions.lastSavedText?.(pathname(id));
	if (saved === undefined || code === saved) return code;
	// Another plugin may have changed the text on its way here; the map keeps it as it was read.
	const read = pluginContext.getCombinedSourcemap().sourcesContent?.[0] ?? code;
	if (read === saved) return code;
	const current = await ctx.internalOptions.readSavedText?.(pathname(id));
	if (current === undefined || current === read) return code;
	return (await ctx.internalOptions.withFolderLists?.(pluginContext, pathname(id), current)) ?? current;
}

async function compileSource(
	ctx: MarklessHookContext,
	pluginContext: TransformPluginContext,
	code: string,
	id: string,
) {
	const currentEnvironment = ctx.getEnvironment(pluginContext);
	ctx.internalOptions.callerDecided?.gate.expect(id);
	const sharedServerSource =
		ctx.internalOptions.dev === true ? undefined : serverSharedSourceRequest(id, currentEnvironment);
	// Importers read named exports only; a second compile would ship the module twice.
	if (sharedServerSource && !moduleIsEntry(pluginContext, id))
		return { code: `export * from ${JSON.stringify(sharedServerSource)};`, map: null };
	// Only the browser's code reads stored results; a server render runs the call as written, as the build did.
	const buildResults =
		currentEnvironment === 'client'
			? await ctx.internalOptions.buildResults?.(pluginContext, pathname(id), code)
			: undefined;
	const scriptRenderedExports = await scriptRenderedExportsFor(ctx, pluginContext, pathname(id));
	const compile = () =>
		compileRequest(
			ctx,
			planTransformHookRequest(
				ctx,
				pluginContext,
				code,
				id,
				currentEnvironment,
				buildResults,
				scriptRenderedExports,
			),
		);
	const first = await compile();
	const compiled = first.transformed
		? await deliverCompile(ctx, pluginContext, id, pathname(id), first, compile)
		: first;
	emitChunks(ctx, pluginContext, pathname(id), compiled.chunks);
	return compiled.module as Awaited<ReturnType<typeof emitTransformResult>>;
}

async function compileRequest(
	ctx: MarklessHookContext,
	request: TransformRequest,
): Promise<CompiledRequest> {
	const { currentEnvironment } = request;
	const { plan, source } = request;
	const { manifestSource } = plan;
	if (tracksSourcePublication(request)) {
		ctx.state.moduleMetadata.beginSourceSymbolClaims(
			currentEnvironment,
			source,
			manifestSource,
		);
	}
	try {
		return await runTransformSteps(request);
	} catch (error) {
		// A compile that threw publishes nothing; release it so readers stop waiting.
		ctx.state.moduleMetadata.releaseSourceSymbolClaims(
			currentEnvironment,
			source,
			manifestSource,
			error,
		);
		throw error;
	}
}

async function runTransformSteps(request: TransformRequest): Promise<CompiledRequest> {
	const { clientRouteArtifact, currentEnvironment } = request;
	const firstPass = await runFirstPassTransform(request);
	let transformed = firstPass.result;
	let linkedTransformInput = firstPass.input;
	const reusedLinkedTransform = firstPass.reused;
	// This compile is unlinked, so an import it cannot see reads as a fault; the page's linked compiles report its warnings.
	if (currentEnvironment === 'client' && clientRouteArtifact) {
		return { module: await emitClientRouteArtifact(request, transformed), chunks: [], links: [] };
	}
	let barrelComponents: Awaited<ReturnType<typeof linkBarrelComponentInterfaces>> | undefined;
	if (!reusedLinkedTransform) {
		const rerun = await materializeOwnDelegateChildren(
			request,
			transformed,
			linkedTransformInput,
		);
		transformed = rerun.transformed;
		linkedTransformInput = rerun.input;
		barrelComponents = rerun.barrelComponents;
	}
	registerFirstPassArtifacts(request, transformed);
	const linked = await linkTransformChildren(
		request,
		transformed,
		linkedTransformInput,
		reusedLinkedTransform,
		barrelComponents,
	);
	transformed = linked.transformed;
	linkedTransformInput = linked.input;
	transformed = await sealWakeAggregate(
		request,
		transformed,
		linkedTransformInput,
		linked.linkedChildHasBrowserTriggers,
	);
	await throwIfLinkPending(request.transformInput, transformed);
	registerFinalTransformArtifacts(request, transformed);
	reportCompilerWarnings(request, transformed);
	recordLinkedTransform(request, transformed, linkedTransformInput, linked);
	const chunks: Array<TransformTsrxModuleResult['virtualModules'][number]> = [];
	const module = await emitTransformResult(request, transformed, linked.resolvedChildren, chunks);
	return { module, chunks, transformed, links: linked.linkedSources };
}

function reportCompilerWarnings(request: TransformRequest, transformed: TransformTsrxModuleResult) {
	request.ctx.state.compilerWarnings.report(
		request.pluginContext,
		{
			filename: request.source,
			source: request.code,
			root: request.ctx.getRoot(),
			dev: request.ctx.internalOptions.dev === true,
		},
		transformed.compilerWarnings,
	);
}

// Non-TSUI modules never compile, but the client build still accounts and hooks
// them for the execution log.
function transformNonTsrxModule(
	ctx: MarklessHookContext,
	pluginContext: TransformPluginContext,
	code: string,
	id: string,
	currentEnvironment: MarklessEnvironment,
) {
	const { internalOptions } = ctx;
	const { executionLogEstimatedSizes, executionLogEmittedIds } = ctx.state;
	if (
		currentEnvironment === 'client' &&
		internalOptions.dev !== true &&
		internalOptions.prerender === true &&
		normalizeExecutionLogMode(internalOptions.executionLog) !== 'never' &&
		pluginContext.getModuleInfo(id)?.isEntry === true
	) {
		return {
			code: `${code}\nglobalThis.__mxLoadLog ||= () => import(${JSON.stringify(MARKLESS_EXECUTION_LOG_MODULE_ID)});\nif (globalThis.__mxLog) globalThis.__mxLoadLog().then(log => log.logMarklessRenderSummary());`,
			map: null,
		};
	}
	// Hooks follow the log mode, not `dev`: the printer and the size
	// map already ship in `auto`, so a dev-only hook gate made the
	// console structurally blind in every built page.
	if (
		currentEnvironment === 'client' &&
		normalizeExecutionLogMode(internalOptions.executionLog) !== 'never' &&
		isMarklessRuntimeModule(id) &&
		!isReExportOnlyModule(code, id)
	) {
		executionLogEstimatedSizes.set(executionLogRuntimeModuleId(id), code.length);
		executionLogEmittedIds.set(executionLogRuntimeModuleId(id), pathname(id));
		return {
			code: injectExecutionLogModuleHook(
				code,
				executionLogRuntimeModuleId(id),
				internalOptions.executionLog,
			),
			map: null,
		};
	}
	return null;
}

function refuseMissingImports(
	{ ctx, pluginContext, code, source }: TransformRequest,
	{
		moduleImports,
		importOrder = [],
	}: Pick<TransformTsrxModuleResult, 'moduleImports'> &
		Partial<Pick<TransformTsrxModuleResult, 'importOrder'>>,
): Promise<void> {
	const types = new Set(
		moduleImports.flatMap((entry) => (entry.typeOnly ? [entry.source] : [])),
	);
	return throwMissingImports({
		filename: source,
		source: code,
		root: ctx.getRoot(),
		listFiles: ctx.listFiles,
		isFile: ctx.isFile,
		specifiers: [
			...moduleImports.flatMap((entry) => (entry.typeOnly ? [] : [entry.source])),
			// Imports for effect alone bind no name; a stylesheet that was not found keeps its specifier.
			...importOrder
				.map((entry) => ('specifier' in entry ? entry.specifier : entry.stylesheet))
				.filter((specifier) => !types.has(specifier)),
		],
		spans: () => importSpecifierSpans(code, source, { usedAsValue: true }),
		resolve: (specifier) => pluginContext.resolve(specifier, source, { skipSelf: true }),
		// Vite's own field; Rolldown's type of the context does not name it.
		environment: 'environment' in pluginContext ? pluginContext.environment : undefined,
	});
}

// Serves the cached transform when its imported interfaces and claims still
// match, and otherwise compiles, publishing a provisional link artifact so a
// cycle that diagnoses before linking never waits on itself.
async function runFirstPassTransform(
	request: ReturnType<typeof planTransformHookRequest>,
): Promise<{
	readonly result: TransformTsrxModuleResult;
	readonly input: TransformTsrxModuleInput;
	readonly reused: boolean;
}> {
	const { ctx, pluginContext, code, source, currentEnvironment, plan, transformInput } = request;
	const { internalOptions } = ctx;
	const { moduleMetadata, linkedTransformCache, styleClosures } = ctx.state;
	const moduleLinkArtifacts = ctx.state.moduleLinkArtifacts(currentEnvironment);
	const { cacheKey, manifestSource } = plan;
	const cached = linkedTransformCache.get(cacheKey);
	let linkedTransformResult: TransformTsrxModuleResult | undefined;
	let linkedTransformInput = transformInput;
	let reusedLinkedTransform = false;
	if (cached?.code === code) {
		await refuseMissingImports(request, cached.result);
		const cachedImports = await resolveImportedModuleInterfaces(
			pluginContext,
			manifestSource,
			cached.result.moduleImports,
			fallbackImportedSource,
		);
		const unawaited = await forceImportedModules(
			pluginContext,
			mergeLinkedModuleChildren(cachedImports, cached.resolvedChildren),
			moduleLinkArtifacts,
			moduleMetadata,
			internalOptions,
			currentEnvironment,
		);
		const cachedLink = linkedInterfaces(
			cachedImports,
			moduleLinkArtifacts,
			linkedInterfaceClaims(cachedImports, moduleMetadata, currentEnvironment, unawaited),
		);
		// A child's <style> comes and goes without touching its interface hash, so the closure is compared too.
		const childStyleModuleIds = [
			...new Set(
				cached.resolvedChildren.flatMap((child) => [
					...(styleClosures.get(child.source) ?? []),
				]),
			),
		].toSorted();
		if (
			cached.importedInterfaceHashes === cachedLink.signature &&
			cached.importedSymbolClaims === cachedLink.claimSignature &&
			(await importedConstantsUnchanged(pluginContext, ctx.sources, manifestSource, cached.input)) &&
			(await importedFunctionWritesUnchanged(
				pluginContext,
				ctx.sources,
				manifestSource,
				cached.input,
				cached.result.moduleImports,
			)) &&
			(currentEnvironment !== 'client' ||
				(await serverImportsOf(request, cached.result.moduleImports)).join('\n') ===
					(cached.input.serverModuleImports ?? []).join('\n')) &&
			childStyleModuleIds.join('\n') ===
				[...cached.linkedStyleModuleIds].toSorted().join('\n')
		) {
			linkedTransformResult = cached.result;
			linkedTransformInput = cached.input;
			reusedLinkedTransform = true;
		}
	}
	// Same predicate as `!reusedLinkedTransform`, phrased so the result is provably assigned.
	if (linkedTransformResult === undefined) {
		try {
			// Past `beginSourceSymbolClaims`, so a sibling that starts in this gap
			// waits on the barrier instead of racing the claims this compile publishes.
			await yieldToEventLoop();
			linkedTransformResult = await transformTsrxModule(transformInput);
		} catch (error) {
			// Imported graph helpers can diagnose before their interface is linked.
			// Publish only this compiler-owned link artifact so cycles never wait.
			// A failing recovery compile must not mask the transform error.
			let provisional: Awaited<ReturnType<typeof compileTsrxModuleLinkArtifact>>;
			try {
				provisional = await compileTsrxModuleLinkArtifact(transformInput);
			} catch {
				throw error;
			}
			await refuseMissingImports(request, provisional);
			publishModuleLinkArtifact(moduleLinkArtifacts, source, provisional, {
				provisionalUntil: request.id,
				dev: internalOptions.dev === true,
			});
			const provisionalImports = await resolveImportedModuleInterfaces(
				pluginContext,
				manifestSource,
				provisional.moduleImports,
				fallbackImportedSource,
			);
			// A consumer whose only import is a plain `.ts` barrel contributes no
			// interface request above, so the barrel walk is the whole recovery:
			// without it the shared call behind the barrel can never resolve.
			let provisionalBarrels: Awaited<ReturnType<typeof linkBarrelComponentInterfaces>>;
			try {
				provisionalBarrels = await linkBarrelComponentInterfaces(
					pluginContext,
					ctx.sources,
					manifestSource,
					provisional.moduleImports,
					moduleLinkArtifacts,
					interfaceCompileInput(ctx),
					ctx,
					provisionalImports,
				);
			} catch (barrelError) {
				throw isMissingImport(barrelError) ? barrelError : error;
			}
			const provisionalChildren = mergeLinkedModuleChildren(
				provisionalImports,
				provisionalBarrels.children,
			);
			// Nothing new to link against means the recompile would only rethrow.
			if (
				provisionalChildren.length === 0 &&
				Object.keys(provisionalBarrels.interfaces).length === 0
			) {
				throw error;
			}
			await forceImportedModules(
				pluginContext,
				provisionalChildren,
				moduleLinkArtifacts,
				moduleMetadata,
				internalOptions,
				currentEnvironment,
			);
			linkedTransformInput = {
				...transformInput,
				// A real compiled interface wins over the barrel walk's entry, keeping the components the walk found it re-exporting.
				importedModuleInterfaces: overlayBarrelInterfaces(
					provisionalBarrels.interfaces,
					linkModuleGraph(provisionalChildren, {
						moduleArtifacts: moduleLinkArtifacts,
						metadata: moduleMetadata,
					}).interfaces,
				),
			};
			linkedTransformResult = await transformTsrxModule(linkedTransformInput);
		}
	}
	if (!reusedLinkedTransform) {
		await refuseMissingImports(request, linkedTransformResult);
		const missing = missingConstantSources(
			linkedTransformResult.importedConstantRequests,
			linkedTransformInput.importedModuleConstants,
		);
		if (missing.length > 0) {
			linkedTransformInput = {
				...linkedTransformInput,
				importedModuleConstants: {
					...linkedTransformInput.importedModuleConstants,
					...(await importedModuleConstants(pluginContext, ctx.sources, manifestSource, missing)),
				},
			};
			linkedTransformResult = await transformTsrxModule(linkedTransformInput);
		}
		const missingWrites = missingFunctionWriteSources(
			linkedTransformResult.importedFunctionWriteRequests,
			linkedTransformInput.importedFunctionWrites,
		);
		if (missingWrites.length > 0) {
			linkedTransformInput = {
				...linkedTransformInput,
				importedFunctionWrites: {
					...linkedTransformInput.importedFunctionWrites,
					...(await importedFunctionWrites(
						pluginContext,
						ctx.sources,
						manifestSource,
						missingWrites,
						linkedTransformResult.moduleImports,
					)),
				},
			};
			linkedTransformResult = await transformTsrxModule(linkedTransformInput);
		}
		if (currentEnvironment === 'client') {
			const serverImports = await serverImportsOf(request, linkedTransformResult.moduleImports);
			if (serverImports.length > 0) {
				linkedTransformInput = { ...linkedTransformInput, serverModuleImports: serverImports };
				linkedTransformResult = await transformTsrxModule(linkedTransformInput);
			}
		}
	}
	return {
		result: linkedTransformResult,
		input: linkedTransformInput,
		reused: reusedLinkedTransform,
	};
}

// The page's imports that reach server-only code, walked through the build's own resolver.
function serverImportsOf(
	request: ReturnType<typeof planTransformHookRequest>,
	moduleImports: TransformTsrxModuleResult['moduleImports'],
): Promise<string[]> {
	const { ctx, pluginContext, source } = request;
	const config = (
		pluginContext as { readonly environment?: { readonly config?: { readonly envDir?: string | false } } }
	).environment?.config;
	const root = ctx.getRoot();
	const envDir = config?.envDir === false ? undefined : normalize(config?.envDir ?? root ?? '');
	const walk = ctx.internalOptions.serverModuleImports;
	return walk
		? walk(pluginContext, source, moduleImports, {
				root,
				envDir,
				packages: ctx.state.packageVerdicts,
				targets: ctx.state.appImportTargets,
				sources: ctx.sources,
			})
		: Promise.resolve([]);
}

// A constant module edited under an unchanged importer changes what its props send.
async function importedConstantsUnchanged(
	pluginContext: TransformPluginContext,
	sources: ModuleSources,
	importer: string,
	input: TransformTsrxModuleInput,
): Promise<boolean> {
	const known = input.importedModuleConstants;
	if (!known || Object.keys(known).length === 0) return true;
	const current = await importedModuleConstants(pluginContext, sources, importer, Object.keys(known));
	return JSON.stringify(current) === JSON.stringify(known);
}

// A helper module edited under an unchanged importer changes which paths its calls mark changed.
async function importedFunctionWritesUnchanged(
	pluginContext: TransformPluginContext,
	sources: ModuleSources,
	importer: string,
	input: TransformTsrxModuleInput,
	moduleImports: TransformTsrxModuleResult['moduleImports'],
): Promise<boolean> {
	const known = input.importedFunctionWrites;
	if (!known || Object.keys(known).length === 0) return true;
	const current = await importedFunctionWrites(
		pluginContext,
		sources,
		importer,
		Object.keys(known),
		moduleImports,
	);
	return JSON.stringify(current) === JSON.stringify(known);
}
