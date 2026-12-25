import { markUnshownBrowserWrites } from './browser-object-writes.ts';
import { collectStorageLookups } from './storage-lookup.ts';
import { parseModule } from '../../js-ast.ts';
import { asNodes, childNodes, getIdentifierName, type AnyNode } from '../../ast/nodes.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import type {
	ModuleAsyncPlanes,
	ModuleGraphInterfaceArtifact,
	ModuleGraphInterfaceElementCount,
	SemanticGraphArtifact,
	SemanticGraphInput,
	SemanticLocalDeclaration,
} from '../../artifacts.ts';
import { namesMutatedInModule } from './constant-values.ts';
import { ownedModuleAst } from './shared-ast.ts';
import { applyMarklessAllowDirectives, type SourceSpan } from '../../diagnostics.ts';
import {
	collectAsyncBoundary,
	collectAsyncBoundaryDiagnostics,
	collectComputedDependencyCycleDiagnostics,
	finalizeComputedDependencies,
	propagateAsyncComputedCapability,
	refuseStatesStartingFromAsync,
} from './collect-async.ts';
import {
	collectImportOrder,
	collectImports,
	collectModuleImports,
	collectUiImportShapeDiagnostics,
	frameworkApiSources,
	getFrameworkApiForCall,
} from './imports.ts';
import { collectComponentProps } from './collect-components.ts';
import {
	collectBodyStatementReads,
	collectResponseStatements,
	type BodyStatementReads,
} from './response-statements.ts';
import {
	componentsWithBehaviorCallbacks, componentsWithBehaviors,
	componentsWithIdleRecords,
	componentsWithLiveShared,
	componentsWithOverlays,
	componentsWithPendingArms,
	componentsWithUpdateMoments,
	componentsSeedingShared,
	componentsWithWidgets,
} from './idle-records.ts';
import { collectComponentPropSpends, collectElementRosterCounts } from './roster-count.ts';
import { collectElementRosterPositions } from './roster-position.ts';
import { spreadHostsField } from './spread-hosts.ts';
import { moduleRelayedProps, relayCancelDiagnostics } from './relayed-props.ts';
import { callbackSlotPropsField, relayWidgetCallbackProps } from './widget-callback-relays.ts';
import { elementOnlyAttributeDiagnostics } from './element-only-attributes.ts';
import { armMaterialField } from './arm-material.ts';
import { componentConstructReach, componentRootBoundary } from '../construct-reach.ts';
import { componentEdgeReads, pairedAsyncValues, showsAsyncChain } from '../paired-async-values.ts';
import {
	chunkElementCount,
	componentAddressSteps,
	projectionPlacementFields,
} from './projection-placement.ts';
import {
	getComponentFunction,
	literalContainerText,
	markupInterpolationExpression,
} from '../../ast/tsrx.ts';
import {
	collectConditionalBranchText,
	collectElement,
	collectElementHandleDiagnostics,
	collectMaybeAbsentElementHandles,
	collectTemplateExpression,
} from './collect-elements.ts';
import { blockCancelFacts } from './block-cancels.ts';
import { childrenAlwaysFacts } from './children-always.ts';
import {
	collectAssignment,
	collectCollectionCall,
	collectObjectAssign,
	collectPassedStateWrites,
	collectComputedWriteDiagnostics,
	collectDelete,
	collectExpressionReads,
	collectUpdate,
	collectWritesIn,
} from './collect-expressions.ts';
import { collectModuleScopeGraphCreation } from './collect-module-scope.ts';
import { bareArmInterpolationDiagnostic, submoduleUnsupportedDiagnostic } from './diagnostics.ts';
import {
	collectDirectSharedReferences,
	collectDirectSharedReferencesOutsideComponents,
	collectSharedDefinitionDependencies,
	collectImplicitFamilyScopeDiagnostics,
	collectSubtreeRootDiagnostics,
	collectSplitSubtreeDiagnostics,
	importerRootedWidgetRoots,
	collectSharedCallbackBindings,
	collectSharedCallbackInvocations,
	collectSharedFactoryGraph,
	collectUnboundSharedCall,
	moduleInterfaceSharedDefinitions,
} from './collect-shared.ts';
import { attachKeyedRepeatRowHost, collectKeyedRepeat } from './collect-repeat.ts';
import { retargetProjectedRepeatHosts } from './projected-repeat-host.ts';
import { childContainerRepeatDiagnostics, containerRepeatComponents } from './container-repeat.ts';
import { collectBranchSite } from './collect-branches.ts';
import { armStatements, ifChainOf } from './if-chain.ts';
import {
	collectModuleGraphInterface,
	collectVariableDeclaration,
	exportSpecifierName,
} from './collect-state.ts';
import { moduleHandlerProps } from './handler-props.ts';
import {
	createMutableSemanticGraphArtifact,
	createWalkState,
	type ArmGuard,
	type WalkState,
} from './types.ts';
import { collectSemanticMarkup, componentStyleScopeClass } from './collect-markup.ts';
import { moduleIdOf } from '../../module-id.ts';
import { inlineNestedTemplateLocals } from './render-local-inline.ts';
import { collectDirectEvalDiagnostics } from './direct-eval.ts';
import { collectRenderPropCallDiagnostics } from './render-prop-calls.ts';
import { parameterPropertyDiagnostics } from './parameter-properties.ts';
import { mintAsyncBoundaryGates, resolveBoundaryRunners } from '../public-render/boundary-runner.ts';
import { pairRowCollectionsWithRowValues } from './row-collection-pairs.ts';
import { componentsWithRejectingHandlers, keepRejectingChildCatches } from './rejecting-handlers.ts';
import {
	collectAsyncInputBesideValueDiagnostics,
	markBoundFieldWrites,
	markNotedFieldWrites,
	markControlWrittenInputs,
	collectManagedAriaBusyDiagnostics,
} from './async-refresh-facts.ts';
import { collectSubmitHoldFacts } from './submit-hold-marks.ts';
import { collectInPlaceForms } from './in-place-forms.ts';
import { buildResultImports, collectBuildResultCalls } from './build-results.ts';
import { serverOnlyPropReads } from './server-only-prop-reads.ts';
import { chunkRootIsOneElement } from '../row-range.ts';
import { NATIVE_FACTS, nativeCollectors } from './native-facts-flag.ts';
import { pageReadsQueryOnlyInComputedsAndMarkup } from './page-query-reads.ts';

