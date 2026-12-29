// Links a transformed module to the children this build resolved: materializes
// its delegates, forces and links its imports through a second pass, and seals
// the wake aggregate the resolver ships.
import {
	type ArtifactChildMaterialization,
	type LinkedInterfaceClaim,
	type LinkedModuleChildResolution,
	delegateMaterializationScope,
	linkedChildrenHaveBrowserTriggers,
	linkedImportedClaimsMissing,
	linkedImportedSymbolInputs,
	linkedManifestHasBrowserTriggers,
	linkedModuleChildKey,
	overlayBarrelInterfaces,
	renderDataReachImportSources,
} from '@markless/compiler';
import {
	awaitChildClaimPublications,
	delegateLoadOptions,
	fallbackImportedSource,
	forceImportedModules,
	linkBarrelComponentInterfaces,
	linkModuleGraph,
	linkedInterfaceClaims,
	linkedInterfaces,
	materializeDelegateChildren,
	mergeLinkedModuleChildren,
	moduleIsEntry,
	resolveImportedChildren,
	resolveImportedModuleInterfaces,
	sourceSymbolManifest,
	throwLinkedModuleChildDiagnostics,
	warnDelegateImportFailures,
} from '../link-driver.ts';
import { learnModuleId, moduleIdFor, sourceForModuleId } from '../module-id.ts';
import { transformTsrxModuleWithPrerenderWakeClosure } from '../transform.ts';
import type {
	MarklessModuleLinkArtifact,
	TransformTsrxModuleInput,
	TransformTsrxModuleResult,
} from '../types.ts';
import {
	TSRX_SOURCE_FILE,
	isSymbolOnlySourceRequest,
	materializedReachedRenderDataSource,
	resolveVirtualId,
} from '../virtual-ids.ts';
import { throwDevPropFlowRefusals } from '../prop-flow.ts';
import { recoverImportedChildMetadata } from './resolve-load.ts';
import { interfaceCompileInput, type TransformRequest } from './transform-request.ts';

export type LinkedTransformChildren = {
	readonly transformed: TransformTsrxModuleResult;
	readonly input: TransformTsrxModuleInput;
	readonly resolvedChildren: ReadonlyArray<LinkedModuleChildResolution>;
	readonly resolvedInterfaceImports: ReadonlyArray<LinkedModuleChildResolution>;
	/** Every file whose published facts the link read. */
	readonly linkedSources: ReadonlyArray<string>;
	readonly linkedChildHasBrowserTriggers: boolean;
	readonly unawaitedSources: ReadonlySet<string>;
	/** The imported claims as the link read them, behind the same barrier. */
	readonly importedClaims: ReadonlyArray<LinkedInterfaceClaim>;
};

// A delegate child renders at build time only where the `delegate-children`
// pass says this request's scope reaches it.
export async function materializeOwnDelegateChildren(
	request: TransformRequest,
	result: TransformTsrxModuleResult,
	input: TransformTsrxModuleInput,
): Promise<{
	readonly transformed: TransformTsrxModuleResult;
	readonly input: TransformTsrxModuleInput;
	readonly barrelComponents?: Awaited<ReturnType<typeof linkBarrelComponentInterfaces>>;
}> {
	const { ctx, source, currentEnvironment } = request;
	const { clientRouteArtifactMaterializations } = ctx.state;
	let transformed = result;
	let linkedTransformInput = input;
	const scoped =
		currentEnvironment === 'client' && clientRouteArtifactMaterializations.has(source)
			? {
					materializations: clientRouteArtifactMaterializations.get(source)!,
					barrelComponents: undefined,
				}
			: await scopedDelegateMaterializations(request, transformed);
	const artifactChildMaterializations = scoped.materializations;
	if (Object.keys(artifactChildMaterializations).length > 0) {
		linkedTransformInput = {
			...linkedTransformInput,
			artifactChildMaterializations,
		};
		transformed = await transformTsrxModuleWithPrerenderWakeClosure(
			linkedTransformInput,
			false,
		);
	}
	return { transformed, input: linkedTransformInput, barrelComponents: scoped.barrelComponents };
}

