import type {
	CaptureAnalysisArtifact,
	CompileTsrxModuleInput,
	CompileTsrxModuleResult,
	ModuleGraphInterfaceArtifact,
	ModuleGraphInterfaceSharedDefinition,
	PayloadArenaArtifact,
	PublicRenderModuleArtifact,
	PublicRenderPlanArtifact,
	PayloadScriptsArtifact,
	ProtocolViewPayloadWithArmRecords,
	RenderDataArtifact,
	RunnableCompilerPassDefinition,
	RuntimeDemandMapArtifact,
	RuntimeDemandMapsArtifact,
	TriggerGroupArtifact,
	SemanticGraphArtifact,
	ProjectionArmsArtifact,
	ServerOnlyPropsArtifact,
	ServerModuleReachArtifact,
	StateLoweringArtifact,
	SymbolModulesArtifact,
	SymbolResolverModuleInput,
	SymbolResolverModuleManifest,
	SymbolResolverPlan,
} from './artifacts.ts';
import { asyncArmsSeedShared, componentsAskingPage } from './passes/semantic-graph/idle-records.ts';
import { memoizedCompile } from './compile-cache.ts';
import type { SourceSpan } from './diagnostics.ts';
import { runCompilerPassPipeline } from './pass-pipeline.ts';
import {
	childrenSeedPathsByComponent,
	type ChildrenSeedPathsInput,
} from './passes/link/children-seed-paths.ts';
import { withClosureActionOwners } from './passes/link/closure-action-owners.ts';
import { withDerivedProps } from './passes/link/derived-props.ts';
import { withStaticRowProps } from './passes/link/static-row-props.ts';
import { withRosterDerivations } from './passes/link/roster-derivations.ts';
import { withStorageCells } from './passes/link/storage-cells.ts';
import { withRowSlotReaders } from './passes/link/row-slot-readers.ts';
import { withStateBranches } from './passes/link/state-branches.ts';
import { PROJECTION_PROP_NAME } from './passes/public-render/shared-seed-pass.ts';
import { defaultCompilerPasses } from './pass-registry.ts';
import { analyzeCaptures, componentComposition } from './passes/capture-analysis.ts';
import { planPayloadArena } from './passes/payload-arena.ts';
import { renderPayloadScriptArtifact } from './passes/payload-scripts.ts';
import { emitPublicRenderModule } from './passes/public-render/module.ts';
import { planPublicRender } from './passes/public-render/plan.ts';
import { createProtocolStatePayloadFromArena } from './passes/protocol-state.ts';
import { createProtocolViewPayload } from './passes/protocol-view.ts';
import { withListlessRowChunks } from './passes/row-chunk-plan.ts';
import { createRenderData } from './passes/render-data/index.ts';
import {
	componentFirstUseReach,
	createRuntimeDemandMap,
	firstUseScope,
	mergeFirstUseReach,
} from './passes/runtime-demand-map.ts';
import { requestReach } from './passes/request-reach.ts';
import { planProjectionArms } from './passes/projection-arms.ts';
import { checkServerOnlyProps } from './passes/server-only-props.ts';
import { planServerModuleReach } from './passes/server-module-reach.ts';
import { createTriggerGroups } from './passes/trigger-groups.ts';
import { buildSemanticGraph } from './passes/semantic-graph/index.ts';
import { branchElseSpellingParseDiagnostic } from './passes/semantic-graph/diagnostics.ts';
import { unclosedBrace } from './js-ast.ts';
import { createMutableSemanticGraphArtifact } from './passes/semantic-graph/types.ts';
import { moduleIdOf } from './module-id.ts';
import { lowerStateAccess } from './passes/state-lowering.ts';
import { callerOpenedSymbolIds, emitSymbolModules } from './passes/symbol-modules.ts';
import { TYPE_STRIP_PARAMETER_PROPERTY_CODE } from './passes/semantic-graph/parameter-properties.ts';
import {
	createSymbolResolverModuleManifest,
	emitSymbolResolverModule,
} from './passes/symbol-resolver-module.ts';
import { planBoundSymbolResolver, planSymbolResolver } from './passes/symbol-resolver.ts';
import { sameArtifact } from './same-artifact.ts';
import { stripExtractedSyncPolicyCalls } from './passes/semantic-graph/strip-sync-policy-calls.ts';

export function compileTsrxModule(input: CompileTsrxModuleInput): Promise<CompileTsrxModuleResult> {
	return memoizedCompile(
		input,
		() => runCompile(input),
		(previous) => relinkSymbols(previous, input),
	);
}

// Capture analysis and the resolver are the only passes that read `symbols`. When the captures come out as they were,
// every other pass has the input it had.
function relinkSymbols(
	previous: CompileTsrxModuleResult,
	input: CompileTsrxModuleInput,
): CompileTsrxModuleResult | undefined {
	const captureAnalysis = analyzeModuleCaptures({ ...previous, source: input, symbols: input.symbols });
	if (!sameArtifact(captureAnalysis, previous.captureAnalysis)) return undefined;
	return { ...previous, ...symbolResolverOutputs(symbolResolverInput(input)) };
}