export async function buildSemanticGraph(
	input: SemanticGraphInput,
): Promise<SemanticGraphArtifact> {
	return buildSemanticGraphSync(input);
}

/** The same pass, for a caller that cannot await: the editor and the type checker. */
export function buildSemanticGraphSync(input: SemanticGraphInput): SemanticGraphArtifact {
	const ast = parseModule(input.source, input.filename) as unknown as AnyNode;
	const statements = asNodes(ast.body);
	const moduleId = moduleIdOf(input);
	const graph = createMutableSemanticGraphArtifact(input.filename, moduleId);
	graph.diagnostics.push(
		...collectUiImportShapeDiagnostics({
			statements,
			source: input.source,
			filename: input.filename,
		}),
		...parameterPropertyDiagnostics(ast, input.source, input.filename),
	);
	const apiSources = frameworkApiSources(input.additionalFrameworkApiSources);
	graph.moduleImports.push(...collectModuleImports(statements, apiSources));
	graph.importOrder = collectImportOrder(statements);
	const frameworkApiImports = collectImports(statements, apiSources);
	const state = createWalkState({
		filename: input.filename,
		moduleId,
		source: input.source,
		graph,
		frameworkApiImports,
		importedModuleInterfaces: input.importedModuleInterfaces,
		importedModuleConstants: input.importedModuleConstants,
		importedFunctionWrites: input.importedFunctionWrites,
		serverOnlyProps: input.serverOnlyProps,
		routeRoot: input.routeRoot,
		...(NATIVE_FACTS && input.nativeFacts ? { nativeFacts: input.nativeFacts } : {}),
		...(input.target ? { target: input.target } : {}),
		...(input.deviceTargetFacts ? { deviceTargetFacts: input.deviceTargetFacts } : {}),
	});
	state.walk = walk;
	if (
		state.routeRoot &&
		pageReadsQueryOnlyInComputedsAndMarkup(state.semantic(), {
			frameworkApiImports,
			serverOnlyPropNames: new Set(
				state.serverOnlyProps
					.filter((prop) => prop.exportName === 'default')
					.map((prop) => prop.propName),
			),
		})
	)
		graph.pageQueryInPlace = true;
	collectMemberTagTargets(statements, state);
	for (const statement of statements) {
		const declaration =
			statement.type === 'ExportNamedDeclaration'
				? ((statement.declaration as AnyNode | undefined) ?? statement)
				: statement;
		if (declaration.type !== 'FunctionDeclaration') continue;
		if (getComponentFunction(statement)) continue;
		const name = getIdentifierName(declaration.id as AnyNode | undefined);
		if (name) state.helperFunctions.set(name, declaration);
	}
	if (NATIVE_FACTS && state.nativeFacts) {
		const facts = nativeCollectors(state.nativeFacts);
		graph.moduleFunctions = facts.moduleFunctions(statements as never, state.helperFunctions as never);
		graph.moduleConstants = facts.moduleConstants(
			statements as never,
			namesMutatedInModule(ownedModuleAst(state, state.source, state.filename)),
			state.filename,
		);
	}
	graph.moduleGraphInterface = collectModuleGraphInterface({ statements, state });

	for (const statement of statements) {
		collectModuleScopeGraphCreation(statement, state);
		collectSubmoduleDiagnostics(statement, state);
	}

	collectSharedDefinitionDependencies(statements, state);
	collectSharedFactoryGraph(statements, state, walk);
	collectSharedCallbackInvocations(statements, state);

	const deviceObjects = state.deviceTarget?.collectDeviceObjects(statements as never, state as never) ?? [];
	if (deviceObjects.length > 0) graph.deviceObjects = deviceObjects;
	const absentComponents =
		state.deviceTarget?.componentsAbsentOnTarget(statements as never, state as never) ?? new Set<string>();
	const bodyStatementReads: BodyStatementReads[] = [];
	const laterExportNames = namesExportedLater(statements);
	for (const statement of statements) {
		const componentFunction = getComponentFunction(statement);
		if (!componentFunction || absentComponents.has(componentFunction.name)) continue;

		const exportName = componentExportName(statement, componentFunction.name);
		graph.components.push({
			name: componentFunction.name,
			...(exportName ? { exportName } : {}),
			...(laterExportNames.has(componentFunction.name)
				? { laterExportNames: laterExportNames.get(componentFunction.name) }
				: {}),
			...(NATIVE_FACTS && state.nativeFacts
				? {
						native: nativeCollectors(state.nativeFacts).component(
							componentFunction.node as never,
							((call: AnyNode, api: 'state') =>
								getFrameworkApiForCall(call, state.frameworkApiImports) ===
								api) as never,
						),
					}
				: {}),
		});
		const previousComponentName = state.currentComponentName;
		const previousComponentId = state.currentComponentId;
		const previousBodyStart = state.currentComponentBodyStart;
		const previousStyleScopeClass = state.currentStyleScopeClass;
		const componentSpan = sourceSpan(componentFunction.node, input.filename);
		if (!componentSpan) {
			throw new Error(
				`TSRX parser omitted the source span for component "${componentFunction.name}".`,
			);
		}
		state.currentComponentName = componentFunction.name;
		state.currentComponentId = `component:${componentSpan.start}:${componentSpan.end}`;
		state.currentComponentBodyStart = (componentFunction.node.body as AnyNode).start as number;
		state.currentStyleScopeClass = componentStyleScopeClass(
			componentFunction.node,
			input.filename,
			moduleId,
		);
		prepareComponentLocalBindings(componentFunction.node.body as AnyNode, state);
		collectComponentProps(componentFunction.node, state);
		collectDirectSharedReferences(componentFunction.node, state);
		walk(componentFunction.node.body as AnyNode, state);
		bodyStatementReads.push(...collectBodyStatementReads(componentFunction.node, state));
		graph.diagnostics.push(
			...collectDirectEvalDiagnostics({
				ast,
				component: componentFunction.node,
				componentName: componentFunction.name,
				filename: input.filename,
			}),
		);
		mergeComponentLocalDeclarations(state);
		state.currentComponentName = previousComponentName;
		state.currentComponentId = previousComponentId;
		state.currentComponentBodyStart = previousBodyStart;
		state.currentStyleScopeClass = previousStyleScopeClass;
	}

	graph.diagnostics.push(...collectRenderPropCallDiagnostics(state));
	collectDirectSharedReferencesOutsideComponents(statements, state);
	collectSharedCallbackBindings(state);
	relayWidgetCallbackProps({
		componentEdges: graph.componentEdges,
		componentPropBindings: graph.componentPropBindings,
		sharedCallbackBindings: graph.sharedCallbackBindings,
		importedModuleInterfaces: state.importedModuleInterfaces,
	});
	collectImplicitFamilyScopeDiagnostics(state);
	collectComputedWriteDiagnostics(state);
	markUnshownBrowserWrites(state);
	finalizeComputedDependencies(state);
	pairRowCollectionsWithRowValues(graph);
	collectStorageLookups(state);
	propagateAsyncComputedCapability(graph);
	refuseStatesStartingFromAsync(state);
	collectInPlaceForms(
		graph,
		{
			hostParents: state.hostParents,
			edgeHosts: state.edgeHosts,
			semantic: state.semantic,
			formMethodHosts: state.formMethodHosts,
			resetLeavesValueHosts: new Set(state.resetLeavesValueHosts),
		},
		state.forms,
		() => state.nextEventId++,
	);
	keepRejectingChildCatches(graph, input.importedModuleInterfaces);
	mintAsyncBoundaryGates(graph);
	collectComputedDependencyCycleDiagnostics(graph);
	// Before the handle diagnostics: these decide which derive-time handle reads
	// are a roster question, and the refusal below reads that answer.
	collectElementRosterPositions(state);
	collectElementRosterCounts(state);
	const elementHandleFacts = collectElementHandleDiagnostics(
		graph,
		state.pendingElementHandleIdrefs,
		state.source,
	);
	collectAsyncBoundaryDiagnostics(graph, state.repeatCollectionSpans);
	collectResponseStatements(graph, bodyStatementReads);
	collectAsyncInputBesideValueDiagnostics(graph);
	markControlWrittenInputs(graph, state.hostParents);
	if (state.target === 'web') markBoundFieldWrites(graph, state.hostParents, state.semantic);
	collectManagedAriaBusyDiagnostics(graph, state.authoredAriaBusy);
	collectSubmitHoldFacts(graph, state.hostParents, {
		ariaBusy: state.authoredAriaBusy,
		submitAriaDisabled: state.authoredSubmitAriaDisabled,
	});
	if (state.target === 'web')
		graph.webDeviceEdits = state.deviceTarget?.collectWebDeviceAbsence(ast as never, state as never);
	if (input.buildResults) {
		graph.buildResultCalls = collectBuildResultCalls(ast, input.source, input.buildResults);
		graph.moduleImports.push(...buildResultImports(graph.buildResultCalls));
	}
	graph.markup = collectSemanticMarkup({
		ast,
		source: input.source,
		filename: input.filename,
		moduleId,
		graph,
		hostIds: state.hostIds,
		nestedLocalSource: (expression) => inlineNestedTemplateLocals(expression, state),
		nativeFacts: NATIVE_FACTS ? state.nativeFacts : null,
		foldedIfs: state.foldedIfs,
		foldedTexts: state.foldedTexts,
		absentComponents,
		scriptRenderedExports: input.scriptRenderedExports,
	});
	collectSubtreeRootDiagnostics(state);
	collectSplitSubtreeDiagnostics(state);
	const childrenAlways = childrenAlwaysFacts({
		chunks: graph.markup.chunks,
		componentEdges: graph.componentEdges,
		componentNames: new Set(graph.components.map((component) => component.name)),
		...(input.importedModuleInterfaces
			? { importedModuleInterfaces: input.importedModuleInterfaces }
			: {}),
	});
	collectMaybeAbsentElementHandles(graph, elementHandleFacts, childrenAlways);
	if (state.target === 'web') markNotedFieldWrites(graph, state.hostParents, state.semantic);
	// Needs the chunks, so it runs after them: a repeat inside a child's
	// `{children}` renders into that child's markup, not the enclosing element of
	// the tag that projected it.
	retargetProjectedRepeatHosts({
		graph,
		...(input.importedModuleInterfaces
			? { importedModuleInterfaces: input.importedModuleInterfaces }
			: {}),
	});
	childContainerRepeatDiagnostics({
		graph,
		...(input.importedModuleInterfaces
			? { importedModuleInterfaces: input.importedModuleInterfaces }
			: {}),
	});
	const containerRepeats = containerRepeatComponents(graph);
	// Shared definitions publish here rather than with the rest of the interface:
	// a definition's returned properties and the factory nodes they name are
	// collected after that point, and a consumer adopts exactly those.
	const sharedDefinitions = moduleInterfaceSharedDefinitions({ statements, moduleId, graph });
	// Answered here, where this module's chunks and its own imported interfaces
	// are both in hand; an importer has neither.
	const constructReachInput = {
		chunks: graph.markup.chunks,
		componentEdges: graph.componentEdges,
		componentNames: graph.components.map((component) => component.name),
		...(input.importedModuleInterfaces
			? { importedModuleInterfaces: input.importedModuleInterfaces }
			: {}),
	};
	for (const [at, repeat] of graph.keyedRepeats.entries())
		if (!chunkRootIsOneElement(constructReachInput, `repeat:${repeat.id}:row`))
			graph.keyedRepeats[at] = { ...repeat, rowRange: true };
	// Published for a module that routes a roster count into one of these props:
	// the count is a placeholder until the page composes, and only this module
	// knows what its own components do with the value once it lands.
	const propSpends = collectComponentPropSpends(state);
	const handlerProps = moduleHandlerProps(state);
	const rejectingHandlers = componentsWithRejectingHandlers(graph, input.importedModuleInterfaces);
	const planes = moduleAsyncPlanes(graph, input.importedModuleInterfaces);
	const idleComponents = componentsWithIdleRecords(graph, input.importedModuleInterfaces);
	const overlayComponents = componentsWithOverlays(graph, input.importedModuleInterfaces);
	const pendingArmComponents = componentsWithPendingArms(graph, input.importedModuleInterfaces);
	const behaviorComponents = componentsWithBehaviors(graph, state.attachComponentNames, input.importedModuleInterfaces);
	const behaviorCallbackComponents = componentsWithBehaviorCallbacks(
		graph,
		state.behaviorCallbackComponentNames,
		input.importedModuleInterfaces,
	);
	const momentComponents = componentsWithUpdateMoments(graph, input.importedModuleInterfaces);
	const blockCancels = blockCancelFacts(graph, childrenAlways, input.importedModuleInterfaces);
	const liveSharedComponents = componentsWithLiveShared(graph, input.importedModuleInterfaces);
	const widgetComponents = componentsWithWidgets(graph, input.importedModuleInterfaces);
	const seedingComponents = componentsSeedingShared(graph, input.importedModuleInterfaces);
	const importerRootedRoots = importerRootedWidgetRoots(graph);
	const relayedProps = moduleRelayedProps({
		componentNames: graph.components.map((component) => component.name),
		events: graph.events,
		componentEdges: graph.componentEdges,
		importedModuleInterfaces: input.importedModuleInterfaces ?? {},
	});
	graph.diagnostics.push(
		...relayCancelDiagnostics(
			state.relayCancelRefusals,
			relayedProps,
			input.importedModuleInterfaces ?? {},
		),
	);
	const listedExports = new Set([
		...graph.components.map((component) => component.exportName),
		...graph.moduleGraphInterface.exports.map((entry) => entry.exportName),
	]);
	const otherExports = [...laterExportNames.values(), exportedVariableNames(statements)]
		.flat()
		.filter((name) => !listedExports.has(name));
	graph.moduleGraphInterface = {
		...graph.moduleGraphInterface,
		...(sharedDefinitions.length > 0 ? { sharedDefinitions } : {}),
		...(otherExports.length > 0 ? { otherExports } : {}),
		...(planes ? { asyncPlanes: planes } : {}),
		...(idleComponents.size > 0 ? { idleRecords: true as const } : {}),
		...(overlayComponents.size > 0 ? { overlayRecords: true as const } : {}),
		...(pendingArmComponents.size > 0 ? { pendingArms: true as const } : {}),
		...(behaviorComponents.size > 0 ? { behaviorRecords: true as const } : {}),
		...(behaviorCallbackComponents.size > 0 ? { behaviorCallbacks: true as const } : {}),
		...(momentComponents.size > 0 ? { updateMoments: true as const } : {}),
		...(blockCancels.inBlock ? { blockCancels: true as const } : {}),
		...(liveSharedComponents.size > 0 ? { liveShared: true as const } : {}),
		render: {
			version: 1,
			components: graph.components.flatMap((component) => {
				const chunks = graph.markup.chunks.filter(
					(chunk) => chunk.componentName === component.name,
				);
				const root = chunks.find((chunk) => chunk.id === `template:${component.name}`);
				if (!root) return [];
				return [
					{
						componentName: component.name,
						...(component.exportName ? { exportName: component.exportName } : {}),
						rootChunkId: root.id,
						childChunks: chunks
							.filter((chunk) => chunk.id !== root.id)
							.map((chunk) => ({
								id: chunk.id,
								kind: chunk.kind,
								slotCount: chunk.slots.length,
								elementCount: chunkElementCount({
									chunks: graph.markup.chunks,
									branchSites: graph.branchSites,
									chunkId: chunk.id,
								}),
							})),
						inputs: graph.componentPropBindings
							.filter((binding) => binding.componentName === component.name)
							.map((binding) => ({
								localName: binding.localName,
								path: binding.propPath,
							})),
						...addressStepsField(
							componentAddressSteps({
								chunks: graph.markup.chunks,
								branchSites: graph.branchSites,
								componentEdges: graph.componentEdges,
								...(input.importedModuleInterfaces
									? { importedModuleInterfaces: input.importedModuleInterfaces }
									: {}),
								rootChunkId: root.id,
							}),
						),
						constructReach: componentConstructReach(constructReachInput, root.id),
						...(componentRootBoundary(constructReachInput, root.id)
							? { rootBoundary: true as const }
							: {}),
						...spreadHostsField(chunks),
						...(relayedProps.get(component.name)?.size
							? { relayedProps: [...relayedProps.get(component.name)!].sort() }
							: {}),
						...callbackSlotPropsField(graph.sharedCallbackBindings, component.name),
						...(childrenAlways.component(component.name)
							? { childrenAlwaysRendered: true as const }
							: {}),
						...projectionPlacementFields({
							chunks: graph.markup.chunks,
							branchSites: graph.branchSites,
							componentName: component.name,
							rootChunkId: root.id,
						}),
						...armMaterialField(graph, component.name, chunks),
						...(rejectingHandlers.has(component.name) ? { rejectingHandlers: true as const } : {}),
						...(idleComponents.has(component.name) ? { idleRecords: true as const } : {}),
						...(overlayComponents.has(component.name) ? { overlayRecords: true as const } : {}),
						...(pendingArmComponents.has(component.name) ? { pendingArms: true as const } : {}),
						...(behaviorComponents.has(component.name) ? { behaviorRecords: true as const } : {}),
						...(behaviorCallbackComponents.has(component.name) ? { behaviorCallbacks: true as const } : {}),
						...(momentComponents.has(component.name) ? { updateMoments: true as const } : {}),
						...(blockCancels.cancels.has(component.name) ? { cancels: true as const } : {}),
						...(blockCancels.relays.has(component.name) ? { blockRelays: true as const } : {}),
						...(liveSharedComponents.has(component.name) ? { liveShared: true as const } : {}),
						...(widgetComponents.has(component.name) ? { widgets: true as const } : {}),
						...(seedingComponents.has(component.name) ? { sharedSeeds: true as const } : {}),
						...(importerRootedRoots.get(component.name)
							? { importerRootedWidgets: importerRootedRoots.get(component.name)! }
							: {}),
						...(containerRepeats.has(component.name)
							? { containerRepeat: true as const }
							: {}),
						...(chunkRootIsOneElement(constructReachInput, root.id) ? {} : { rangeRoot: true as const }),
						...(propSpends.get(component.name)?.length
							? { propSpends: propSpends.get(component.name)! }
							: {}),
						...(handlerProps.get(component.name)?.size
							? { handlerProps: [...handlerProps.get(component.name)!].sort() }
							: {}),
					},
				];
			}),
		},
	};

	const serverOnlyProps = (input.serverOnlyProps ?? []).flatMap((declared) => {
		const component = graph.components.find(
			(entry) => entry.exportName === declared.exportName,
		);
		if (!component) return [];
		const declarations = graph.componentPropBindings.filter(
			(declaration) => declaration.componentName === component.name,
		);
		return [
			{
				componentName: component.name,
				propName: declared.propName,
				...serverOnlyPropReads(state.semantic(), declarations, declared.propName),
			},
		];
	});

	const misplacedAttributes = elementOnlyAttributeDiagnostics({
		attributes: input.elementOnlyAttributes ?? [],
		componentEdges: graph.componentEdges,
		ownInterface: graph.moduleGraphInterface,
		...(input.importedModuleInterfaces
			? { importedModuleInterfaces: input.importedModuleInterfaces }
			: {}),
	});

	return {
		...graph,
		...(serverOnlyProps.length > 0 ? { serverOnlyProps } : {}),
		diagnostics: applyMarklessAllowDirectives(
			{
				source: input.source,
				filename: input.filename,
				diagnostics: [...graph.diagnostics, ...misplacedAttributes],
				phase: 'semantic-graph',
				passId: 'tsrx-semantic-graph',
				artifactKeys: ['semanticGraph'],
			},
			{ reportUnused: false },
		) as SemanticGraphArtifact['diagnostics'],
	};
}