async function scopedDelegateMaterializations(
	request: TransformRequest,
	transformed: TransformTsrxModuleResult,
): Promise<{
	readonly materializations: Readonly<Record<string, ArtifactChildMaterialization>>;
	readonly barrelComponents?: Awaited<ReturnType<typeof linkBarrelComponentInterfaces>>;
}> {
	const { ctx, pluginContext, id, source, currentEnvironment, materializedRenderDataReach } =
		request;
	if (
		!delegateMaterializationScope({
			clientEnvironment: currentEnvironment === 'client',
			symbolOnlyRequest: isSymbolOnlySourceRequest(id),
			moduleEntry: moduleIsEntry(pluginContext, id),
			renderDataReached: materializedRenderDataReach !== undefined,
		})
	) {
		return { materializations: {} };
	}
	const barrelComponents = await sourceBarrelComponents(request, transformed);
	const delegates = await materializeDelegateChildren(
		pluginContext,
		ctx.sources,
		source,
		transformed.artifactChildren,
		{ ...delegateLoadOptions(ctx, pluginContext), interfaces: barrelComponents.interfaces },
	);
	// A delegate whose import rejected is reported, not swallowed; the edge still skips.
	warnDelegateImportFailures(pluginContext, delegates);
	return { materializations: delegates.materializations, barrelComponents };
}

export function sourceBarrelComponents(
	request: TransformRequest,
	transformed: TransformTsrxModuleResult,
) {
	return linkBarrelComponentInterfaces(
		request.pluginContext,
		request.ctx.sources,
		request.plan.manifestSource,
		transformed.moduleImports,
		request.ctx.state.moduleLinkArtifacts(request.currentEnvironment),
		interfaceCompileInput(request.ctx),
		request.ctx,
	);
}