function symbolResolverInput(input: CompileTsrxModuleInput): SymbolResolverModuleInput {
	return { buildId: input.buildId, resolverId: input.resolverId, symbols: input.symbols };
}

// The result is shared between the requests that asked for the same compile, so
// every artifact it carries is read-only from here on.
async function runCompile(input: CompileTsrxModuleInput): Promise<CompileTsrxModuleResult> {
	const pipeline = await runCompilerPassPipeline({
		passes: defaultRunnableCompilerPasses(),
		initialArtifacts: {
			// A pass that reads `symbols` declares it: `relinkSymbols` counts on it.
			source: { ...input, symbols: undefined },
			symbols: input.symbols,
			symbolResolverModuleInput: symbolResolverInput(input),
		},
	});
	const artifacts = pipeline.artifacts as {
		readonly semanticGraph: SemanticGraphArtifact;
		readonly stateLowering: StateLoweringArtifact;
		readonly payloadArena: PayloadArenaArtifact;
		readonly symbolResolver: SymbolResolverPlan;
		readonly renderData: RenderDataArtifact;
		readonly captureAnalysis: CaptureAnalysisArtifact;
		readonly protocolState: CompileTsrxModuleResult['protocolState'];
		readonly protocolView: CompileTsrxModuleResult['protocolView'];
		readonly payloadScripts: PayloadScriptsArtifact['payloadScripts'];
		readonly publicRenderPlan: PublicRenderPlanArtifact;
		readonly publicRenderModule: PublicRenderModuleArtifact;
		readonly serverOnlyProps: ServerOnlyPropsArtifact;
		readonly serverModuleReach: ServerModuleReachArtifact;
		readonly projectionArms: ProjectionArmsArtifact;
		readonly symbolModules: SymbolModulesArtifact;
		readonly runtimeDemandMap: RuntimeDemandMapArtifact;
		readonly runtimeDemandMaps: RuntimeDemandMapsArtifact;
		readonly triggerGroups: TriggerGroupArtifact;
		readonly symbolResolverModule: string;
		readonly symbolResolverModuleManifest: SymbolResolverModuleManifest;
	};

	const publicRenderInput = {
		source: input,
		semanticGraph: artifacts.semanticGraph,
		renderData: artifacts.renderData,
		publicRenderPlan: artifacts.publicRenderPlan,
		symbolResolver: artifacts.symbolResolver,
		captureAnalysis: artifacts.captureAnalysis,
		protocolState: artifacts.protocolState,
		protocolView: artifacts.protocolView,
	};
	const storageCellsInput = {
		componentEdges: artifacts.semanticGraph.componentEdges,
		protocolState: artifacts.protocolState,
		importedModuleInterfaces: input.importedModuleInterfaces,
	};
	return {
		passGraph: pipeline.passGraph,
		allowScan: { filename: input.filename, source: input.source },
		semanticGraph: artifacts.semanticGraph,
		moduleGraphInterface: withFirstUseReach(
			withClosureActionOwners(
				withRosterDerivations(
					withRowSlotReaders(
						withSeedsFromProps(
							withStorageCells(
								withStaticRowProps(
									withStateBranches(
										withDerivedProps(withPageAsks(artifacts, input), publicRenderInput),
										publicRenderInput,
									),
									publicRenderInput,
								),
								storageCellsInput,
							),
							{
								symbolResolver: artifacts.symbolResolver,
								protocolState: artifacts.protocolState,
							},
						),
						{
							componentEdges: artifacts.semanticGraph.componentEdges,
							protocolView: artifacts.protocolView,
							importedModuleInterfaces: input.importedModuleInterfaces,
						},
					),
					{
						componentEdges: artifacts.semanticGraph.componentEdges,
						protocolState: artifacts.protocolState,
						importedModuleInterfaces: input.importedModuleInterfaces,
					},
				),
				{
					componentEdges: artifacts.semanticGraph.componentEdges,
					planned: artifacts.runtimeDemandMaps['plain-ssr'].actions.some(
						(action) => action.plan?.kind === 'closure',
					),
					sending: artifacts.runtimeDemandMaps['plain-ssr'].actions.some(
						(action) => action.plan?.kind === 'closure' && action.plan.sends === true,
					),
					importedModuleInterfaces: input.importedModuleInterfaces,
				},
			),
			{
				symbolResolver: artifacts.symbolResolver,
				captureAnalysis: artifacts.captureAnalysis,
				symbolModules: artifacts.symbolModules,
				publicRenderModule: artifacts.publicRenderModule,
				protocolView: artifacts.protocolView,
				protocolState: artifacts.protocolState,
				componentEdges: artifacts.semanticGraph.componentEdges,
				graphBindings: artifacts.semanticGraph.graphBindings,
				importedModuleInterfaces: input.importedModuleInterfaces,
				components: artifacts.semanticGraph.components,
				sharedCallbackBindings: artifacts.semanticGraph.sharedCallbackBindings,
				keyedRepeats: artifacts.semanticGraph.keyedRepeats,
				behaviors: artifacts.semanticGraph.behaviors,
			},
			artifacts.runtimeDemandMaps,
		),
		stateLowering: artifacts.stateLowering,
		payloadArena: artifacts.payloadArena,
		symbolResolver: artifacts.symbolResolver,
		renderData: artifacts.renderData,
		boundSymbolResolver: {
			passId: 'bound-symbol-resolver',
			rows: artifacts.captureAnalysis.boundResolverRows ?? [],
			componentEdgeInstancePaths: artifacts.captureAnalysis.componentEdgeInstancePaths ?? [],
		},
		captureAnalysis: artifacts.captureAnalysis,
		protocolState: artifacts.protocolState,
		protocolView: artifacts.protocolView,
		payloadScripts: artifacts.payloadScripts,
		publicRenderPlan: artifacts.publicRenderPlan,
		publicRenderModule: artifacts.publicRenderModule,
		serverOnlyProps: artifacts.serverOnlyProps,
		serverModuleReach: artifacts.serverModuleReach,
		projectionArms: artifacts.projectionArms,
		symbolModules: artifacts.symbolModules,
		runtimeDemandMap: artifacts.runtimeDemandMap,
		runtimeDemandMaps: artifacts.runtimeDemandMaps,
		triggerGroups: artifacts.triggerGroups,
		symbolResolverModule: artifacts.symbolResolverModule,
		symbolResolverModuleManifest: artifacts.symbolResolverModuleManifest,
	};
}