function prepareComponentLocalBindings(body: AnyNode, state: WalkState): void {
	state.componentLocalBindings = new Map();
	state.resolvedComponentLocalBindingsBySpan = new Map();
	const bodySpan = sourceSpan(body, state.filename);
	if (!bodySpan || !state.currentComponentName) return;
	const lexicalScopeId = `scope:${bodySpan.start}:${bodySpan.end}`;

	for (const statement of asNodes(body.body)) {
		if (statement.type === 'VariableDeclaration') {
			for (const declarator of asNodes(statement.declarations)) {
				const id = declarator.id as AnyNode | undefined;
				const name = getIdentifierName(id);
				const declarationSpan = id ? sourceSpan(id, state.filename) : undefined;
				if (!name || !declarationSpan) continue;
				const initializerNode = declarator.init as AnyNode | undefined;
				const initializer = callbackInitializer(initializerNode, state);
				const declaration: SemanticLocalDeclaration = {
					name,
					scope: 'component',
					componentName: state.currentComponentName,
					bindingId: `binding:${declarationSpan.start}:${declarationSpan.end}`,
					lexicalScopeId,
					declarationKind:
						statement.kind === 'let' || statement.kind === 'var'
							? statement.kind
							: 'const',
					declarationSpan,
					writeCount: initializerNode ? 1 : 0,
					...(initializer ? { initializer } : {}),
				};
				const binding = {
					declaration,
					...(initializer ? { initializerNode } : {}),
				};
				state.componentLocalBindings.set(declaration.bindingId!, binding);
			}
			continue;
		}

		if (statement.type === 'FunctionDeclaration') {
			const id = statement.id as AnyNode | undefined;
			const name = getIdentifierName(id);
			const declarationSpan = id ? sourceSpan(id, state.filename) : undefined;
			const initializer = callbackInitializer(statement, state);
			if (!name || !declarationSpan || !initializer) continue;
			const declaration: SemanticLocalDeclaration = {
				name,
				scope: 'component',
				componentName: state.currentComponentName,
				bindingId: `binding:${declarationSpan.start}:${declarationSpan.end}`,
				lexicalScopeId,
				declarationKind: 'function',
				declarationSpan,
				writeCount: 1,
				initializer,
			};
			const binding = { declaration, initializerNode: statement };
			state.componentLocalBindings.set(declaration.bindingId!, binding);
		}
	}

	resolveComponentLocalReferences(state, bodySpan);
}

