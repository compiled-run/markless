// Decides which generated modules an edited source invalidates, then clears them
// from the build state and the development graph.
import {
	linkedManifestHasBrowserTriggers,
	linkedRenderDataOnlyChange,
	renderDataClaimManifest,
} from '@markless/compiler';
import { MARKLESS_EXECUTION_LOG_MODULE_ID, normalizeExecutionLogMode } from './execution-log.ts';
import type { MarklessHookContext } from './hooks/hook-context.ts';
import { moduleLinkArtifact } from './link-driver.ts';
import { type LinkedTransformCacheEntry, recordEmittedClaimOwnership } from './plugin-state.ts';
import {
	preflightTsrxModuleDiagnostics,
	sameModuleImports,
	transformTsrxModuleWithPrerenderWakeClosure,
} from './transform.ts';
import type { MarklessEnvironment, TransformTsrxModuleResult } from './types.ts';
import { isRenderDataSourceRequest, pathname, resolveVirtualId } from './virtual-ids.ts';

// A compile still running on the replaced text would publish its claims beside the edit's, so the edit waits it out.
export function invalidateSourceGeneratedModules(
	ctx: MarklessHookContext,
	parent: string,
	currentEnvironment?: MarklessEnvironment,
	nextSource?: string,
) {
	if (ctx.state.runningCompiles.has(pathname(parent))) {
		return invalidateAfterRunningCompiles(ctx, parent, currentEnvironment, nextSource);
	}
	return invalidateGeneratedModulesNow(ctx, parent, currentEnvironment, nextSource);
}

async function invalidateAfterRunningCompiles(
	ctx: MarklessHookContext,
	parent: string,
	currentEnvironment?: MarklessEnvironment,
	nextSource?: string,
) {
	await ctx.state.runningCompiles.settled(pathname(parent));
	return await invalidateGeneratedModulesNow(ctx, parent, currentEnvironment, nextSource);
}

function invalidateGeneratedModulesNow(
	ctx: MarklessHookContext,
	parent: string,
	currentEnvironment?: MarklessEnvironment,
	nextSource?: string,
) {
	if (nextSource === undefined)
		return invalidateAllGeneratedModules(ctx, parent, currentEnvironment);
	return invalidateEditedGeneratedModules(ctx, parent, currentEnvironment, nextSource);
}

// Checked with the linked facts the source's last compiles used: alone, a call to another module's shared() helper is refused.
export async function preflightSourceEdit(
	ctx: MarklessHookContext,
	parent: string,
	nextSource: string,
) {
	const changedSource = pathname(parent);
	const linked = [...ctx.state.linkedTransformCache.values()].filter(
		(cached) => cached.source === changedSource,
	);
	if (linked.length === 0) {
		await preflightTsrxModuleDiagnostics({ filename: changedSource, source: nextSource });
		return;
	}
	await Promise.all(
		linked.map((cached) =>
			preflightTsrxModuleDiagnostics(
				{ ...cached.input, source: nextSource },
				cached.result.moduleImports,
			),
		),
	);
}

export function invalidateAllGeneratedModules(
	ctx: MarklessHookContext,
	parent: string,
	currentEnvironment?: MarklessEnvironment,
) {
	const { state, internalOptions, dev, environment } = ctx;
	const {
		virtualModules,
		moduleMetadata,
		prerenderWakeCapabilities,
		moduleLinkArtifactsByEnvironment,
		linkedTransformCache,
		prerenderWakeSources,
	} = state;
	const changedSource = pathname(parent);
	for (const artifacts of moduleLinkArtifactsByEnvironment.values()) {
		artifacts.delete(changedSource);
	}
	moduleMetadata.deleteCaptureMetadata(changedSource);
	moduleMetadata.invalidateSourceSymbolClaims(changedSource, changedSource);
	prerenderWakeCapabilities.delete(changedSource);
	prerenderWakeSources.delete(changedSource);
	for (const [key, cached] of linkedTransformCache) {
		if (cached.source !== changedSource) continue;
		moduleMetadata.invalidateSourceSymbolClaims(changedSource, cached.manifestSource);
		linkedTransformCache.delete(key);
	}
	const ids = dev.clear(parent, currentEnvironment);
	const resolvedIds = new Set<string>();
	for (const id of ids) {
		const type = virtualModules.get(id)?.type;
		virtualModules.delete(id);
		const resolvedId = resolveVirtualId(id);
		resolvedIds.add(resolvedId);
		if (type === 'style') resolvedIds.add(`${resolvedId}?direct`);
	}
	const invalidatesClient =
		currentEnvironment === 'client' ||
		(currentEnvironment === undefined && environment === 'client');
	if (
		invalidatesClient &&
		internalOptions.dev === true &&
		normalizeExecutionLogMode(internalOptions.executionLog) !== 'never'
	) {
		resolvedIds.add(resolveVirtualId(MARKLESS_EXECUTION_LOG_MODULE_ID));
	}
	return [...resolvedIds];
}