function withPageAsks(
	artifacts: { readonly semanticGraph: SemanticGraphArtifact; readonly serverModuleReach: ServerModuleReachArtifact },
	input: Pick<CompileTsrxModuleInput, 'importedModuleInterfaces'>,
): ModuleGraphInterfaceArtifact {
	const { moduleGraphInterface } = artifacts.semanticGraph;
	const { pageReloads } = artifacts.serverModuleReach;
	const asking = componentsAskingPage(artifacts.semanticGraph, pageReloads, input.importedModuleInterfaces);
	if (asking.size === 0 && pageReloads.length === 0) return moduleGraphInterface;
	const reloads = new Set(pageReloads.map((reload) => reload.graphNodeId));
	const marked = (published: ModuleGraphInterfaceSharedDefinition): ModuleGraphInterfaceSharedDefinition => ({
		...published,
		graphBindings: published.graphBindings.map((binding) =>
			reloads.has(binding.id) ? { ...binding, asksPage: true } : binding,
		),
		...(published.composedDefinitions && { composedDefinitions: published.composedDefinitions.map(marked) }),
	});
	return {
		...moduleGraphInterface,
		...(moduleGraphInterface.sharedDefinitions && {
			sharedDefinitions: moduleGraphInterface.sharedDefinitions.map(marked),
		}),
		render: {
			...moduleGraphInterface.render,
			components: moduleGraphInterface.render.components.map((component) =>
				asking.has(component.componentName) ? { ...component, asksPage: true } : component,
			),
		},
	};
}

// Planner-only: what a composing module's prop changes and instance creations run in this one.
function withFirstUseReach(
	moduleGraphInterface: ModuleGraphInterfaceArtifact,
	demandInput: Parameters<typeof createRuntimeDemandMap>[0],
	maps: RuntimeDemandMapsArtifact,
): ModuleGraphInterfaceArtifact {
	if (moduleGraphInterface.render.components.length === 0) return moduleGraphInterface;
	const firstUseReach = mergeFirstUseReach(
		Object.values(maps).map((map) => componentFirstUseReach(firstUseScope(demandInput, map))),
	);
	return {
		...moduleGraphInterface,
		render: {
			...moduleGraphInterface.render,
			components: moduleGraphInterface.render.components.map((component) => ({
				...component,
				firstUseReach,
			})),
		},
	};
}

/**
 * Publishes each component's `children` seed onto the interface a composing
 * module reads. Written here rather than in the interface's own pass because the
 * seed routes only exist once protocol state and the symbol resolver are both
 * finished, which is true for the first time at this return.
 */