function callbackInitializer(
	node: AnyNode | undefined,
	state: WalkState,
): SemanticLocalDeclaration['initializer'] | undefined {
	if (
		!node ||
		(node.type !== 'ArrowFunctionExpression' &&
			node.type !== 'FunctionExpression' &&
			node.type !== 'FunctionDeclaration')
	) {
		return undefined;
	}
	const span = sourceSpan(node, state.filename);
	if (!span) return undefined;
	const body = node.body as AnyNode | undefined;
	return {
		kind:
			node.type === 'ArrowFunctionExpression'
				? 'arrow-function'
				: node.type === 'FunctionExpression'
					? 'function-expression'
					: 'function-declaration',
		source: expressionSource(node, state.source),
		sourceSpan: span,
		...(body ? { bodySpan: sourceSpan(body, state.filename) } : {}),
		parameters: asNodes(node.params).map((parameter) =>
			expressionSource(parameter, state.source),
		),
	};
}

/**
 * Point every identifier use inside the component body at the component-local
 * declaration it refers to, and count the writes aimed at each declaration.
 *
 * The question is asked of yuku's resolved references rather than of a set of
 * names, because only resolution can tell a use of the component-local from a
 * use of a parameter, a block-scoped declaration, or a nested function's own
 * binding that shadows it. A reference belongs to a component-local exactly
 * when its symbol's first declaration site is the identifier the binding id was
 * minted from, so the two agree by construction rather than by name matching.
 */
