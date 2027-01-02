export type * from './artifacts.ts';
export type * from './diagnostics.ts';
export type * from './type-service.ts';

export { collectTsrxModuleDiagnostics } from './collect-diagnostics.ts';
export { derivesFromPageQuery, passedProp, propsDeciding, rowsDecidedBy, type PassedProp } from './artifact-helpers/prop-deciders.ts';
export { propDecidedArm, type KnownPropValue } from './artifact-helpers/prop-test.ts';
export {
	authoredLine,
	mapToAuthored,
	movedOrigin,
	printedOrigins,
	takeAuthoredMarks,
	type AuthoredOrigin,
	type AuthoredPositions,
	type AuthoredSourceMap,
} from './authored-positions.ts';
export { DEBUGGING_PLAYBOOK_HINT } from './debugging-playbook.ts';
export { compileTsrxModule } from './compile-module.ts';
export { ELEMENT_ONLY_ATTRIBUTE_MISPLACED_CODE } from './passes/semantic-graph/element-only-attributes.ts';
export { forgetSource } from './forget-source.ts';
export { importSpecifierSpans } from './import-spans.ts';
export {
	clearCompileCache,
	setCompileCacheLimit,
	useCompileRunner,
	usePersistentCompileStore,
	type CompileRunner,
	type PersistentCompileStore,
} from './compile-cache.ts';
export { compileTsrxForTypeService, compile_to_volar_mappings } from './type-service.ts';
export {
	isReExportOnlyModule,
	parseJavaScriptModule,
	resetParseCache,
	testProvesGlobalPresent,
	type JavaScriptAstNode,
} from './js-ast.ts';
export {
	globalEventAttribute,
	isEventAttribute,
	isGlobalEventType,
	normalizeEventName,
} from './ast/events.ts';
export {
	callsImportedOrFreeName,
	importedOrFreeNameCalls,
	type ImportedOrFreeNameCall,
} from './module-free-calls.ts';
export { LEAN_DISPATCH_MARKER_MODULES } from './lean-dispatch-modules.ts';
export { CompilerPassGraphError, validateCompilerPassGraph } from './pass-graph.ts';
export { formatCompilerArtifactDump, runCompilerPassPipeline } from './pass-pipeline.ts';
export { defaultCompilerPasses } from './pass-registry.ts';

