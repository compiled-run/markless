import { markUnshownBrowserWrites } from './browser-object-writes.ts';
import { collectBodyTimers } from './body-timers.ts';
import { collectElementNesting } from './element-nesting.ts';
import { collectIgnoredPageTitles } from './page-titles.ts';
import { collectStorageLookups } from './storage-lookup.ts';
import { collectServedValueReads, componentPropReadsOf, propReadsField } from './served-value-reads.ts';
import { parseModule } from '../../js-ast.ts';
import type { FunctionDeclaration, Node, Program, ProgramStatement } from '@markless/yuku/yuku';
import type { JSXCodeBlock } from '@markless/yuku';
import { childNodes, getIdentifierName, isFunctionNode } from '../../ast/nodes.ts';
import { componentExportNames, renamedComponent } from '../../ast/component-exports.ts';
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
import { ownedProgram } from './shared-ast.ts';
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
import { ownIdDiagnostics } from './own-id-diagnostics.ts';
import { collectOwnIds } from './own-ids.ts';
import {
	componentsWithBehaviorCallbacks, componentsWithBehaviors,
	componentsWithBlocks,
	componentsWithEditRecords,
	componentsWithRowBehaviors,
	componentsWithRows,
	componentsWithIdleRecords,
	componentsWithLiveShared,
	componentsWithSharedRecords,
	componentsWithOverlays,
	componentsWithPendingArms,
	componentsWithUpdateMoments,
	componentsSeedingShared,
	componentsWithWidgets,
	placesComponentWithBlocks,
	innerWaits,
	type InnerWaits,
} from './idle-records.ts';
import { readGivenCallbacks } from './callback-tests.ts';
import { testedCallbackProps } from './level-callbacks.ts';
import { collectComponentPropSpends, collectElementRosterCounts } from './roster-count.ts';
import { collectElementRosterPositions } from './roster-position.ts';
import { reachedSpreadHosts } from './spread-hosts.ts';
import { moduleRelayedProps, relayCancelDiagnostics } from './relayed-props.ts';
import { callbackProps } from './level-callbacks.ts';
import { followPropsInLevelHandlers } from './level-prop-reads.ts';
import {
	callbackPropsFields,
	callbackSlotPropsField,
	handTestedCallbacks,
	relayWidgetCallbackProps,
} from './widget-callback-relays.ts';
import { elementOnlyAttributeDiagnostics } from './element-only-attributes.ts';
import { armMaterialField } from './arm-material.ts';
import { componentConstructReach, componentRootBoundary, rowHolds } from '../construct-reach.ts';
import { componentEdgeReads, pairedAsyncValues, showsAsyncChain } from '../paired-async-values.ts';
import {
	chunkElementCount,
	componentAddressSteps,
	projectionPlacementFields,
} from './projection-placement.ts';
import {
	declarationOf,
	getComponentFunction,
	literalContainerText,
	markupInterpolationExpression,
	moduleComponents,
	tsrxNode,
} from '../../ast/tsrx.ts';
import {
	collectConditionalBranchText,
	collectElement,
	collectElementHandleDiagnostics,
	collectMaybeAbsentElementHandles,
	collectTemplateExpression,
} from './collect-elements.ts';
import { blockCancelFacts } from './block-cancels.ts';
import { closedRowListFacts } from './closed-row-lists.ts';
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
import {
	bareArmInterpolationDiagnostic,
	submoduleUnsupportedDiagnostic,
} from './diagnostics.ts';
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
} from './collect-state.ts';
import { moduleHandlerProps } from './handler-props.ts';
import { componentPropCopies } from './prop-copies.ts';
import { importedEdgeComponent } from '../link/component-target.ts';
import {
	createMutableSemanticGraphArtifact,
	createWalkState,
	type ArmGuard,
	type WalkState,
} from './types.ts';
import { collectSemanticMarkup, componentStyleScopeClass } from './collect-markup.ts';
import { moduleIdOf } from '../../module-id.ts';
import { collectAwaitedInBody } from './awaited-in-body.ts';
import { collectBodyStateChanges, inlineNestedTemplateLocals, reportShownChangesNotRepeated } from './render-local-inline.ts';
import { readsHidingName } from './row-body-names.ts';
import { collectComponentsWithoutBlock } from './component-without-block.ts';
import { collectLooseElements } from './loose-elements.ts';
import { collectDirectEvalDiagnostics } from './direct-eval.ts';
import { collectMarkupInCode, collectMarkupOutsideComponents, holdsMarkup } from './markup-in-code.ts';
import { collectRenderPropCallDiagnostics } from './render-prop-calls.ts';
import { parameterPropertyDiagnostics } from './parameter-properties.ts';
import { mintAsyncBoundaryGates, mintGatesForInnerWaits, resolveBoundaryRunners } from '../public-render/boundary-runner.ts';
import { pairRowCollectionsWithRowValues } from './row-collection-pairs.ts';
import { componentsWithRejectingHandlers, keepRejectingChildCatches } from './rejecting-handlers.ts';
import {
	collectAsyncInputBesideValueDiagnostics,
	markBoundFieldWrites,
	markFieldFollows,
	markNumberFields,
	markNotedFieldWrites,
	markControlWrittenInputs,
	collectManagedAriaBusyDiagnostics,
} from './async-refresh-facts.ts';
import { collectSubmitHoldFacts } from './submit-hold-marks.ts';
import { reportSharedCallSites } from './shared-call-sites.ts';
import { collectInPlaceForms } from './in-place-forms.ts';
import { buildResultImports, collectBuildResultCalls } from './build-results.ts';
import { serverOnlyPropReads } from './server-only-prop-reads.ts';
import { makesWatchedCall } from './watched-prop-calls.ts';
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
	const program = parseModule(input.source, input.filename);
	const statements = program.body;
	const moduleId = moduleIdOf(input);
	const graph = createMutableSemanticGraphArtifact(input.filename, moduleId);
	graph.diagnostics.push(
		...collectUiImportShapeDiagnostics({
			statements: program.body,
			source: input.source,
			filename: input.filename,
		}),
		...parameterPropertyDiagnostics(program, input.source, input.filename),
	);
	const apiSources = frameworkApiSources(input.additionalFrameworkApiSources);
	graph.moduleImports.push(...collectModuleImports(program.body, apiSources));
	graph.importOrder = collectImportOrder(program.body);
	const frameworkApiImports = collectImports(program.body, apiSources);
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
	if (input.authoredPositions) graph.authoredTexts = {};
	const withoutBlock = collectComponentsWithoutBlock(program, input.source, input.filename);
	state.componentsWithoutBlock = withoutBlock.names;
	graph.diagnostics.push(...withoutBlock.diagnostics);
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
	if (input.documentTitle)
		graph.diagnostics.push(...collectIgnoredPageTitles(state.semantic(), input.filename));
	collectMemberTagTargets(program, state);
	for (const statement of statements) {
		const declaration = declarationOf(statement);
		if (declaration.type !== 'FunctionDeclaration' || getComponentFunction(statement)) continue;
		if (declaration.id) state.helperFunctions.set(declaration.id.name, declaration);
	}
	if (NATIVE_FACTS && state.nativeFacts) {
		const facts = nativeCollectors(state.nativeFacts);
		graph.moduleFunctions = facts.moduleFunctions(statements, state.helperFunctions);
		graph.moduleConstants = facts.moduleConstants(
			statements,
			namesMutatedInModule(ownedProgram(state, state.source, state.filename)),
			state.filename,
		);
	}
	graph.moduleGraphInterface = collectModuleGraphInterface({ statements, state });
	const outside = collectMarkupOutsideComponents({ program, source: state.source, filename: input.filename });
	if (outside.length > 0) graph.markupOutsideComponents = outside;

	for (const statement of statements) {
		collectModuleScopeGraphCreation(statement, state);
		collectSubmoduleDiagnostics(statement, state);
	}

	graph.diagnostics.push(...collectLooseElements({ statements, source: state.source, filename: input.filename }));

	collectSharedDefinitionDependencies(statements, state);
	collectSharedFactoryGraph(statements, state, walk);
	collectSharedCallbackInvocations(statements, state);

	const deviceObjects = state.deviceTarget?.collectDeviceObjects(program, state) ?? [];
	if (deviceObjects.length > 0) graph.deviceObjects = deviceObjects;
	const absentComponents =
		state.deviceTarget?.componentsAbsentOnTarget(program, state) ?? new Set<string>();
	const bodyStatementReads: BodyStatementReads[] = [];
	const componentNames = componentExportNames(program);
	for (const componentFunction of moduleComponents(program)) {
		if (absentComponents.has(componentFunction.name)) continue;

		const [exportName, ...otherNames] = componentNames.get(componentFunction.name) ?? [];
		graph.components.push({
			name: componentFunction.name,
			...(exportName ? { exportName } : {}),
			...(otherNames.length > 0 ? { otherExportNames: otherNames } : {}),
			...(NATIVE_FACTS && state.nativeFacts
				? {
						native: nativeCollectors(state.nativeFacts).component(
							componentFunction.node,
							(call, api) =>
								getFrameworkApiForCall(call, state.frameworkApiImports) === api,
						),
					}
				: {}),
		});
		const previousComponentName = state.currentComponentName;
		const previousComponentId = state.currentComponentId;
		const previousBodyStart = state.currentComponentBodyStart;
		const previousStyleScopeClass = state.currentStyleScopeClass;
		const { node: component, block } = componentFunction;
		state.currentComponentName = componentFunction.name;
		state.currentComponentId = `component:${component.start}:${component.end}`;
		state.currentComponentBodyStart = block.start;
		state.currentStyleScopeClass = componentStyleScopeClass(component, input.filename, moduleId);
		prepareComponentLocalBindings(block, state);
		collectComponentProps(componentFunction, state);
		collectDirectSharedReferences(component, state);
		walk(block, state);
		reportShownChangesNotRepeated(component, state);
		const awaited = collectAwaitedInBody(block, state);
		if (awaited.length > 0) graph.awaitedInBody = [...(graph.awaitedInBody ?? []), ...awaited];
		collectBodyStateChanges(block, state);
		bodyStatementReads.push(...collectBodyStatementReads(component, state));
		graph.diagnostics.push(
			...collectDirectEvalDiagnostics({
				program,
				component,
				componentName: componentFunction.name,
				filename: input.filename,
			}),
			...collectMarkupInCode({
				block,
				source: state.source,
				filename: input.filename,
				reported: state.handledTemplateValues,
			}),
			...(state.target === 'web'
				? collectBodyTimers(component, state.semantic(), input.filename)
				: []),
		);
		mergeComponentLocalDeclarations(state);
		state.currentComponentName = previousComponentName;
		state.currentComponentId = previousComponentId;
		state.currentComponentBodyStart = previousBodyStart;
		state.currentStyleScopeClass = previousStyleScopeClass;
	}

	graph.diagnostics.push(...collectRenderPropCallDiagnostics(state));
	collectDirectSharedReferencesOutsideComponents(statements, state);
	reportSharedCallSites(statements, state);
	collectSharedCallbackBindings(state);
	const callbacks = callbackProps(state, graph.componentEdges, state.importedModuleInterfaces);
	relayWidgetCallbackProps({
		callbackProps: callbacks,
		componentEdges: graph.componentEdges,
		componentPropBindings: graph.componentPropBindings,
		sharedCallbackBindings: graph.sharedCallbackBindings,
		importedModuleInterfaces: state.importedModuleInterfaces,
	});
	followPropsInLevelHandlers(state, callbacks);
	collectImplicitFamilyScopeDiagnostics(state);
	collectComputedWriteDiagnostics(state);
	markUnshownBrowserWrites(state);
	finalizeComputedDependencies(state);
	readGivenCallbacks(state, callbacks.called);
	const testedCallbacks = testedCallbackProps(
		graph.callbackTests ?? {},
		callbacks.level,
		graph.componentEdges,
		state.importedModuleInterfaces,
	);
	handTestedCallbacks({
		componentEdges: graph.componentEdges,
		componentPropBindings: graph.componentPropBindings,
		importedModuleInterfaces: state.importedModuleInterfaces,
		called: callbacks.called,
		tested: testedCallbacks,
	});
	const servedReadContext = {
		semantic: state.semantic(),
		componentEdges: graph.componentEdges,
		importedModuleInterfaces: state.importedModuleInterfaces,
	};
	collectServedValueReads(graph, servedReadContext);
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
		graph.webDeviceEdits = state.deviceTarget?.collectWebDeviceAbsence(program, state);
	if (input.buildResults) {
		graph.buildResultCalls = collectBuildResultCalls(program, input.source, input.buildResults);
		graph.moduleImports.push(...buildResultImports(graph.buildResultCalls));
	}
	graph.markup = collectSemanticMarkup({
		ast: program,
		source: input.source,
		filename: input.filename,
		moduleId,
		graph,
		hostIds: state.hostIds,
		nestedLocalSource: (expression, inRow) => inlineNestedTemplateLocals(expression, state, inRow),
		readsHidingName: (expression) => readsHidingName(expression, state),
		nativeFacts: NATIVE_FACTS ? state.nativeFacts : null,
		foldedIfs: state.foldedIfs,
		foldedTexts: state.foldedTexts,
		valueTextareas: state.valueTextareas,
		absentComponents,
		scriptRenderedExports: input.scriptRenderedExports,
	});
	const waits = innerWaits(graph, input.importedModuleInterfaces);
	mintGatesForInnerWaits(graph, waits.showing);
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
	const spreadHosts = reachedSpreadHosts({
		components: graph.components,
		componentEdges: graph.componentEdges,
		chunks: graph.markup.chunks,
		importedModuleInterfaces: input.importedModuleInterfaces,
		alwaysShown: childrenAlways.chunk,
	});
	collectMaybeAbsentElementHandles(graph, elementHandleFacts, childrenAlways);
	if (state.target === 'web') markNotedFieldWrites(graph, state.hostParents, state.semantic);
	const propCopies = componentPropCopies(graph, state.semantic, input.importedModuleInterfaces);
	if (state.target === 'web')
		markFieldFollows(graph, state.semantic, (edge) =>
			edge.importSource
				? (importedEdgeComponent(edge, input.importedModuleInterfaces?.[edge.importSource])?.propCopies ?? [])
				: propCopies(edge.childComponentName),
		);
	if (state.target === 'web') markNumberFields(graph, state.semantic);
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
	for (const [at, repeat] of graph.keyedRepeats.entries()) {
		const rowChunkId = `repeat:${repeat.id}:row`;
		graph.keyedRepeats[at] = {
			...repeat,
			...(chunkRootIsOneElement(constructReachInput, rowChunkId) ? {} : { rowRange: true as const }),
			...rowHoldsField(rowHolds(constructReachInput, rowChunkId)),
		};
	}
	// Published for a module that routes a roster count into one of these props:
	// the count is a placeholder until the page composes, and only this module
	// knows what its own components do with the value once it lands.
	const propSpends = collectComponentPropSpends(state);
	const handlerProps = moduleHandlerProps(state);
	const rejectingHandlers = componentsWithRejectingHandlers(graph, input.importedModuleInterfaces);
	const planes = moduleAsyncPlanes(graph, input.importedModuleInterfaces, waits);
	const idleComponents = componentsWithIdleRecords(graph, input.importedModuleInterfaces);
	const editComponents = componentsWithEditRecords(graph, input.importedModuleInterfaces);
	const overlayComponents = componentsWithOverlays(graph, input.importedModuleInterfaces);
	const ownIds = collectOwnIds(graph, input.importedModuleInterfaces);
	if (!(NATIVE_FACTS && state.nativeFacts)) graph.diagnostics.push(...ownIdDiagnostics(graph, ownIds));
	const blockComponents = componentsWithBlocks(graph, input.importedModuleInterfaces);
	const pendingArmComponents = componentsWithPendingArms(graph, input.importedModuleInterfaces);
	const behaviorComponents = componentsWithBehaviors(graph, state.attachComponentNames, input.importedModuleInterfaces);
	const rowBehaviorComponents = componentsWithRowBehaviors(graph, state.rowAttachComponentNames, input.importedModuleInterfaces);
	const behaviorCallbackComponents = componentsWithBehaviorCallbacks(
		graph,
		state.behaviorCallbackComponentNames,
		input.importedModuleInterfaces,
	);
	const momentComponents = componentsWithUpdateMoments(graph, input.importedModuleInterfaces);
	const blockCancels = blockCancelFacts(graph, childrenAlways, input.importedModuleInterfaces);
	const liveSharedComponents = componentsWithLiveShared(graph, input.importedModuleInterfaces);
	const rowComponents = componentsWithRows(graph, input.importedModuleInterfaces);
	const closedRowLists = closedRowListFacts(graph, input.importedModuleInterfaces);
	const sharedRecordComponents = componentsWithSharedRecords(graph, input.importedModuleInterfaces);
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
		...graph.components.flatMap((component) => [component.exportName, ...(component.otherExportNames ?? [])]),
		...graph.moduleGraphInterface.exports.map((entry) => entry.exportName),
	]);
	const nesting =
		state.target === 'web'
			? collectElementNesting({
					program,
					source: input.source,
					filename: input.filename,
					componentEdges: graph.componentEdges,
					importedModuleInterfaces: input.importedModuleInterfaces,
				})
			: undefined;
	graph.diagnostics.push(...(nesting?.diagnostics ?? []));
	const otherExports = state
		.semantic()
		.exports.filter((entry) => !entry.typeOnly && !entry.specifier)
		.map((entry) => entry.name ?? 'default')
		.filter((name) => !listedExports.has(name));
	graph.moduleGraphInterface = {
		...graph.moduleGraphInterface,
		...(sharedDefinitions.length > 0 ? { sharedDefinitions } : {}),
		...(otherExports.length > 0 ? { otherExports } : {}),
		...(planes ? { asyncPlanes: planes } : {}),
		...(idleComponents.size > 0 ? { idleRecords: true as const } : {}),
		...(editComponents.size > 0 ? { editRecords: true as const } : {}),
		...(overlayComponents.size > 0 ? { overlayRecords: true as const } : {}),
		...(pendingArmComponents.size > 0 ? { pendingArms: true as const } : {}),
		...(placesComponentWithBlocks(graph, input.importedModuleInterfaces) ? { placedBlocks: true as const } : {}),
		...(behaviorComponents.size > 0 ? { behaviorRecords: true as const } : {}),
		...(rowBehaviorComponents.size > 0 ? { rowBehaviors: true as const } : {}),
		...(behaviorCallbackComponents.size > 0 ? { behaviorCallbacks: true as const } : {}),
		...(momentComponents.size > 0 ? { updateMoments: true as const } : {}),
		...(blockCancels.inBlock.size > 0
			? { blockCancels: [...new Set([...blockCancels.inBlock.values()].flatMap((names) => [...names]))].sort() }
			: {}),
		...(closedRowLists.inRow ? { closedRowLists: true as const } : {}),
		...(graph.components.some((component) => spreadHosts(component.name).some((host) => host.late))
			? { lateSpreads: true as const }
			: {}),
		...(state.bindsElementProperty ? { elementProperties: true as const } : {}),
		...(liveSharedComponents.size > 0 ? { liveShared: true as const } : {}),
		...(sharedRecordComponents.size > 0 ? { holdsShared: true as const } : {}),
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
						...(component.otherExportNames ? { otherExportNames: component.otherExportNames } : {}),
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
						...rowHoldsField(rowHolds(constructReachInput, root.id, 'any')),
						...(componentRootBoundary(constructReachInput, root.id)
							? { rootBoundary: true as const }
							: {}),
						...(spreadHosts(component.name).length > 0 ? { spreadHosts: spreadHosts(component.name) } : {}),
						...(relayedProps.get(component.name)?.size
							? { relayedProps: [...relayedProps.get(component.name)!].sort() }
							: {}),
						...callbackSlotPropsField(graph.sharedCallbackBindings, component.name),
						...callbackPropsFields(callbacks, testedCallbacks, component.name),
						...(childrenAlways.component(component.name)
							? { childrenAlwaysRendered: true as const }
							: {}),
						...nesting?.fields(component.name),
						...projectionPlacementFields({
							chunks: graph.markup.chunks,
							branchSites: graph.branchSites,
							componentEdges: graph.componentEdges,
							importedModuleInterfaces: input.importedModuleInterfaces,
							componentName: component.name,
							rootChunkId: root.id,
						}),
						...armMaterialField(graph, component.name, chunks),
						...propReadsField(componentPropReadsOf(servedReadContext, component.name)),
						...(rejectingHandlers.has(component.name) ? { rejectingHandlers: true as const } : {}),
						...(idleComponents.has(component.name) ? { idleRecords: true as const } : {}),
						...(editComponents.has(component.name) ? { editRecords: true as const } : {}),
						...(overlayComponents.has(component.name) ? { overlayRecords: true as const } : {}),
						...(ownIds.ofComponent(component.name).length > 0
							? { ownIds: ownIds.ofComponent(component.name) }
							: {}),
						...(ownIds.withoutOwnId(component.name).length > 0
							? { withoutOwnId: ownIds.withoutOwnId(component.name) }
							: {}),
						...(ownIds.namesElements(component.name).length > 0
							? { namesElements: ownIds.namesElements(component.name) }
							: {}),
						...(ownIds.startedBy(component.name).length > 0
							? { startsWidgets: ownIds.startedBy(component.name) }
							: {}),
						...(pendingArmComponents.has(component.name) ? { pendingArms: true as const } : {}),
						...(waits.components.has(component.name) ? { blockingTry: true as const } : {}),
						...(blockComponents.has(component.name) ? { blocks: true as const } : {}),
						...(behaviorComponents.has(component.name) ? { behaviorRecords: true as const } : {}),
						...(rowBehaviorComponents.has(component.name) ? { rowBehaviors: true as const } : {}),
						...(behaviorCallbackComponents.has(component.name) ? { behaviorCallbacks: true as const } : {}),
						...(momentComponents.has(component.name) ? { updateMoments: true as const } : {}),
						...(blockCancels.cancels.has(component.name)
							? { cancels: [...blockCancels.cancels.get(component.name)!].sort() }
							: {}),
						...(blockCancels.relays.has(component.name)
							? { blockRelays: [...blockCancels.relays.get(component.name)!].sort() }
							: {}),
						...(blockCancels.takesFieldKeys.has(component.name) ? { takesFieldKeys: true as const } : {}),
						...(blockCancels.inBlock.has(component.name)
							? { blockCancels: [...blockCancels.inBlock.get(component.name)!].sort() }
							: {}),
						...(liveSharedComponents.has(component.name) ? { liveShared: true as const } : {}),
						...(rowComponents.has(component.name) ? { rows: true as const } : {}),
						...(closedRowLists.components.has(component.name) ? { closedLists: true as const } : {}),
						...(closedRowLists.childrenInRows.has(component.name) ? { childrenInRows: true as const } : {}),
						...(sharedRecordComponents.has(component.name) ? { holdsShared: true as const } : {}),
						...(widgetComponents.has(component.name) ? { widgets: true as const } : {}),
						...(seedingComponents.has(component.name) ? { sharedSeeds: true as const } : {}),
						...(propCopies(component.name).length > 0 ? { propCopies: propCopies(component.name) } : {}),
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
				...(declared.watchedCalls &&
				makesWatchedCall(state.semantic(), declarations, declared.propName, declared.watchedCalls)
					? { watchedCall: true as const }
					: {}),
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

function prepareComponentLocalBindings(body: JSXCodeBlock, state: WalkState): void {
	state.componentLocalBindings = new Map();
	state.resolvedComponentLocalBindingsBySpan = new Map();
	const bodySpan = sourceSpan(body, state.filename);
	if (!state.currentComponentName) return;
	const lexicalScopeId = `scope:${bodySpan.start}:${bodySpan.end}`;

	for (const statement of body.body) {
		if (statement.type === 'VariableDeclaration') {
			for (const { id, init: initializerNode } of statement.declarations) {
				if (id.type !== 'Identifier') continue;
				const declarationSpan = sourceSpan(id, state.filename);
				const initializer = callbackInitializer(initializerNode, state);
				const declaration: SemanticLocalDeclaration = {
					name: id.name,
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
					...(initializer && initializerNode ? { initializerNode } : {}),
				};
				state.componentLocalBindings.set(declaration.bindingId!, binding);
			}
			continue;
		}

		if (statement.type === 'FunctionDeclaration') {
			const { id } = statement;
			const initializer = callbackInitializer(statement, state);
			if (!id || !initializer) continue;
			const declarationSpan = sourceSpan(id, state.filename);
			const declaration: SemanticLocalDeclaration = {
				name: id.name,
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
	node: Node | null,
	state: WalkState,
): SemanticLocalDeclaration['initializer'] | undefined {
	if (!isFunctionNode(node)) return undefined;
	return {
		kind:
			node.type === 'ArrowFunctionExpression'
				? 'arrow-function'
				: node.type === 'FunctionExpression'
					? 'function-expression'
					: 'function-declaration',
		source: expressionSource(node, state.source),
		sourceSpan: sourceSpan(node, state.filename),
		...(node.body ? { bodySpan: sourceSpan(node.body, state.filename) } : {}),
		parameters: node.params.map((parameter) => expressionSource(parameter, state.source)),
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

	for (const reference of semantic.references) {
		const { start, end } = reference.node;
		if (start < bodySpan.start || end > bodySpan.end) continue;
		// A type-position use never reads or writes the value beside it.
		if (reference.inTypePosition || !reference.binding) continue;

		const declaration = reference.binding.declarations[0]!;
		const binding = state.componentLocalBindings.get(
			`binding:${declaration.start}:${declaration.end}`,
		);
		if (!binding) continue;

		state.resolvedComponentLocalBindingsBySpan.set(
			`${start}:${end}`,
			binding.declaration.bindingId!,
		);
		if (reference.isWrite) {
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

function walk(node: Node | null | undefined, state: WalkState): void {
	if (!node) return;
	const before = state.walkedAt;
	state.walkedAt = node.start;
	walkNodeAt(node, state);
	state.walkedAt = before;
}

function walkNodeAt(node: Node, state: WalkState): void {
	if (state.handledTemplateValues.has(node)) {
		for (const child of childNodes(node)) walk(child, state);
		return;
	}

	switch (node.type) {
		case 'JSXElement':
			collectElement(node, state, walk);
			return;
		case 'JSXExpressionContainer': {
			if (literalContainerText(node) !== null) break;
			const folded = state.deviceTarget?.foldedText(node, state);
			if (folded !== undefined) {
				state.foldedTexts.set(node, folded);
				return;
			}
			collectTemplateExpression(node.expression, state);
			break;
		}
		case 'VariableDeclaration':
			collectVariableDeclaration(node, state);
			break;
		case 'ExpressionStatement':
			collectUnboundSharedCall(node, state);
			break;
		case 'IfStatement':
			walk(node.test, state);
			withCreationSite(state, 'branch', () => {
				walk(node.consequent, state);
				walk(node.alternate, state);
			});
			return;
		case 'JSXIfExpression': {
			// Decided by target constants: the kept arm is ordinary markup and the others never existed.
			const folded = state.deviceTarget?.foldedIfArm(node, state);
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
			const { discriminant } = node;
			walk(discriminant, state);
			const caseTests = node.cases.flatMap(({ test }) => test ?? []);
			withArmScope(state, site, () => {
				for (const [arm, { test, consequent }] of node.cases.entries()) {
					walk(test, state);
					const caseBranchId = `branch:${state.nextBranchId++}`;
					const guard: ArmGuard = test
						? { kind: 'case', discriminant, test }
						: { kind: 'default', discriminant, tests: caseTests };
					state.currentBranchScopeIds.push(caseBranchId);
					withArm(state, site, arm, () =>
						withArmGuards(state, [guard], () =>
							withCreationSite(state, 'arm', () => {
								for (const caseChild of consequent) {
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
				const { left, index, right: collection } = node;
				state.keyedRepeatItemSpans.set(repeat.id, { start: left.start, end: left.end });
				if (index?.type === 'Identifier')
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
			collectWritesIn(node.right, state);
			return;
		case 'UpdateExpression':
			collectUpdate(node, state);
			collectExpressionReads(node.argument, state);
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
				const [body, ...rest] = node.arguments;
				withFunctionSite(state, 'computed', () => {
					withCreationSite(state, 'computed', () => walk(body, state));
				});
				for (const argument of rest) walk(argument, state);
				return;
			}
			break;
		case 'JSXTryExpression':
			collectAsyncBoundary(node, state, walk);
			return;
	}

	for (const child of childNodes(node)) {
		walk(child, state);
	}
}

// `const checkbox = { root: CheckboxRoot }` lets <checkbox.root /> collapse to CheckboxRoot.
function collectMemberTagTargets(program: Program, state: WalkState): void {
	const components = new Set(moduleComponents(program).map(({ name }) => name));
	state.moduleComponents = components;
	const nameable = new Set([...components, ...state.graph.moduleImports.map(({ localName }) => localName)]);
	for (const statement of program.body) {
		const declaration = declarationOf(statement);
		if (declaration.type !== 'VariableDeclaration') continue;
		const renamed = renamedComponent(declaration, nameable);
		if (renamed) state.memberTagTargets.set(renamed.name, renamed.component);

		for (const { id, init } of declaration.declarations) {
			if (id.type !== 'Identifier' || init?.type !== 'ObjectExpression') continue;
			for (const property of init.properties) {
				if (property.type !== 'Property') continue;
				const key = getIdentifierName(property.key);
				const target = getIdentifierName(property.value);
				if (key && target) state.memberTagTargets.set(`${id.name}.${key}`, target);
			}
		}
	}
}

// Fail-loud placeholder for TSUI submodules until the host boundary decision
// in docs/specs/framework/08-deferred-decisions.md is accepted and implemented.
function collectSubmoduleDiagnostics(statement: ProgramStatement, state: WalkState): void {
	const declaration = declarationOf(statement);

	if (declaration.type === 'TSModuleDeclaration') {
		const name = getIdentifierName(declaration.id) ?? 'unknown';
		state.graph.diagnostics.push(
			submoduleUnsupportedDiagnostic('module-block', name, declaration, state.filename),
		);
		return;
	}

	if (statement.type === 'ImportDeclaration') {
		const source = tsrxNode(statement.source);
		if (source.type === 'Identifier') {
			state.graph.diagnostics.push(
				submoduleUnsupportedDiagnostic(
					'identifier-import',
					source.name,
					statement,
					state.filename,
				),
			);
		}
	}
}

function walkBranch(node: Node | undefined, state: WalkState): void {
	if (!node) return;
	const branchId = `branch:${state.nextBranchId++}`;
	state.currentBranchScopeIds.push(branchId);
	withCreationSite(state, 'arm', () => {
		if (node.type === 'BlockStatement') {
			for (const statement of node.body) {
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
function walkMarkupStatement(node: Node | undefined, state: WalkState): void {
	if (!node) return;
	const interpolated = markupInterpolationExpression(node);
	if (interpolated) {
		// An arm that is markup in braces is told to drop the braces, not to wrap them in a fragment.
		if (!holdsMarkup(interpolated))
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

function collectBodyFunctionDeclaration(declaration: FunctionDeclaration, state: WalkState): void {
	const { id } = declaration;
	if (!id) return;
	state.graph.localBindings.push({
		name: id.name,
		...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
		kind: 'function',
		sourceSpan: sourceSpan(id, state.filename),
		functionSpan: sourceSpan(declaration, state.filename),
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
	waits: InnerWaits,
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
	const blocking = fromImports.some((planes) => planes.blocking) || waits.boundaryIds.size > 0;
	const unsent =
		fromImports.some((planes) => planes.unsent) ||
		graph.componentEdges.some(
			(edge) =>
				(edge.importSource === undefined || imported?.[edge.importSource]?.asyncPlanes?.async) &&
				edge.props.some(
					(prop) =>
						prop.kind === 'graph-reference' && bindings.has(prop.graphNodeId) && !bindings.get(prop.graphNodeId)!.async,
				),
		);
	return {
		async: true,
		...(held ? { held: true as const } : {}),
		...(chain ? { chain: true as const } : {}),
		...(blocking ? { blocking: true as const } : {}),
		...(unsent ? { unsent: true as const } : {}),
	};
}

const rowHoldsField = (holds: ReturnType<typeof rowHolds>) => (holds ? { rowHolds: holds } : {});