function resolveComponentLocalReferences(state: WalkState, bodySpan: SourceSpan): void {
	const semantic = state.semantic();

	for (let referenceId = 0; referenceId < semantic.references.length; referenceId += 1) {
		const start = semantic.references[referenceId]!.node.start;
		const end = semantic.references[referenceId]!.node.end;
		if (start < bodySpan.start || end > bodySpan.end) continue;
		// A type-position use never reads or writes the value beside it.
		if (semantic.references[referenceId]!.inTypePosition) continue;

		const symbolId = semantic.references[referenceId]!.binding?.id ?? null;
		if (symbolId === null) continue;
		const declaration = semantic.bindings[symbolId]!.declarations[0]!;
		const binding = state.componentLocalBindings.get(
			`binding:${declaration.start}:${declaration.end}`,
		);
		if (!binding) continue;

		state.resolvedComponentLocalBindingsBySpan.set(
			`${start}:${end}`,
			binding.declaration.bindingId!,
		);
		if (semantic.references[referenceId]!.isWrite) {
			Object.assign(binding.declaration, {
				writeCount: (binding.declaration.writeCount ?? 0) + 1,
			});
		}
	}
}

function mergeComponentLocalDeclarations(state: WalkState): void {
	for (const binding of state.componentLocalBindings.values()) {
		const declaration = binding.declaration;
		const existing = state.graph.localDeclarations.find(
			(candidate) =>
				candidate.scope === 'component' &&
				candidate.componentName === declaration.componentName &&
				candidate.name === declaration.name,
		);
		if (existing) Object.assign(existing, declaration);
		else state.graph.localDeclarations.push(declaration);
	}
}