function withSeedsFromProps(
	moduleGraphInterface: ModuleGraphInterfaceArtifact,
	seedInput: ChildrenSeedPathsInput,
): ModuleGraphInterfaceArtifact {
	const seedPaths = childrenSeedPathsByComponent(seedInput);
	if (seedPaths.size === 0) return moduleGraphInterface;
	return {
		...moduleGraphInterface,
		render: {
			...moduleGraphInterface.render,
			components: moduleGraphInterface.render.components.map((component) => {
				const statePath = seedPaths.get(component.componentName);
				if (statePath === undefined) return component;
				return {
					...component,
					seedsFromProps: [{ prop: PROJECTION_PROP_NAME, statePath }],
				};
			}),
		},
	};
}

function defaultRunnableCompilerPasses(): ReadonlyArray<RunnableCompilerPassDefinition> {
	return defaultCompilerPasses.map((pass) => {
		if (pass.passId === 'tsrx-semantic-graph') {
			return {
				...pass,
				async run({ inputs }) {
					const source = sourceInput(inputs.source);
					try {
						return { semanticGraph: await buildSemanticGraph(source) };
					} catch (error) {
						if (!isExternalParserSyntaxError(error)) throw error;
						const semanticGraph = createMutableSemanticGraphArtifact(
							source.filename,
							moduleIdOf(source),
						);
						semanticGraph.diagnostics.push(parseErrorDiagnostic(error, source));
						return { semanticGraph };
					}
				},
			};
		}

		if (pass.passId === 'state-lowering') {
			return {
				...pass,
				run({ inputs }) {
					const semanticGraph = inputs.semanticGraph as SemanticGraphArtifact;
					return { stateLowering: lowerStateAccess({ semanticGraph }) };
				},
			};
		}

		if (pass.passId === 'payload-arena') {
			return {
				...pass,
				run({ inputs }) {
					const semanticGraph = inputs.semanticGraph as SemanticGraphArtifact;
					return {
						payloadArena: planPayloadArena({
							semanticGraph,
							stateLowering: inputs.stateLowering as StateLoweringArtifact,
							renderData: createRenderData({
								semanticGraph,
								symbolResolver: emptySymbolResolver(),
							}),
						}),
					};
				},
			};
		}

		if (pass.passId === 'symbol-resolver') {
			return {
				...pass,
				run({ inputs }) {
					const semanticGraph = inputs.semanticGraph as SemanticGraphArtifact;
					const symbolResolver = planSymbolResolver({
						semanticGraph,
						payloadArena: inputs.payloadArena as PayloadArenaArtifact,
						stateLowering: inputs.stateLowering as StateLoweringArtifact,
						source: inputs.source as CompileTsrxModuleInput,
					});
					// Every later pass reads this symbol list, so the eager sync policy's
					// calls must already be lifted out of it here.
					stripExtractedSyncPolicyCalls(symbolResolver.symbols, semanticGraph);
					(inputs.source as CompileTsrxModuleInput).deviceTargetFacts?.applyWebDeviceEdits(
						symbolResolver.symbols,
						semanticGraph,
					);
					return { symbolResolver };
				},
			};
		}

		if (pass.passId === 'capture-analysis') {
			return {
				...pass,
				run({ inputs }) {
					return {
						captureAnalysis: analyzeModuleCaptures(
							inputs as Parameters<typeof analyzeModuleCaptures>[0],
						),
					};
				},
			};
		}

		if (pass.passId === 'render-data') {
			return {
				...pass,
				run({ inputs }) {
					return {
						renderData: createRenderData({
							semanticGraph: inputs.semanticGraph as SemanticGraphArtifact,
							symbolResolver: inputs.symbolResolver as SymbolResolverPlan,
							payloadArena: inputs.payloadArena as PayloadArenaArtifact,
						}),
					};
				},
			};
		}

		if (pass.passId === 'projection-arms') {
			return {
				...pass,
				run({ inputs }) {
					return {
						projectionArms: planProjectionArms({
							semanticGraph: inputs.semanticGraph as SemanticGraphArtifact,
							renderData: inputs.renderData as RenderDataArtifact,
						}),
					};
				},
			};
		}

		if (pass.passId === 'public-render-plan') {
			return {
				...pass,
				run({ inputs }) {
					const semanticGraph = inputs.semanticGraph as SemanticGraphArtifact;
					if (hasUnserveableDiagnostic(semanticGraph)) {
						return { publicRenderPlan: emptyPublicRenderPlanArtifact() };
					}
					return {
						publicRenderPlan: planPublicRender({
							source: sourceInput(inputs.source),
							semanticGraph,
							payloadArena: inputs.payloadArena as PayloadArenaArtifact,
							symbolResolver: inputs.symbolResolver as SymbolResolverPlan,
							protocolView: inputs.protocolView as CompileTsrxModuleResult['protocolView'],
						}),
					};
				},
			};
		}

		if (pass.passId === 'public-render-module') {
			return {
				...pass,
				run({ inputs }) {
					const semanticGraph = inputs.semanticGraph as SemanticGraphArtifact;
					if (hasUnserveableDiagnostic(semanticGraph)) {
						return { publicRenderModule: emptyPublicRenderModuleArtifact() };
					}
					return {
						publicRenderModule: emitPublicRenderModule({
							source: sourceInput(inputs.source),
							semanticGraph,
							renderData: withListlessRowChunks(
								inputs.renderData as RenderDataArtifact,
								inputs.protocolView as CompileTsrxModuleResult['protocolView'],
							),
							publicRenderPlan: inputs.publicRenderPlan as PublicRenderPlanArtifact,
							symbolResolver: inputs.symbolResolver as SymbolResolverPlan,
							captureAnalysis: inputs.captureAnalysis as CaptureAnalysisArtifact,
							protocolState:
								inputs.protocolState as CompileTsrxModuleResult['protocolState'],
							protocolView:
								inputs.protocolView as CompileTsrxModuleResult['protocolView'],
						}),
					};
				},
			};
		}

		if (pass.passId === 'server-only-props') {
			return {
				...pass,
				run({ inputs }) {
					const semanticGraph = inputs.semanticGraph as SemanticGraphArtifact;
					const source = sourceInput(inputs.source);
					const serverModuleReach = planServerModuleReach({
						filename: source.filename,
						source: source.source,
						serverModuleImports: source.serverModuleImports,
						childServerReads: source.childServerReads,
						additionalFrameworkApiSources: source.additionalFrameworkApiSources,
						pageAddressProps: source.routeRoot ? source.pageAddressProps : undefined,
						semanticGraph,
						symbolResolver: inputs.symbolResolver as SymbolResolverPlan,
					});
					if (hasUnserveableDiagnostic(semanticGraph)) {
						return {
							serverOnlyProps: { passId: 'server-only-props', diagnostics: [] },
							serverModuleReach,
						};
					}
					return {
						serverModuleReach,
						serverOnlyProps: checkServerOnlyProps({
							source: sourceInput(inputs.source),
							semanticGraph,
							renderData: inputs.renderData as RenderDataArtifact,
							publicRenderPlan: inputs.publicRenderPlan as PublicRenderPlanArtifact,
							symbolResolver: inputs.symbolResolver as SymbolResolverPlan,
							captureAnalysis: inputs.captureAnalysis as CaptureAnalysisArtifact,
							protocolState:
								inputs.protocolState as CompileTsrxModuleResult['protocolState'],
							protocolView:
								inputs.protocolView as CompileTsrxModuleResult['protocolView'],
						}),
					};
				},
			};
		}

		if (pass.passId === 'protocol-state') {
			return {
				...pass,
				run({ inputs }) {
					return {
						protocolState: createProtocolStatePayloadFromArena({
							semanticGraph: inputs.semanticGraph as SemanticGraphArtifact,
							payloadArena: inputs.payloadArena as PayloadArenaArtifact,
							symbolResolver: inputs.symbolResolver as SymbolResolverPlan,
						}),
					};
				},
			};
		}

		if (pass.passId === 'protocol-view') {
			return {
				...pass,
				run({ inputs }) {
					return {
						protocolView: createProtocolViewPayload({
							payloadArena: inputs.payloadArena as PayloadArenaArtifact,
							symbolResolver: inputs.symbolResolver as SymbolResolverPlan,
							renderData: inputs.renderData as RenderDataArtifact,
							captureAnalysis: inputs.captureAnalysis as CaptureAnalysisArtifact,
							semanticGraph: inputs.semanticGraph as SemanticGraphArtifact,
							source: inputs.source as CompileTsrxModuleInput,
						}),
					};
				},
			};
		}

		if (pass.passId === 'payload-scripts') {
			return {
				...pass,
				run({ inputs }) {
					return renderPayloadScriptArtifact({
						protocolState: inputs.protocolState as Parameters<
							typeof renderPayloadScriptArtifact
						>[0]['protocolState'],
						protocolView: inputs.protocolView as Parameters<
							typeof renderPayloadScriptArtifact
						>[0]['protocolView'],
					});
				},
			};
		}

		if (pass.passId === 'symbol-modules') {
			return {
				...pass,
				run({ inputs }) {
					// The printer cannot strip a parameter property; the build already fails with that diagnostic.
					if (
						(inputs.semanticGraph as SemanticGraphArtifact).diagnostics.some(
							(diagnostic) => diagnostic.code === TYPE_STRIP_PARAMETER_PROPERTY_CODE,
						)
					)
						return {
							symbolModules: { passId: 'symbol-modules', modules: [], diagnostics: [] },
						};
					try {
						return {
							symbolModules: emitSymbolModules({
								source: inputs.source as CompileTsrxModuleInput,
								semanticGraph: inputs.semanticGraph as SemanticGraphArtifact,
								symbolResolver: inputs.symbolResolver as SymbolResolverPlan,
								captureAnalysis: inputs.captureAnalysis as CaptureAnalysisArtifact,
								renderData: inputs.renderData as RenderDataArtifact,
								publicRenderPlan: inputs.publicRenderPlan as PublicRenderPlanArtifact,
								publicRenderModule:
									inputs.publicRenderModule as CompileTsrxModuleResult['publicRenderModule'],
								protocolView: inputs.protocolView as ProtocolViewPayloadWithArmRecords,
								omitAuthoredSource: (inputs.source as CompileTsrxModuleInput)
									.omitAuthoredSource,
							}),
						};
					} catch (error) {
						// Code cut from the file is parsed again on its own here, which elements outside a component do not survive.
						const diagnostics = (inputs.semanticGraph as SemanticGraphArtifact).markupOutsideComponents;
						if (!diagnostics) throw error;
						return { symbolModules: { passId: 'symbol-modules', modules: [], diagnostics } };
					}
				},
			};
		}

		if (pass.passId === 'runtime-demand-map') {
			return {
				...pass,
				run({ inputs }) {
					const demandInput = {
						symbolResolver: inputs.symbolResolver as SymbolResolverPlan,
						captureAnalysis: inputs.captureAnalysis as CaptureAnalysisArtifact,
						symbolModules: inputs.symbolModules as SymbolModulesArtifact,
						publicRenderModule:
							inputs.publicRenderModule as CompileTsrxModuleResult['publicRenderModule'],
						protocolView:
							inputs.protocolView as CompileTsrxModuleResult['protocolView'],
						protocolState:
							inputs.protocolState as CompileTsrxModuleResult['protocolState'],
						overlays: (inputs.semanticGraph as SemanticGraphArtifact).overlays,
						componentEdges: (inputs.semanticGraph as SemanticGraphArtifact)
							.componentEdges,
						graphBindings: (inputs.semanticGraph as SemanticGraphArtifact)
							.graphBindings,
						importedModuleInterfaces: (inputs.source as CompileTsrxModuleInput)
							.importedModuleInterfaces,
						components: (inputs.semanticGraph as SemanticGraphArtifact).components,
						sharedCallbackBindings: (inputs.semanticGraph as SemanticGraphArtifact)
							.sharedCallbackBindings,
						keyedRepeats: (inputs.semanticGraph as SemanticGraphArtifact).keyedRepeats,
						pageQueryInPlace: (inputs.semanticGraph as SemanticGraphArtifact).pageQueryInPlace === true,
						events: (inputs.semanticGraph as SemanticGraphArtifact).events,
						behaviors: (inputs.semanticGraph as SemanticGraphArtifact).behaviors,
						rendersUpdateMoments:
							(inputs.semanticGraph as SemanticGraphArtifact).moduleGraphInterface
								.updateMoments === true,
						asksPageAfterSave:
							(inputs.serverModuleReach as ServerModuleReachArtifact).pageReloads.length > 0 ||
							componentsAskingPage(
								inputs.semanticGraph as SemanticGraphArtifact,
								[],
								(inputs.source as CompileTsrxModuleInput).importedModuleInterfaces,
							).size > 0,
						asyncArmsSeedShared: asyncArmsSeedShared(
							inputs.semanticGraph as SemanticGraphArtifact,
							(inputs.source as CompileTsrxModuleInput).importedModuleInterfaces,
						),
						loadsValues:
							(inputs.semanticGraph as SemanticGraphArtifact).moduleGraphInterface
								.asyncPlanes?.async === true,
						blockCancels:
							(inputs.semanticGraph as SemanticGraphArtifact).moduleGraphInterface
								.blockCancels !== undefined,
						closedRowLists:
							(inputs.semanticGraph as SemanticGraphArtifact).moduleGraphInterface
								.closedRowLists === true,
						startsWidgets: (
							inputs.semanticGraph as SemanticGraphArtifact
						).moduleGraphInterface.render.components.some((component) => component.startsWidgets),
						lateSpreads:
							(inputs.semanticGraph as SemanticGraphArtifact).moduleGraphInterface.lateSpreads === true,
						elementProperties:
							(inputs.semanticGraph as SemanticGraphArtifact).moduleGraphInterface.elementProperties === true,
						blockingTry:
							(inputs.semanticGraph as SemanticGraphArtifact).moduleGraphInterface
								.asyncPlanes?.blocking === true,
						sendsRequest: requestReach({
							filename: (inputs.source as CompileTsrxModuleInput).filename,
							source: (inputs.source as CompileTsrxModuleInput).source,
							graphBindings: (inputs.semanticGraph as SemanticGraphArtifact).graphBindings,
						}),
					};
					const runtimeDemandMaps = {
						'plain-ssr': createRuntimeDemandMap(demandInput, 'plain-ssr'),
						prerender: createRuntimeDemandMap(demandInput, 'prerender'),
					} satisfies RuntimeDemandMapsArtifact;
					return {
						runtimeDemandMap: runtimeDemandMaps.prerender,
						runtimeDemandMaps,
					};
				},
			};
		}

		if (pass.passId === 'trigger-groups') {
			return {
				...pass,
				run({ inputs }) {
					return {
						triggerGroups: createTriggerGroups({
							symbolResolver: inputs.symbolResolver as SymbolResolverPlan,
							captureAnalysis: inputs.captureAnalysis as CaptureAnalysisArtifact,
							protocolState:
								inputs.protocolState as CompileTsrxModuleResult['protocolState'],
							protocolView:
								inputs.protocolView as CompileTsrxModuleResult['protocolView'],
							runtimeDemandMap: inputs.runtimeDemandMap as RuntimeDemandMapArtifact,
						}),
					};
				},
			};
		}

		return {
			...pass,
			run({ inputs }) {
				return symbolResolverOutputs(inputs.symbolResolverModuleInput as SymbolResolverModuleInput);
			},
		};
	});
}