export async function linkTransformChildren(
	request: TransformRequest,
	result: TransformTsrxModuleResult,
	input: TransformTsrxModuleInput,
	reusedLinkedTransform: boolean,
	resolvedBarrels?: Awaited<ReturnType<typeof linkBarrelComponentInterfaces>>,
): Promise<LinkedTransformChildren> {
	const { ctx, pluginContext, currentEnvironment, materializedRenderDataReach, plan } = request;
	const { internalOptions, linkedChildren } = ctx;
	const { moduleMetadata, importedChildSources, prerenderWakeCapabilities, styleClosures } =
		ctx.state;
	const moduleLinkArtifacts = ctx.state.moduleLinkArtifacts(currentEnvironment);
	const { manifestSource } = plan;
	const unawaitedSources = new Set<string>();
	let transformed = result;
	let linkedTransformInput = input;
	const resolvedInterfaceImports = await resolveImportedModuleInterfaces(
		pluginContext,
		manifestSource,
		transformed.moduleImports,
		fallbackImportedSource,
	);
	const linkBarrels = (moduleImports: typeof transformed.moduleImports) =>
		linkBarrelComponentInterfaces(
			pluginContext,
			ctx.sources,
			manifestSource,
			moduleImports,
			moduleLinkArtifacts,
			interfaceCompileInput(ctx),
			ctx,
			resolvedInterfaceImports,
		);
	// A walk run before this one skipped `.tsui` imports; only their re-exports are added to it.
	const tsrxReexports = resolvedBarrels
		? await linkBarrels(
				transformed.moduleImports.filter((moduleImport) =>
					TSRX_SOURCE_FILE.test(moduleImport.source),
				),
			)
		: undefined;
	const barrelComponents =
		resolvedBarrels && tsrxReexports
			? {
					interfaces: { ...resolvedBarrels.interfaces, ...tsrxReexports.interfaces },
					children: mergeLinkedModuleChildren(
						resolvedBarrels.children,
						tsrxReexports.children,
					),
				}
			: await linkBarrels(transformed.moduleImports);
	// A real compiled interface wins over the barrel walk's entry, keeping the components the walk found it re-exporting.
	const barrelLinkedInterfaces = () =>
		overlayBarrelInterfaces(barrelComponents.interfaces, {
			...linkedInterfaces(resolvedInterfaceImports, moduleLinkArtifacts).interfaces,
			...linkedInterfaces(barrelComponents.children, moduleLinkArtifacts).interfaces,
		});
	// A barrel names the parts module, not the components; the symbol routes
	// below must already point at the `.tsui` files, so the link runs before
	// children are resolved from the manifest.
	if (!reusedLinkedTransform && barrelComponents.children.length > 0) {
		const unawaited = await forceImportedModules(
			pluginContext,
			mergeLinkedModuleChildren(barrelComponents.children),
			moduleLinkArtifacts,
			moduleMetadata,
			internalOptions,
			currentEnvironment,
		);
		for (const source of unawaited) unawaitedSources.add(source);
		linkedTransformInput = {
			...linkedTransformInput,
			importedModuleInterfaces: barrelLinkedInterfaces(),
		};
		transformed = await transformTsrxModuleWithPrerenderWakeClosure(
			linkedTransformInput,
			false,
		);
	}
	const resolvedChildren = await resolveImportedChildren(
		pluginContext,
		manifestSource,
		transformed.manifest,
		fallbackImportedSource,
	);
	await Promise.all(
		resolvedChildren.map((child) =>
			learnModuleId(child.source, ctx.getRoot(), (file) => ctx.sources.textOf(pluginContext, file)),
		),
	);
	for (const child of resolvedChildren) {
		linkedChildren.set(linkedModuleChildKey(child), child);
		importedChildSources.add(child.source);
	}
	if (transformed.propFlow)
		moduleMetadata.propFlow.record(
			request.source,
			transformed.propFlow,
			new Map(
				resolvedChildren.flatMap((child) =>
					child.componentEdgeId ? [[child.componentEdgeId, child.source]] : [],
				),
			),
		);
	const cycle = moduleMetadata.recordComponentChildren(
		request.source,
		resolvedChildren.flatMap((child) => (child.externalized ? [] : [child.source])),
	);
	if (cycle) throw componentImportCycleError(cycle);
	const forcedUnawaited = await forceImportedModules(
		pluginContext,
		mergeLinkedModuleChildren(
			resolvedInterfaceImports,
			barrelComponents.children,
			resolvedChildren,
		),
		moduleLinkArtifacts,
		moduleMetadata,
		internalOptions,
		currentEnvironment,
	);
	for (const source of forcedUnawaited) unawaitedSources.add(source);
	for (const child of resolvedChildren) {
		if (internalOptions.dev === true) {
			await recoverImportedChildMetadata(ctx, child, currentEnvironment);
			throwLinkedModuleChildDiagnostics(moduleMetadata, [child], transformed.manifest);
		}
	}
	// Last await before the claim reads below; a sibling must not start compiling
	// between the barrier and the read.
	const claimedImports = mergeLinkedModuleChildren(resolvedInterfaceImports, resolvedChildren);
	for (const source of await awaitChildClaimPublications(
		moduleMetadata,
		claimedImports,
		currentEnvironment,
		claimIdSpelling(ctx.getRoot()).sourceForModuleId,
	)) {
		unawaitedSources.add(source);
	}
	const importedClaims = linkedInterfaceClaims(
		claimedImports,
		moduleMetadata,
		currentEnvironment,
		unawaitedSources,
	);
	const symbolClaimsForSource = (source: string) =>
		sourceSymbolManifest(moduleMetadata, source, currentEnvironment, unawaitedSources);
	const linkedChildHasBrowserTriggers = linkedChildrenHaveBrowserTriggers({
		children: resolvedChildren,
		symbolClaimsForSource,
		browserTriggerCapability: (source) => prerenderWakeCapabilities.get(source),
	});
	if (
		!reusedLinkedTransform &&
		(resolvedChildren.length > 0 ||
			resolvedInterfaceImports.length > 0 ||
			barrelComponents.children.length > 0)
	) {
		const linkedSymbols = linkedImportedSymbolInputs({
			children: resolvedChildren,
			captureMetadataForSource: (source) => moduleMetadata.captureMetadataForSource(source),
			symbolClaimsForSource,
			claimsPublished: (source) =>
				moduleMetadata.sourceClaimsPublished(currentEnvironment, source),
			unawaitedSources,
			...claimIdSpelling(ctx.getRoot()),
		});
		const [missing] = linkedSymbols.diagnostics;
		if (missing) throw new Error(missing.message);
		const { symbols } = linkedSymbols;
		const linkedGraph = linkModuleGraph(resolvedInterfaceImports, {
			moduleArtifacts: moduleLinkArtifacts,
			metadata: moduleMetadata,
			parentManifest: transformed.manifest,
			...(materializedRenderDataReach
				? {
						renderDataReachRoot: materializedRenderDataReach,
						reachedRenderDataSource: materializedReachedRenderDataSource,
					}
				: {}),
		});
		const renderDataImportSources = materializedRenderDataReach
			? renderDataReachImportSources(linkedGraph)
			: delegateChildRenderDataSources(resolvedInterfaceImports, moduleLinkArtifacts);
		linkedTransformInput = {
			...linkedTransformInput,
			symbols,
			importedModuleInterfaces: overlayBarrelInterfaces(
				barrelLinkedInterfaces(),
				linkedGraph.interfaces,
			),
			...(renderDataImportSources ? { renderDataImportSources } : {}),
			linkedCompiledRecords: (moduleId) =>
				moduleLinkArtifacts.get(sourceForModuleId(moduleId, ctx.getRoot()))?.compiledRecords,
			linkedStyleModuleIds: [
				...new Set(
					resolvedChildren.flatMap((child) => [
						...(styleClosures.get(child.source) ?? []),
					]),
				),
			],
		};
		transformed = await transformTsrxModuleWithPrerenderWakeClosure(
			linkedTransformInput,
			linkedChildHasBrowserTriggers,
		);
		// The linked compile sees the children's interfaces, so its row and projection verdicts are the ones that hold.
		if (transformed.propFlow) moduleMetadata.propFlow.recordLinked(request.source, transformed.propFlow);
	}
	// A build checks the whole graph once; dev checks each module once the children it links have recorded theirs.
	if (internalOptions.dev === true) {
		throwDevPropFlowRefusals(moduleMetadata.propFlow, request.source);
		// What this module passes may change how a child's server read is served, so its code is asked for again.
		for (const module of ctx.state.virtualModules.values())
			if (module.childServerRead && module.childServerRead.source !== request.source)
				internalOptions.devServer?.invalidateModule?.(resolveVirtualId(module.id), 'client');
	}
	return {
		transformed,
		input: linkedTransformInput,
		resolvedChildren,
		resolvedInterfaceImports,
		linkedSources: [
			...new Set(
				[...resolvedInterfaceImports, ...barrelComponents.children, ...resolvedChildren].map(
					(child) => child.source,
				),
			),
		],
		linkedChildHasBrowserTriggers,
		unawaitedSources,
		importedClaims,
	};
}