function walk(node: AnyNode | null | undefined, state: WalkState): void {
	if (!node || typeof node !== 'object') return;
	if (state.handledTemplateValues.has(node)) {
		for (const child of childNodes(node)) walk(child, state);
		return;
	}

	switch (node.type) {
		case 'Element':
		case 'JSXElement':
			collectElement(node, state, walk);
			return;
		case 'JSXExpressionContainer': {
			if (literalContainerText(node) !== null) break;
			const folded = state.deviceTarget?.foldedText(node as never, state as never);
			if (folded !== undefined) {
				state.foldedTexts.set(node, folded);
				return;
			}
			collectTemplateExpression(node.expression as AnyNode | undefined, state);
			break;
		}
		case 'VariableDeclaration':
			collectVariableDeclaration(node, state);
			break;
		case 'ExpressionStatement':
			collectUnboundSharedCall(node, state);
			break;
		case 'IfStatement':
			walk(node.test as AnyNode | undefined, state);
			withCreationSite(state, 'branch', () => {
				walk(node.consequent as AnyNode | undefined, state);
				walk(node.alternate as AnyNode | undefined, state);
			});
			return;
		case 'JSXIfExpression': {
			// Decided by target constants: the kept arm is ordinary markup and the others never existed.
			const folded = state.deviceTarget?.foldedIfArm(node as never, state as never);
			if (folded !== undefined) {
				if (folded !== null)
					for (const statement of armStatements(ifChainOf(node).arms[folded])) walkMarkupStatement(statement, state);
				return;
			}
			collectBranchSite(node, state);
			const site = lastBranchSiteId(state);
			const chain = ifChainOf(node);
			withArmScope(state, site, () => {
				for (const [arm, body] of chain.arms.entries()) {
					// Arm N holds when its own test does and every earlier test did not.
					const guards: ArmGuard[] = chain.tests
						.slice(0, Math.min(arm + 1, chain.tests.length))
						.flatMap((test, index) => (test ? [{ kind: 'if', test, holds: index === arm }] : []));
					withArm(state, site, arm, () =>
						withArmGuards(state, guards, () => walkBranch(body, state)),
					);
				}
			});
			if (chain.links.length === 0) collectConditionalBranchText(node, state);
			return;
		}
		case 'JSXSwitchExpression': {
			collectBranchSite(node, state);
			const site = lastBranchSiteId(state);
			walk(node.discriminant as AnyNode | undefined, state);
			const discriminant = node.discriminant as AnyNode | undefined;
			const caseTests = asNodes(node.cases).flatMap((switchCase) =>
				switchCase.test ? [switchCase.test as AnyNode] : [],
			);
			withArmScope(state, site, () => {
				for (const [arm, switchCase] of asNodes(node.cases).entries()) {
					walk(switchCase.test as AnyNode | undefined, state);
					const caseBranchId = `branch:${state.nextBranchId++}`;
					const caseTest = switchCase.test as AnyNode | undefined;
					const guard: ArmGuard | undefined =
						discriminant &&
						(caseTest
							? { kind: 'case', discriminant, test: caseTest }
							: { kind: 'default', discriminant, tests: caseTests });
					state.currentBranchScopeIds.push(caseBranchId);
					withArm(state, site, arm, () =>
						withArmGuard(state, guard, () =>
							withCreationSite(state, 'arm', () => {
								for (const caseChild of asNodes(switchCase.consequent)) {
									state.armBodyStatements.add(caseChild);
									walkMarkupStatement(caseChild, state);
								}
							}),
						),
					);
					state.currentBranchScopeIds.pop();
				}
			});
			return;
		}
		case 'JSXForExpression':
			const repeatIndex = collectKeyedRepeat(node, state);
			const repeat = repeatIndex === null ? null : state.graph.keyedRepeats[repeatIndex];
			if (repeat) {
				state.currentKeyedRepeatScopeIds.push(repeat.id);
				const left = node.left as AnyNode | undefined;
				if (typeof left?.start === 'number' && typeof left.end === 'number')
					state.keyedRepeatItemSpans.set(repeat.id, { start: left.start, end: left.end });
				const index = node.index as AnyNode | undefined;
				const collection = node.right as AnyNode | undefined;
				if (index?.type === 'Identifier' && collection)
					state.keyedRepeatIndexes.set(repeat.id, { index, collection });
			}
			// A row's reads belong to the row template, not to any arm around it.
			const outerGuards = state.currentArmGuards;
			state.currentArmGuards = [];
			withArmScope(state, null, () => {
				for (const child of childNodes(node)) {
					if (child === node.body)
						withCreationSite(state, 'row', () => walk(child, state));
					else walk(child, state);
				}
			});
			state.currentArmGuards = outerGuards;
			if (repeat) state.currentKeyedRepeatScopeIds.pop();
			attachKeyedRepeatRowHost(node, state, repeatIndex);
			return;
		case 'ForStatement':
			withCreationSite(state, 'loop', () => {
				for (const child of childNodes(node)) {
					walk(child, state);
				}
			});
			return;
		case 'ArrowFunctionExpression':
		case 'FunctionExpression':
		case 'FunctionDeclaration':
			if (node.type === 'FunctionDeclaration' && state.currentFunctionSite === null)
				collectBodyFunctionDeclaration(node, state);
			withFunctionSite(state, state.currentHostNodeId ? 'handler' : 'helper', () => {
				withCreationSite(state, state.currentHostNodeId ? 'handler' : 'helper', () => {
					for (const child of childNodes(node)) {
						walk(child, state);
					}
				});
			});
			return;
		case 'AssignmentExpression':
			collectAssignment(node, state);
			collectExpressionReads(node, state);
			// `a = (b = 1)` writes twice, and a function in the value writes when it runs.
			collectWritesIn(node.right as AnyNode | undefined, state);
			return;
		case 'UpdateExpression':
			collectUpdate(node, state);
			collectExpressionReads(node.argument as AnyNode | undefined, state);
			return;
		case 'UnaryExpression':
			if (node.operator === 'delete') {
				collectDelete(node, state);
				collectExpressionReads(node, state);
				return;
			}
			break;
		case 'CallExpression':
			collectCollectionCall(node, state);
			collectObjectAssign(node, state);
			collectPassedStateWrites(node, state);
			if (getFrameworkApiForCall(node, state.frameworkApiImports) === 'computed') {
				const [body, ...rest] = asNodes(node.arguments);
				withFunctionSite(state, 'computed', () => {
					withCreationSite(state, 'computed', () => walk(body, state));
				});
				for (const argument of rest) walk(argument, state);
				return;
			}
			break;
		case 'TryStatement':
		case 'JSXTryExpression':
			collectAsyncBoundary(node, state, walk);
			return;
	}

	for (const child of childNodes(node)) {
		walk(child, state);
	}
}