function symbolResolverOutputs(input: SymbolResolverModuleInput) {
	return {
		symbolResolverModule: emitSymbolResolverModule(input),
		symbolResolverModuleManifest: createSymbolResolverModuleManifest(input),
	};
}

function analyzeModuleCaptures({
	source,
	semanticGraph,
	symbolResolver,
	symbols,
	renderData,
}: Pick<CompileTsrxModuleResult, 'semanticGraph' | 'symbolResolver' | 'renderData'> & {
	readonly source: CompileTsrxModuleInput;
	readonly symbols: CompileTsrxModuleInput['symbols'];
}): CaptureAnalysisArtifact {
	const captureAnalysis = analyzeCaptures({
		moduleSource: source.source,
		semanticGraph,
		symbolResolver,
		symbols,
		callerOpened: callerOpenedSymbolIds({ source, semanticGraph, symbolResolver, renderData }),
	});
	const bound = planBoundSymbolResolver({ semanticGraph, captureAnalysis });
	return {
		...captureAnalysis,
		boundResolverRows: bound.rows,
		componentEdgeInstancePaths: bound.componentEdgeInstancePaths,
		componentComposition: componentComposition(semanticGraph),
	};
}

function emptySymbolResolver(): SymbolResolverPlan {
	return {
		passId: 'symbol-resolver',
		dynamicImportOwner: 'generated-symbol-resolver',
		symbols: [],
		syncPolicies: [],
		diagnostics: [],
	};
}