export { analyzeCaptures } from './passes/capture-analysis.ts';
export { PROJECTION_LIVE_IN_BRANCH_CODE } from './passes/projection-arms.ts';
export { computeExecutionAttribution } from './passes/link/attribution.ts';
export {
	CLAIM_MANIFEST_PASS_ID,
	linkClaimManifests,
	linkedClaimManifestForSource,
	linkedResolverClaimVerdict,
	linkedRouteArtifactRegistration,
	mergeLinkedSourceClaims,
	planEmittedClaimOwnership,
} from './passes/link/claim-manifest.ts';
export {
	DELEGATE_CHILDREN_PASS_ID,
	delegateChildMaterializable,
	delegateChildRenderPlan,
	delegateChildRendering,
	delegateChildResolutionRequests,
	drawsDelegateChildren,
	delegateMaterializationScope,
	linkDelegateChildren,
	planDelegateChildren,
} from './passes/link/delegate-children.ts';
export {
	artifactChildCandidates,
	compileTsrxModuleLinkArtifact,
	computeLinkedInterfaces,
	linkedRenderDataBoundarySymbols,
	linkedRenderDataOnlyChange,
	moduleInterfaceHash,
	prerenderInterfacesComplete,
} from './passes/link/interface-link.ts';
export type { ComponentEdgeSymbolRoute } from './component-edge-instance.ts';
export { componentEdgeSymbolRoutes, importedSymbolRoutes } from './component-edge-instance.ts';
export type {
	BarrelComponentLinkArtifact,
	BarrelComponentLinkInput,
} from './passes/link/module-link.ts';
export {
	MODULE_LINK_PASS_ID,
	linkBarrelComponents,
	overlayBarrelInterfaces,
	linkImportedModules,
	linkedChildrenHaveBrowserTriggers,
	linkedImportedClaimKind,
	linkedImportedClaimsMissing,
	linkedImportedSymbolInputs,
	linkedManifestHasBrowserTriggers,
	linkedModuleChildDiagnostics,
	linkedModuleChildKey,
	linkedModuleImportRequests,
	linkedModuleClaimPlan,
	linkedModuleLoadSource,
	linkedRenderDataReachRoot,
	linkedSymbolRouteRequests,
	moduleLinkResolutionKey,
	planLinkedModuleChildren,
	renderDataReachImportSources,
	renderDataReachKey,
	republishedClaimSources,
	uniqueLinkedModuleChildren,
} from './passes/link/module-link.ts';
export {
	TRANSFORM_PLAN_PASS_ID,
	planTransformRequest,
	transformRequestKind,
	transformWakeCapability,
} from './passes/link/transform-plan.ts';
export { planPayloadArena } from './passes/payload-arena.ts';
export { renderPayloadScriptArtifact } from './passes/payload-scripts.ts';
export { emitPublicRenderModule } from './passes/public-render/module.ts';
export { planPublicRender } from './passes/public-render/plan.ts';
export { createProtocolStatePayloadFromArena } from './passes/protocol-state.ts';
export { createProtocolViewPayload } from './passes/protocol-view.ts';
export { createRenderData } from './passes/render-data/index.ts';
export {
	RENDER_DATA_MODULE_PASS_ID,
	planRenderDataModule,
	renderDataClaimManifest,
	renderDataContentHash,
} from './passes/render-data/manifest.ts';
export {
	createRuntimeDemandMap,
	PARTS_DRAWN_LATER,
	REFRESH_MARKS,
	RUNTIME_CAPABILITY_MODULE_IDS,
} from './passes/runtime-demand-map.ts';
export { createTriggerGroups } from './passes/trigger-groups.ts';
export { buildSemanticGraph } from './passes/semantic-graph/index.ts';
export {
	evaluateModuleConstants,
	evaluateModuleLocalConstants,
} from './passes/semantic-graph/constant-values.ts';
export { analyzeModuleFunctionExports } from './passes/semantic-graph/parameter-writes.ts';
export { analyzeModuleCallReach } from './passes/semantic-graph/call-reach-module.ts';
export { analyzeModule, findAll, type AnalyzedModule } from './js-ast.ts';
export { itemTags, type ItemTag } from './list-items.ts';
export { markdownGivenDiagnostic } from './passes/semantic-graph/diagnostics.ts';
export { clientDeadBranches } from './passes/semantic-graph/client-env.ts';
export { evaluateConstantExpression } from './passes/semantic-graph/constant-values.ts';
export { linkCallReach } from './passes/semantic-graph/call-reach-link.ts';
export type {
	CallReachGraph,
	CallReachHostRead,
	CallReachResult,
	HostReadKind,
	ModuleCallReach,
} from './passes/semantic-graph/call-reach-types.ts';
export { lowerStateAccess } from './passes/state-lowering.ts';
export { emitPageReloadRunnerModule, emitSymbolModules } from './passes/symbol-modules.ts';
export {
	createSymbolResolverModuleManifest,
	emitSymbolResolverHelpersModule,
	emitSymbolResolverModule,
	symbolResolverHelpersVariant,
} from './passes/symbol-resolver-module.ts';
export { planSymbolResolver } from './passes/symbol-resolver.ts';

export { componentExportPath, linkedComponentTarget } from './passes/link/component-target.ts';
export {
	importedNestedPartRows,
	importedRowArmMints,
	importedNestedRepeats,
	importedNestedRowCollections,
	importedEmptyArmSlots,
	importedRowBranchMints,
	importedRowTextRuns,
	importedTextBesideRows,
	importedRowComponentMints,
	importedRowSlotReaders,
	importedRowTemplateMints,
	rowSlotReaderComponents,
} from './passes/link/row-slot-readers.ts';
export {
	moduleNameUses,
	serverKnownValue,
	type ModuleNameUses,
	type ServerKnownComputed,
	type ServerKnownValue,
	untracedReadIn,
} from './passes/server-known-values.ts';