// A child composing a delegate exports prerender data only from its reached spelling,
// which materializes that delegate; its plain render data never does.
function delegateChildRenderDataSources(
	imports: ReadonlyArray<LinkedModuleChildResolution>,
	artifacts: ReadonlyMap<string, MarklessModuleLinkArtifact>,
): Record<string, string> | undefined {
	const sources = Object.fromEntries(
		imports.flatMap((child) =>
			artifacts.get(child.source)?.delegateChildren
				? [[child.specifier, materializedReachedRenderDataSource(child.source)] as const]
				: [],
		),
	);
	return Object.keys(sources).length > 0 ? sources : undefined;
}

// The aggregate pass exists so one resolver carries every sibling's claims; it
// re-runs until the children it names have sealed theirs.
export async function sealWakeAggregate(
	request: TransformRequest,
	result: TransformTsrxModuleResult,
	input: TransformTsrxModuleInput,
	linkedChildHasBrowserTriggers: boolean,
): Promise<TransformTsrxModuleResult> {
	const { ctx, pluginContext, source, currentEnvironment, plan } = request;
	const { internalOptions } = ctx;
	const { moduleMetadata, prerenderWakeCapabilities } = ctx.state;
	const moduleLinkArtifacts = ctx.state.moduleLinkArtifacts(currentEnvironment);
	let transformed = result;
	prerenderWakeCapabilities.set(
		source,
		plan.wakeCapability(
			linkedManifestHasBrowserTriggers(transformed.manifest),
			linkedChildHasBrowserTriggers,
		),
	);
	if (plan.aggregateEligible) {
		const aggregateInput = {
			...input,
			clientOutput: undefined,
			prerenderWakeFacade: false,
			prerenderWakeVariant: false,
		};
		let aggregate = await transformTsrxModuleWithPrerenderWakeClosure(
			aggregateInput,
			linkedChildHasBrowserTriggers,
		);
		const aggregateChildren = await resolveImportedChildren(
			pluginContext,
			source,
			aggregate.manifest,
			fallbackImportedSource,
		);
		const unawaited = await forceImportedModules(
			pluginContext,
			aggregateChildren,
			moduleLinkArtifacts,
			moduleMetadata,
			internalOptions,
			currentEnvironment,
		);
		const aggregateSymbolInputs = () =>
			linkedImportedSymbolInputs({
				children: aggregateChildren,
				captureMetadataForSource: (child) => moduleMetadata.captureMetadataForSource(child),
				symbolClaimsForSource: (child) =>
					sourceSymbolManifest(moduleMetadata, child, currentEnvironment, unawaited),
				claimsPublished: (child) =>
					moduleMetadata.sourceClaimsPublished(currentEnvironment, child),
				unawaitedSources: unawaited,
				...claimIdSpelling(ctx.getRoot()),
			});
		const awaitAggregateClaims = async () => {
			for (const child of await awaitChildClaimPublications(
				moduleMetadata,
				aggregateChildren,
				currentEnvironment,
				claimIdSpelling(ctx.getRoot()).sourceForModuleId,
			))
				unawaited.add(child);
		};
		await awaitAggregateClaims();
		let aggregateLink = aggregateSymbolInputs();
		let aggregateSymbols = aggregateLink.symbols;
		for (
			let attempt = 0;
			linkedImportedClaimsMissing({
				children: aggregateChildren,
				symbols: aggregateSymbols,
				captureMetadataForSource: (child) => moduleMetadata.captureMetadataForSource(child),
			});
			attempt += 1
		) {
			if (attempt === 9) {
				throw new Error(
					`MARKLESS_IMPORTED_SYMBOL_CLAIMS_UNREADY: Source ${JSON.stringify(source)} could not seal imported symbol claims after final publications.`,
				);
			}
			await new Promise<void>((resolve) => setTimeout(resolve, 0));
			for (const child of aggregateChildren) {
				await moduleMetadata.sealSourceSymbolClaims(currentEnvironment, child.source);
			}
			await awaitAggregateClaims();
			aggregateLink = aggregateSymbolInputs();
			aggregateSymbols = aggregateLink.symbols;
		}
		const [missing] = aggregateLink.diagnostics;
		if (missing) throw new Error(missing.message);
		aggregate = await transformTsrxModuleWithPrerenderWakeClosure(
			{
				...aggregateInput,
				symbols: aggregateSymbols,
			},
			linkedChildHasBrowserTriggers,
		);
		const resolver = aggregate.virtualModules.find((module) => module.type === 'resolver');
		if (resolver) {
			transformed = {
				...transformed,
				virtualModules: transformed.virtualModules.map((module) =>
					module.type === 'resolver' ? resolver : module,
				),
			};
		}
	}
	return transformed;
}

// Linked claim ids reach client output, so they spell sources root-relative.
function claimIdSpelling(root: string | undefined) {
	return {
		moduleIdForSource: (source: string) => moduleIdFor(source, root),
		sourceForModuleId: (moduleId: string) => sourceForModuleId(moduleId, root),
	};
}

// Each file links against the symbols its children finished publishing, which
// files that render each other can never both finish first.
function componentImportCycleError(cycle: ReadonlyArray<string>): Error {
	return new Error(
		`MARKLESS_COMPONENT_IMPORT_CYCLE: These files render each other's components: ${cycle.join(' -> ')}. Each file is compiled against what the files it renders publish, and files that render each other cannot both publish first. Put the components that render each other in one .tsui file, where a component may render itself or another component of that file at any depth; one that holds @try has to be the file's default export.`,
	);
}