function sourceInput(value: unknown): CompileTsrxModuleInput {
	return value as CompileTsrxModuleInput;
}

function isExternalParserSyntaxError(error: unknown): error is SyntaxError {
	return (
		error instanceof SyntaxError ||
		(typeof error === 'object' &&
			error !== null &&
			(error as { readonly name?: unknown }).name === 'SyntaxError')
	);
}

function parseErrorDiagnostic(
	error: SyntaxError,
	source: CompileTsrxModuleInput,
): SemanticGraphArtifact['diagnostics'][number] {
	const message = error.message;
	if (message.startsWith('TSUI1009'))
		return branchElseSpellingParseDiagnostic({
			span: parserErrorSpan(error, source),
			parserMessage: message,
		});
	if (message.startsWith('TSUI2011')) return blockSiblingNodesDiagnostic(error, source);
	const brace = unclosedBrace(source.source, source.filename);
	const rule = brace ? unclosedBraceRule(brace) : templateRuleBroken(message, error, source);
	return {
		code: 'MARKLESS_PARSE_ERROR',
		severity: 'error',
		phase: 'parse',
		title: rule?.title ?? 'TSUI parser rejected this source',
		message: rule
			? brace
				? rule.message
				: `${rule.message} (@markless/yuku reported: ${message})`
			: `@markless/yuku reported: ${message}`,
		why: 'The source could not enter the Markless compiler because the @markless/yuku parser failed at phase parse. Markless preserves the parser message and adapts its source location into the compiler diagnostic.',
		primarySpan: brace
			? { filename: source.filename, start: brace.offset, end: brace.offset + 1 }
			: parserErrorSpan(error, source),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message:
					rule?.fix ??
					'Rewrite the source at this place so that it follows the rules at https://markless.dev/start/reading-tsui.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_PARSE_ERROR',
	};
}