export async function invalidateEditedGeneratedModules(
	ctx: MarklessHookContext,
	parent: string,
	currentEnvironment: MarklessEnvironment | undefined,
	nextSource: string,
) {
	const { state } = ctx;
	const { virtualModules, moduleMetadata, prerenderWakeCapabilities, linkedTransformCache } =
		state;
	const changedSource = pathname(parent);
	const cachedEntries = [...linkedTransformCache].filter(
		([key, cached]) =>
			cached.source === changedSource &&
			(!currentEnvironment || key.startsWith(`${currentEnvironment}\0`)),
	);
	// Read before the edit's own invalidation drops this source's cache entries.
	const parents = linkingParents(linkedTransformCache.values(), changedSource);
	const relinked = () => [
		...invalidateAllGeneratedModules(ctx, parent, currentEnvironment),
		...parents.flatMap((source) => [source, ...invalidateAllGeneratedModules(ctx, source)]),
	];
	if (cachedEntries.length === 0) return relinked();

	let nextEntries;
	try {
		nextEntries = await Promise.all(
			cachedEntries.map(async ([key, cached]) => {
				const nextInput = { ...cached.input, source: nextSource };
				return [
					key,
					cached,
					nextInput,
					await transformTsrxModuleWithPrerenderWakeClosure(
						nextInput,
						cached.linkedChildHasBrowserTriggers,
					),
				] as const;
			}),
		);
	} catch {
		// The cached links name the old imports; the compile that resolves the new ones reports any real error.
		return relinked();
	}
	if (
		nextEntries.some(
			([, cached, , next]) =>
				!sameModuleImports(cached.result.moduleImports, next.moduleImports) ||
				!linkedRenderDataOnlyChange(cached.result, next),
		)
	) {
		return relinked();
	}

	// Fold across every cached entry for this source (refreshed substituted in), never one environment.
	const refreshed = new Map(nextEntries.map(([key, , , next]) => [key, next]));
	const foldEntries = [...linkedTransformCache].flatMap(([key, cached]) =>
		cached.source === changedSource
			? [{ cached, result: refreshed.get(key) ?? cached.result }]
			: [],
	);
	// The link artifact must come from the edited source, so only a refreshed entry can supply it.
	const linkResult = nextEntries[nextEntries.length - 1]![3];
	// A refreshed manifest wins; a retained one only fills a gap the refresh left.
	const captured = (result: TransformTsrxModuleResult) =>
		(result.manifest.captureMetadata?.extractedSymbols.length ?? 0) > 0;
	const captureManifest =
		nextEntries.findLast(([, , , next]) => captured(next))?.[3].manifest ??
		foldEntries.findLast(({ result }) => captured(result))?.result.manifest ??
		linkResult.manifest;
	for (const [, cached] of nextEntries) {
		state
			.moduleLinkArtifacts(cached.input.environment ?? 'client')
			.set(changedSource, moduleLinkArtifact(linkResult));
	}
	moduleMetadata.recordCaptureMetadata(changedSource, captureManifest);
	prerenderWakeCapabilities.set(
		changedSource,
		foldEntries.some(
			({ cached, result }) =>
				linkedManifestHasBrowserTriggers(result.manifest) ||
				cached.linkedChildHasBrowserTriggers,
		),
	);

	const renderDataIds = new Set<string>();
	for (const [key, cached, nextInput, next] of nextEntries) {
		linkedTransformCache.set(key, {
			...cached,
			code: nextSource,
			input: nextInput,
			result: next,
		});
		recordEmittedClaimOwnership(state, {
			source: changedSource,
			emittedModule: cached.manifestSource,
			manifest: next.manifest,
			virtualModules: next.virtualModules,
			...(isRenderDataSourceRequest(cached.manifestSource)
				? {
						overrideManifest: renderDataClaimManifest(
							next.manifest,
							cached.manifestSource,
						),
					}
				: {}),
		});
		for (const module of next.virtualModules) {
			if (module.type !== 'render-data' && module.type !== 'render-data-served') continue;
			virtualModules.set(module.id, module);
			renderDataIds.add(resolveVirtualId(module.id));
		}
	}
	return [...renderDataIds];
}

// Every source whose linked compile read the changed one, at any depth: a soft-invalidated parent would keep its old link.
export function linkingParents(
	cache: Iterable<Pick<LinkedTransformCacheEntry, 'source' | 'resolvedChildren'>>,
	changedSource: string,
): string[] {
	const entries = [...cache];
	const found = new Set<string>();
	const pending = [changedSource];
	while (pending.length > 0) {
		const child = pending.pop()!;
		for (const entry of entries) {
			if (entry.source === changedSource || found.has(entry.source)) continue;
			if (!entry.resolvedChildren.some((resolved) => pathname(resolved.source) === child)) continue;
			found.add(entry.source);
			pending.push(entry.source);
		}
	}
	return [...found];
}