// How the module exports a component, so an importer can match its own local
// name (or a barrel export name) back to the declared component.
function componentExportName(statement: AnyNode, componentName: string): string | null {
	if (statement.type === 'ExportDefaultDeclaration') return 'default';
	return statement.type === 'ExportNamedDeclaration' ? componentName : null;
}

function exportedVariableNames(statements: ReadonlyArray<AnyNode>): ReadonlyArray<string> {
	return statements.flatMap((statement) =>
		statement.type === 'ExportNamedDeclaration'
			? asNodes((statement.declaration as AnyNode | undefined)?.declarations).flatMap(
					(declarator) => getIdentifierName(declarator.id as AnyNode | undefined) ?? [],
				)
			: [],
	);
}

function namesExportedLater(
	statements: ReadonlyArray<AnyNode>,
): ReadonlyMap<string, ReadonlyArray<string>> {
	const names = new Map<string, string[]>();
	const add = (local: AnyNode | undefined, exported: string | null | undefined) => {
		const name = getIdentifierName(local);
		if (name && exported) names.set(name, [...(names.get(name) ?? []), exported]);
	};
	for (const statement of statements) {
		if (statement.type === 'ExportDefaultDeclaration')
			add(statement.declaration as AnyNode | undefined, 'default');
		if (statement.type !== 'ExportNamedDeclaration' || statement.source) continue;
		for (const specifier of asNodes(statement.specifiers))
			add(
				specifier.local as AnyNode | undefined,
				exportSpecifierName(specifier.exported as AnyNode | undefined),
			);
	}
	return names;
}

// `const checkbox = { root: CheckboxRoot }` lets <checkbox.root /> collapse to CheckboxRoot.
function collectMemberTagTargets(statements: ReadonlyArray<AnyNode>, state: WalkState): void {
	for (const statement of statements) {
		const declaration =
			statement.type === 'ExportNamedDeclaration'
				? ((statement.declaration as AnyNode | undefined) ?? statement)
				: statement;
		if (declaration.type !== 'VariableDeclaration') continue;

		for (const declarator of asNodes(declaration.declarations)) {
			const objectName = getIdentifierName(declarator.id as AnyNode | undefined);
			const init = declarator.init as AnyNode | undefined;
			if (!objectName || init?.type !== 'ObjectExpression') continue;

			for (const property of asNodes(init.properties)) {
				if (property.type !== 'Property' && property.type !== 'ObjectProperty') continue;
				const key = getIdentifierName(property.key as AnyNode | undefined);
				const target = getIdentifierName(property.value as AnyNode | undefined);
				if (key && target) state.memberTagTargets.set(`${objectName}.${key}`, target);
			}
		}
	}
}