function unclosedBraceRule(brace: NonNullable<ReturnType<typeof unclosedBrace>>) {
	const fix = brace.attribute
		? 'Add `}` where its value ends.'
		: `Add \`}\` before \`${brace.closingTag}\`.`;
	return { title: 'A `{` is never closed', message: `The \`{\` is never closed. ${fix}`, fix };
}

function parserErrorLine(error: SyntaxError, source: CompileTsrxModuleInput): number | null {
	const position = (error as SyntaxError & { readonly pos?: unknown }).pos;
	return typeof position === 'number'
		? source.source.slice(0, position).split('\n').length
		: null;
}

// TSUI2011: a component body and every control-flow arm render exactly one node.
function blockSiblingNodesDiagnostic(
	error: SyntaxError,
	source: CompileTsrxModuleInput,
): SemanticGraphArtifact['diagnostics'][number] {
	const span = parserErrorSpan(error, source);
	const line = parserErrorLine(error, source);
	const tag = span ? /^<[A-Za-z][\w.:-]*/.exec(source.source.slice(span.start))?.[0] : undefined;
	const subject = `${tag ? `\`${tag}>\`` : 'This node'}${line === null ? '' : ` on line ${line}`}`;
	return {
		code: 'MARKLESS_BLOCK_SIBLING_NODES',
		severity: 'error',
		phase: 'parse',
		title: 'A block renders one node',
		message: `${subject} is a second node in the same block. A component body and each @if, @else, @for, @empty, @switch case, @try, @pending and @catch arm render exactly one node. (@markless/yuku reported: ${error.message})`,
		why: 'Each block hands exactly one node to the place it renders into. A fragment `<>…</>` or one wrapping element is that node, and it can hold as many children as you need.',
		primarySpan: span,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message:
					'Wrap the nodes in one fragment: put `<>` before the first and `</>` after the last, as in `<><h2>Title</h2><ul>…</ul></>`. A fragment adds no element to the page. One wrapping element, like `<div>`, works too.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_BLOCK_SIBLING_NODES',
	};
}

// TSUI2012: a code block runs its statements before the node it renders.
function templateRuleBroken(
	message: string,
	error: SyntaxError,
	source: CompileTsrxModuleInput,
): { title: string; message: string; fix: string } | null {
	const line = parserErrorLine(error, source);
	const at = line === null ? '' : ` on line ${line}`;
	if (message.startsWith('TSUI2012')) {
		return {
			title: 'Code must come before the rendered output',
			message: `The statement${at} follows the node this code block renders, and a code block runs all of its statements before it renders.`,
			fix: 'Move the statement above the markup, or into an event handler if it should run later.',
		};
	}
	return null;
}

function parserErrorSpan(
	error: SyntaxError,
	source: CompileTsrxModuleInput,
): SourceSpan | undefined {
	const position = (error as SyntaxError & { readonly pos?: unknown }).pos;
	if (typeof position !== 'number') return undefined;
	const start = Math.max(0, Math.min(source.source.length, position));
	return { filename: source.filename, start, end: Math.min(source.source.length, start + 1) };
}

/**
 * Diagnostics that make the render modules unserveable, so emitting them would
 * only produce source no host can run. A parse error leaves nothing to emit
 * from; an unbound shared call leaves a call the server prelude
 * would emit verbatim and throw on, while the client body drops it — the exact
 * client-works/server-throws split the refusal exists to end.
 *
 * This is deliberately a short list, not "every error diagnostic": most refusals
 * still emit, and their tests assert on that emitted source.
 */
const unserveableDiagnosticCodes: ReadonlySet<string> = new Set([
	// Its elements would be copied out as they stand, which no JavaScript parser reads.
	'MARKLESS_COMPONENT_BLOCK_SPELLING',
	'MARKLESS_PARSE_ERROR',
	'MARKLESS_SHARED_CALL_UNBOUND',
	// A plain `else` leaves the alternative as literal text plus a swallowed
	// body, so emitting would ship the word "else" and the arm's escaped source
	// to the page — visible garbage rather than a branch.
	'MARKLESS_BRANCH_ELSE_SPELLING',
	// Markup left in code is copied into the module as it stands, which no JavaScript parser reads.
	'MARKLESS_CONTROL_FLOW_SPELLING',
	'MARKLESS_TEMPLATE_AS_VALUE',
	// Same shape for an @pending after @catch: the word and the arm's source would ship as text.
	'MARKLESS_ASYNC_ARM_ORDER',
	'MARKLESS_ASYNC_CATCH_WITHOUT_TRY',
]);

function hasUnserveableDiagnostic(semanticGraph: SemanticGraphArtifact): boolean {
	return semanticGraph.diagnostics.some(
		(diagnostic) =>
			diagnostic.phase === 'parse' ||
			(diagnostic.severity === 'error' && unserveableDiagnosticCodes.has(diagnostic.code)),
	);
}

function emptyPublicRenderPlanArtifact(): PublicRenderPlanArtifact {
	return {
		passId: 'public-render-plan',
		styleScopes: [],
		stylesheetImports: [],
		diagnostics: [],
	};
}

function emptyPublicRenderModuleArtifact(): PublicRenderModuleArtifact {
	return {
		passId: 'public-render-module',
		renderDataModuleSource: '',
		moduleSource: '',
		rootExportName: null,
		ssrModuleSource: '',
		ssrExportName: null,
		componentDefinitions: [],
		diagnostics: [],
	};
}