// Fail-loud placeholder for TSRX submodules until the host boundary decision
// in docs/specs/framework/08-deferred-decisions.md is accepted and implemented.
function collectSubmoduleDiagnostics(statement: AnyNode, state: WalkState): void {
	const declaration =
		statement.type === 'ExportNamedDeclaration'
			? ((statement.declaration as AnyNode | undefined) ?? statement)
			: statement;

	if (declaration.type === 'TSModuleDeclaration') {
		const name = getIdentifierName(declaration.id as AnyNode | undefined) ?? 'unknown';
		state.graph.diagnostics.push(
			submoduleUnsupportedDiagnostic('module-block', name, declaration, state.filename),
		);
		return;
	}

	if (statement.type === 'ImportDeclaration') {
		const source = statement.source as AnyNode | undefined;
		if (source?.type === 'Identifier') {
			const name = getIdentifierName(source) ?? 'unknown';
			state.graph.diagnostics.push(
				submoduleUnsupportedDiagnostic(
					'identifier-import',
					name,
					statement,
					state.filename,
				),
			);
		}
	}
}

function walkBranch(node: AnyNode | undefined, state: WalkState): void {
	if (!node) return;
	const branchId = `branch:${state.nextBranchId++}`;
	state.currentBranchScopeIds.push(branchId);
	withCreationSite(state, 'arm', () => {
		if (node.type === 'BlockStatement') {
			for (const statement of asNodes(node.body)) {
				state.armBodyStatements.add(statement);
				walkMarkupStatement(statement, state);
			}
			return;
		}
		walkMarkupStatement(node, state);
	});
	state.currentBranchScopeIds.pop();
}

// Only for positions where markup takes statements: there a bare `{expr}` has
// the shape of a block holding one expression statement, while the same shape
// inside a handler body is a real block. The spec spells such an arm with a
// fragment, so recognising it here is how the refusal finds it.
function walkMarkupStatement(node: AnyNode | undefined, state: WalkState): void {
	if (!node) return;
	const interpolated = markupInterpolationExpression(node);
	if (interpolated) {
		state.graph.diagnostics.push(
			bareArmInterpolationDiagnostic({
				expressionSource: expressionSource(interpolated, state.source),
				node: interpolated,
				filename: state.filename,
			}),
		);
		collectTemplateExpression(interpolated, state);
		walk(interpolated, state);
		return;
	}
	walk(node, state);
}

function lastBranchSiteId(state: WalkState): string | null {
	return state.graph.branchSites[state.graph.branchSites.length - 1]?.id ?? null;
}

function withArmScope(state: WalkState, branchSiteId: string | null, run: () => void): void {
	const previous = state.currentArmScope;
	state.currentArmScope = branchSiteId
		? { branchSiteId, hostNodeId: state.currentHostNodeId }
		: null;
	if (branchSiteId) state.currentBranchSiteIds.push(branchSiteId);
	run();
	if (branchSiteId) state.currentBranchSiteIds.pop();
	state.currentArmScope = previous;
}

function withArm(state: WalkState, branchSiteId: string | null, arm: number, run: () => void): void {
	if (branchSiteId) state.currentBranchArms.push({ branchSiteId, arm });
	run();
	if (branchSiteId) state.currentBranchArms.pop();
}

function withArmGuards(state: WalkState, guards: ReadonlyArray<ArmGuard>, run: () => void): void {
	state.currentArmGuards.push(...guards);
	run();
	state.currentArmGuards.length -= guards.length;
}

function withArmGuard(state: WalkState, guard: ArmGuard | undefined, run: () => void): void {
	if (guard) state.currentArmGuards.push(guard);
	run();
	if (guard) state.currentArmGuards.pop();
}

function withCreationSite(
	state: WalkState,
	site: NonNullable<WalkState['currentCreationSite']>,
	run: () => void,
): void {
	const previous = state.currentCreationSite;
	state.currentCreationSite = previous ?? site;
	run();
	state.currentCreationSite = previous;
}

function collectBodyFunctionDeclaration(node: AnyNode, state: WalkState): void {
	const id = node.id as AnyNode | undefined;
	const name = getIdentifierName(id);
	if (!id || !name) return;
	state.graph.localBindings.push({
		name,
		...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
		kind: 'function',
		sourceSpan: sourceSpan(id, state.filename),
	});
}

function withFunctionSite(
	state: WalkState,
	site: NonNullable<WalkState['currentFunctionSite']>,
	run: () => void,
): void {
	const previous = state.currentFunctionSite;
	state.currentFunctionSite = site;
	run();
	state.currentFunctionSite = previous;
}

function addressStepsField(steps: ModuleGraphInterfaceElementCount): {
	readonly addressSteps?: number;
} {
	return typeof steps === 'number' ? { addressSteps: steps } : {};
}

// Read by the bundler, which installs the async planes in every module that serves or composes async values.
function moduleAsyncPlanes(
	graph: SemanticGraphArtifact,
	imported: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
): ModuleAsyncPlanes | undefined {
	const computed = graph.graphBindings.filter((binding) => binding.kind === 'computed');
	const fromImports = Object.values(imported ?? {}).map((module) => module?.asyncPlanes ?? {});
	const async =
		computed.some((binding) => binding.async === true) ||
		fromImports.some((planes) => planes.async);
	if (!async) return undefined;
	const held =
		fromImports.some((planes) => planes.held) ||
		pairedAsyncValues(new Map(computed.map((binding) => [binding.id, binding])), [
			...computed.map((binding) => (binding.dependencies ?? []).map((read) => read.graphNodeId)),
			...componentEdgeReads(graph.componentEdges),
		]).size > 0;
	const bindings = new Map(computed.map((binding) => [binding.id, binding]));
	const chain =
		fromImports.some((planes) => planes.chain) ||
		[...resolveBoundaryRunners(graph).values()].some((runner) =>
			showsAsyncChain(bindings, runner.reads.map((read) => read.graphNodeId)),
		);
	return { async: true, ...(held ? { held: true as const } : {}), ...(chain ? { chain: true as const } : {}) };
}
