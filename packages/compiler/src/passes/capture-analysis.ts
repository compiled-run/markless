import type {
	CaptureAnalysisArtifact,
	CaptureAnalysisDiagnostic,
	CaptureAnalysisInput,
	CaptureSlot,
	CaptureSlotRoute,
	ExtractedCaptureSymbol,
	LoweredStateRead,
	PlannedSymbol,
	RowLocalStep,
	SemanticComponentEdge,
	SemanticGraphArtifact,
	SemanticKeyedRepeat,
	SemanticComponentPropDeclaration,
	SemanticGraphBinding,
	SemanticLocalBinding,
	SemanticSharedCallbackInvocation,
	SemanticSharedDefinition,
	SemanticStateClassInstance,
	SemanticStateRead,
	SemanticTemplateRead,
	SourcePosition,
	SourceSpan,
} from '../artifacts.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
	valueAtPath,
} from '../artifact-helpers/graph-paths.ts';
import {
	PROTOCOL_PROPS_GRAPH_NODE_ID,
	protocolInstanceQualifies,
	valueAlongPaths,
} from '@markless/serializer';
import { componentEdgeInstancePath, componentEdgePathsEndingAt, composesItself } from '../component-edge-instance.ts';
import type { Node } from '@markless/yuku/yuku';
import {
	isFunctionNode,
	memberKey,
	propertyKey,
	returnedExpressions,
	unwrapTypeAssertion,
} from '../ast/nodes.ts';
import { isEventAttribute } from '../ast/events.ts';
import {
	analyzeModule,
	lineStarts,
	parseJavaScriptModule,
	sourcePosition,
	unresolvedReferences,
	type AnalyzedModule,
} from '../js-ast.ts';
import { isClassInstanceValue } from './semantic-graph/collect-state.ts';
import {
	createSymbolSourceSemanticsReader,
	type AbsentUse,
	type SymbolSourceSemanticsReader,
} from './capture-semantics.ts';
import { sharedCallbackSlotGraphNodeId } from './semantic-graph/collect-shared.ts';
import { createSourceMemo } from './semantic-graph/shared-ast.ts';
import { rowItemProp } from './public-render/component-wiring.ts';
import { SSR_CALLBACKS_PROP_NAME } from './public-render/shared.ts';
import { rowValueAdvice } from './row-value-advice.ts';
import { PROJECTION_PROP_NAME, readsProjectedChildren } from './public-render/shared-seed-pass.ts';
import { isIdentifierName } from '@markless/yuku/yuku/utils';
import { leadingName } from '../artifact-helpers/names.ts';
import { aliasedItemPath } from './semantic-graph/repeat-item-binding.ts';
import { unaskedAsyncValueDiagnostics } from './unasked-async-values.ts';

// Capture analysis owns these diagnostic contract values. Tests and any other
// reader import them from here rather than restating the strings, so the
// contract has one source of truth.
export const CAPTURE_ANALYSIS_PASS_ID = 'capture-analysis' as const;
export const CAPTURE_ANALYSIS_PHASE = 'capture-analysis' as const;
export const CAPTURE_OPAQUE_PROP_CODE = 'MARKLESS_CAPTURE_OPAQUE_PROP' as const;
export const CAPTURE_UNSUPPORTED_VALUE_CODE = 'MARKLESS_CAPTURE_UNSUPPORTED_VALUE' as const;
export const BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED_CODE =
	'MARKLESS_BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED' as const;
export const EVENT_HANDLER_EMIT_UNSUPPORTED_CODE =
	'MARKLESS_EVENT_HANDLER_EMIT_UNSUPPORTED' as const;
export const SHARED_FACTORY_CLASS_INSTANCE_CODE = 'MARKLESS_SHARED_FACTORY_CLASS_INSTANCE' as const;
export const STATE_PROPERTY_CLASS_INSTANCE_CODE = 'MARKLESS_STATE_PROPERTY_CLASS_INSTANCE' as const;
export const STATE_CLASS_INSTANCE_CODE = 'MARKLESS_STATE_CLASS_INSTANCE' as const;

// Every source this pass re-parses came out of a `.tsui` module, so it is
// TypeScript. `parseJavaScriptModule` picks its dialect from the filename and
// defaults to `.js`, which rejects annotations and casts.
const CAPTURE_SOURCE_PARSE_FILENAME = 'generated.ts';

export function analyzeCaptures(input: CaptureAnalysisInput): CaptureAnalysisArtifact {
	const semantics = createSymbolSourceSemanticsReader();
	// A handler the body-local splice already refused is reported once, by that refusal.
	const refusedSpans = input.semanticGraph.diagnostics.flatMap((diagnostic) =>
		(diagnostic.code === 'MARKLESS_HANDLER_READS_RENDER_LOCAL' ||
			diagnostic.code === 'MARKLESS_HANDLER_WRITES_RENDER_LOCAL') &&
		diagnostic.primarySpan
			? [diagnostic.primarySpan]
			: [],
	);
	const refusedByInliner = new Set(
		input.symbolResolver.symbols.flatMap((symbol) => {
			const span = 'sourceSpan' in symbol ? symbol.sourceSpan : undefined;
			return span &&
				refusedSpans.some(
					(refused) =>
						refused.filename === span.filename &&
						refused.start <= span.start &&
						refused.end >= span.end,
				)
				? [symbol.id]
				: [];
		}),
	);
	const localSymbols = input.symbolResolver.symbols.map((symbol) => {
		const inOwnRow = writtenInOwnRow(symbol, input);
		// The flip of an @if a caller opens reads props by the routes its branch record carries, never through an edge's binding.
		const captureSlots = input.callerOpened?.has(symbol.id) ? [] : symbolCaptureSlots(symbol, inOwnRow ? { ...input, inOwnRow } : input, semantics);
		const firstOwner = captureSlots[0]?.owner;
		const start = handlerSourceStart(symbol, input);
		return {
			symbolId: symbol.id,
			kind: symbol.kind,
			source: symbolSource(symbol),
			...(start ? { sourceStart: start } : {}),
			...('writes' in symbol && symbol.writes?.length
				? {
						graphWrites: symbol.writes.map(({ graphNodeId, path }) => ({
							graphNodeId,
							path,
						})),
					}
				: {}),
			...(firstOwner?.componentId || firstOwner?.componentName
				? {
						owner: {
							...(firstOwner.componentId
								? { componentId: firstOwner.componentId }
								: {}),
							...(firstOwner.componentName
								? { componentName: firstOwner.componentName }
								: {}),
						},
					}
				: {}),
			...(symbolTouchesPageSpaceGraph(symbol, captureSlots)
				? { touchesPageSpaceGraph: true as const }
				: {}),
			...('elementHandleReads' in symbol && symbol.elementHandleReads?.length
				? {
						readsElementHandle: symbol.elementHandleReads.some(
							(read) => protocolInstanceQualifies(read.handleId) !== false,
						)
							? ('own' as const)
							: ('shared' as const),
					}
				: {}),
			...(inOwnRow ? { inOwnRow } : {}),
			...levelRows(symbol, input),
			captureSlots,
		};
	});
	const extractedSymbols = [...localSymbols, ...importedCaptureSymbols(input, semantics)];
	const componentScopeBindings = componentScopeLocalBindings(input);
	// A behavior module runs its carried function over its inputs, not the name it was attached by.
	const carriedSources = new Map(
		input.symbolResolver.symbols.flatMap((symbol) =>
			symbol.kind === 'behavior' && symbol.carriesBodyFunctions
				? [
						[
							symbol.id,
							symbol.inputSources.length > 0 || symbol.callsFactory
								? `(${symbol.functionSource})(${symbol.inputSources.join(', ')})`
								: `(${symbol.functionSource})`,
						] as const,
					]
				: [],
		),
	);
	const reportedAwaits = new Set<object>();
	const diagnostics = [
		...withoutRepeatedRowState(extractedSymbols.flatMap((symbol) => opaqueSlotDiagnostics(symbol, input))),
		...localSymbols.flatMap((symbol, index) =>
			unreducedPropReadDiagnostics(
				symbol,
				input.symbolResolver.symbols[index],
				input,
				semantics,
			),
		),
		...extractedSymbols.flatMap((symbol, index): CaptureAnalysisDiagnostic[] => {
			if (refusedByInliner.has(symbol.symbolId)) return [];
			const { freeNames, analysisFailed } = semantics.read(
				carriedSources.get(symbol.symbolId) ?? symbol.source,
			);
			// A source the analyzer could not read proves nothing about what it
			// closes over, so it cannot clear anything. The refusal does not depend
			// on the component having local bindings to name: with none, the
			// unknown captures are exactly as unknown, and reporting per binding
			// would stay silent in every component without one. One diagnostic per
			// failed symbol, using the existing unsupported-capture code because the
			// author's problem is the same one. `freeNames` is empty on failure, so
			// returning here also cannot drop a name-based diagnostic.
			const writtenIn =
				index < localSymbols.length
					? componentWrittenIn(input.symbolResolver.symbols[index], input.semanticGraph)
					: undefined;
			if (analysisFailed) {
				const planned = input.symbolResolver.symbols[index];
				const awaited = awaitedIn(
					input.semanticGraph,
					symbol.owner?.componentName ?? writtenIn ?? (planned && computedOwner(planned, input.semanticGraph)),
				);
				return awaited.length > 0
					? awaited.flatMap((diagnostic) => {
							if (reportedAwaits.has(diagnostic)) return [];
							reportedAwaits.add(diagnostic);
							return [{
								...diagnostic,
								code: AWAITED_VALUE_CODE,
								phase: CAPTURE_ANALYSIS_PHASE,
								passId: CAPTURE_ANALYSIS_PASS_ID,
								source: symbol.source,
							}];
						})
					: [unsupportedCaptureDiagnostic(symbol, undefined)];
			}

			// A child's symbol was written in the child's own file.
			if (index >= localSymbols.length) return [];
			return componentScopeBindings.flatMap((binding) =>
				freeNames.has(binding.name) && mayReach(symbol.owner?.componentName ?? writtenIn, binding) ? [unsupportedCaptureDiagnostic(symbol, binding)] : [],
			);
		}),
		...classInstanceValueDiagnostics(input.semanticGraph),
		...unaskedAsyncValueDiagnostics(input),
	];

	return {
		passId: 'capture-analysis',
		extractedSymbols,
		diagnostics,
	};
}

function writtenInOwnRow(
	symbol: PlannedSymbol,
	input: CaptureAnalysisInput,
	seen: ReadonlySet<string> = new Set(),
): true | undefined {
	if (symbol.kind === 'callback-prop') {
		const edge = input.semanticGraph.componentEdges.find((each) => each.id === symbol.componentEdgeId);
		return edge && (edge.keyedRepeatScopeIds.length > 0 || calledFromOwnRow(symbol, edge, input, seen))
			? true
			: undefined;
	}
	return symbol.kind === 'event-handler'
		? input.semanticGraph.events.find(
				(event) => event.hostNodeId === symbol.hostNodeId && event.eventName === symbol.eventName,
			)?.inKeyedRow
		: undefined;
}

function componentWrittenIn(symbol: PlannedSymbol, graph: CaptureAnalysisInput['semanticGraph']): string | undefined {
	switch (symbol.kind) {
		case 'event-handler':
			return graph.events.find(
				(event) => event.hostNodeId === symbol.hostNodeId && event.eventName === symbol.eventName,
			)?.componentName;
		case 'callback-prop':
			return graph.componentEdges.find((edge) => edge.id === symbol.componentEdgeId)?.parentComponentName;
		case 'dom-update':
			return graph.templateReads.find(
				(read) => read.hostNodeId === symbol.hostNodeId && read.source === symbol.source,
			)?.componentName;
		case 'behavior':
			return graph.behaviors.find((behavior) => behavior.hostNodeId === symbol.hostNodeId)?.componentName;
		case 'branch-update':
			return graph.branchSites.find((site) => site.id === symbol.branchSiteId)?.componentName;
		case 'shared-seed':
			return symbol.componentName;
		case 'async-boundary-update':
			return undefined;
		default:
			return graph.graphBindings.find((binding) => binding.id === symbol.graphNodeId)?.componentName;
	}
}

// Whether the component that gets this callback calls it from a keyed row of its own.
function calledFromOwnRow(
	symbol: CallbackPropSymbol,
	edge: SemanticComponentEdge,
	input: CaptureAnalysisInput,
	seen: ReadonlySet<string>,
): boolean {
	const claimed = (input.symbols ?? []).some(
		({ componentEdgeId, captureSymbol }) =>
			componentEdgeId === edge.id &&
			captureSymbol?.inOwnRow === true &&
			captureSymbol.captureSlots.some(
				(slot) =>
					slot.propName === symbol.propName ||
					slot.routes.some(
						(route) => route.kind === 'passthrough-route' && route.propName === symbol.propName,
					),
			),
	);
	return (
		claimed ||
		input.symbolResolver.symbols.some(
			(caller) =>
				!seen.has(caller.id) &&
				(caller.kind === 'event-handler' || caller.kind === 'callback-prop') &&
				lazySymbolReads(caller, input).some(
					(read) =>
						read.graphNodeId.startsWith('prop:') &&
						read.path[0] === symbol.propName &&
						readComponentName(read, input) === edge.childComponentName,
				) &&
				writtenInOwnRow(caller, input, new Set([...seen, symbol.id])) === true,
		)
	);
}

function readComponentName(read: LoweredStateRead, input: CaptureAnalysisInput): string | undefined {
	return propDeclaration(read, input)?.componentName ?? read.componentName;
}

function propDeclaration(read: LoweredStateRead, input: CaptureAnalysisInput) {
	return read.bindingId
		? input.semanticGraph.componentPropBindings.find(({ bindingId }) => bindingId === read.bindingId)
		: undefined;
}

// A component's symbol cannot close over a local of another component's body.
function mayReach(owner: string | undefined, { componentName }: SemanticLocalBinding): boolean {
	return owner === undefined || componentName === undefined || owner === componentName;
}

/**
 * The local bindings a lazy symbol could actually close over. A free name is
 * matched against these by name, so the list has to hold only bindings that a
 * name in another symbol resolves to: a declaration sitting inside some other
 * symbol's own source is that symbol's local, and a same-named binding
 * elsewhere is a different binding with a different scope. Declaration and
 * symbol spans both come from the resolved AST, so containment is the scope
 * test. A binding with no span stays in the list: nothing proves it nested.
 */
function componentScopeLocalBindings(
	input: CaptureAnalysisInput,
): ReadonlyArray<SemanticLocalBinding> {
	const symbolSpans = input.symbolResolver.symbols.flatMap((symbol) =>
		'sourceSpan' in symbol && symbol.sourceSpan ? [symbol.sourceSpan] : [],
	);
	if (symbolSpans.length === 0) return input.semanticGraph.localBindings;

	return input.semanticGraph.localBindings.filter((binding) => {
		const span = binding.sourceSpan;
		if (!span) return true;

		return !symbolSpans.some(
			(owner) =>
				owner.filename === span.filename &&
				owner.start < span.start &&
				span.end < owner.end &&
				owner.start !== binding.functionSpan?.start,
		);
	});
}

/**
 * Whether this symbol's own graph traffic reaches a page-space id. A shared()
 * graph or a storage slot names one definition for every instance of a
 * component, so a composing module cannot scope it by prefixing an instance
 * path; the runtime rule decides. Reads and writes are the symbol's direct
 * traffic, capture slots its routed traffic — both can name such an id.
 */
function symbolTouchesPageSpaceGraph(
	symbol: PlannedSymbol,
	captureSlots: ReadonlyArray<CaptureSlot>,
): boolean {
	const pageSpace = (graphNodeId: string | undefined) =>
		graphNodeId !== undefined && protocolInstanceQualifies(graphNodeId) === false;
	const traffic = [
		...('reads' in symbol ? (symbol.reads ?? []) : []),
		...('writes' in symbol ? (symbol.writes ?? []) : []),
		...('dependencies' in symbol ? (symbol.dependencies ?? []) : []),
		...('testReads' in symbol ? symbol.testReads : []),
	];
	return (
		traffic.some((entry) => pageSpace(entry.graphNodeId)) ||
		captureSlots.some((slot) =>
			slot.routes.some(
				(route) =>
					route.kind === 'widget-callback-route' ||
					(route.kind === 'graph-reference' && pageSpace(route.graphNodeId)),
			),
		)
	);
}

function importedCaptureSymbols(
	moduleInput: CaptureAnalysisInput,
	semantics: SymbolSourceSemanticsReader,
): CaptureAnalysisArtifact['extractedSymbols'] {
	return (moduleInput.symbols ?? []).flatMap((symbol) => {
		if (!symbol.captureSymbol || !symbol.componentEdgeId) return [];
		const { inOwnRow } = symbol.captureSymbol;
		const input = inOwnRow ? { ...moduleInput, inOwnRow } : moduleInput;
		const edge = input.semanticGraph.componentEdges.find(
			(candidate) => candidate.id === symbol.componentEdgeId,
		);
		if (!edge) return [];
		if (!claimBelongsToEdge(symbol, edge, input)) return [];
		const captureSymbol = symbol.captureSymbol;
		const relayed =
			captureSymbol.loaderSymbolId !== undefined || captureSymbol.forwarded === true;
		const forwarded = relayed ? ({ forwarded: true } as const) : {};
		// A child's own claim it could not bind: its slots already name the child's routes, save the props it forwards.
		const republished = captureSymbol.innerInstancePath !== undefined;
		// One route per ancestry the edge is rendered under, as a local symbol's routes are.
		const edgePaths = componentEdgePathsEndingAt(edge, input.semanticGraph);
		// An absent prop reads as undefined unless a handler calls it, or reads into it, with no guard.
		const absentUse = (slot: CaptureSlot) =>
			slotKind(captureSymbol.kind, slot) !== 'event-handler' &&
			slotKind(captureSymbol.kind, slot) !== 'callback-prop'
				? null
				: absentPropUse(semantics, captureSymbol.source, slot.source, slot.path, captureSymbol.sourceStart);
		const absentPropIsUndefined = (slot: CaptureSlot) => absentUse(slot) === null;
		// A widget-callback claim binds one thing: the slot the enclosing root
		// answers. The child's own graph reads keep resolving in the child's
		// module, so rebinding them here would take the part's records with them.
		if (symbol.claimKind === 'widget-callback') {
			return [
				{
					...captureSymbol,
					loaderSymbolId: symbol.id,
					...forwarded,
					captureSlots: captureSymbol.captureSlots.flatMap((slot) =>
						slot.routes.some((route) => route.kind === 'widget-callback-route')
							? [
									{
										...slot,
										routes: slot.routes.map((route) =>
											route.kind === 'widget-callback-route'
												? resolveWidgetCallbackRoute(route, edge, input)
												: route,
										),
									},
								]
							: [],
					),
				},
			];
		}
		const captureSlots = symbol.captureSymbol.captureSlots
			.map((slot) => ({
				...slot,
				routes: slot.routes.some((route) => route.kind === 'widget-callback-route')
					? slot.routes.map((route) =>
							route.kind === 'widget-callback-route'
								? resolveWidgetCallbackRoute(route, edge, input)
								: route,
						)
					: // An own claim's passthrough names a forwarder inside the child's module; this edge fills the slot's own prop.
						(republished || relayed) &&
						  slot.routes.some((route) => route.kind === 'passthrough-route')
						? slot.routes.flatMap((route) =>
								route.kind === 'passthrough-route'
									? edgePaths.map((path) => {
											// The forwarder's own field rides in the route; a passthrough re-applies only the slot's path when it reads.
											const answered = propCaptureRoute(
												path,
												route.propName,
												slot.path,
												input,
												absentPropIsUndefined(slot),
												republished
													? ownPropRead(slotKind(captureSymbol.kind, slot), {
															propName: route.propName,
															path: [...route.path, ...slot.path],
														})
													: undefined,
												route.path,
											);
											return republished
												? calledBelow(placedAtOwner(answered, path, input), captureSymbol.innerRowPieces?.length ?? 0)
												: answered;
										})
									: [],
							)
						: slot.propName && !republished
							? routesBeyondOwnRead(slot, keepConstantFields(
									edgePaths.map((path) => {
										const ownRead = ownPropRead(slotKind(captureSymbol.kind, slot), slot);
										const route = withAbsentUse(
											propCaptureRoute(
												path,
												slot.propName as string,
												slot.path,
												input,
												absentPropIsUndefined(slot),
												ownRead,
											),
											absentUse(slot),
										);
										// The child's symbol reads this slot, so a value worked out from the row, or fixed at render, comes from the instance's own props too.
										return ownRead &&
											captureSlotReadInContext(slot) &&
											route.kind === 'unsupported-opaque' &&
											(route.rowValue === true || route.fixedValue === true)
											? ownInstancePropRoute(
													edge.id,
													path.map((step) => step.id),
													ownRead,
												)
											: route;
									}),
									slot.fieldPaths ?? [slot.path],
								))
							: slot.routes.flatMap((route): CaptureSlotRoute[] =>
									republished && route.kind === 'callback-route'
										? edgePaths.map((path) => republishedCallbackRoute(route, edge.id, path, input))
										: route.kind === 'graph-reference' ||
									(republished &&
										(route.kind === 'compiler-known-constant' ||
											route.kind === 'row-local'))
										? edgePaths.map((path) => ({
												...route,
												...(route.kind === 'graph-reference' && republished
													? republishedGraphNodeId(
															route.graphNodeId,
															path,
															input,
														)
													: {}),
												...(route.kind === 'row-local' && republished
													? republishedRowRoute(route, path, input)
													: {}),
												componentEdgeId: edge.id,
												componentEdgePath: path.map((step) => step.id),
											}))
										: [route],
								),
			}))
			.filter((slot) => republished || !wasProjectedThroughComponentEdge(slot.propName, edge))
			// An unrouted derive reads its own instance's props, so only a callback needs a row's value from here.
			.flatMap((slot) => {
				const kind = slotKind(captureSymbol.kind, slot);
				if (kind === 'event-handler' || kind === 'callback-prop')
					return [{ ...slot, routes: slot.routes.map(asHandlerReads) }];
				const routes = slot.routes.filter(
					(route) =>
						route.kind !== 'row-local' &&
						!(slot.toldById && route.kind === 'callback-route') &&
						(route.kind !== 'unsupported-opaque' ||
							(kind === 'behavior'
								? behaviorCallsOpaque(kind, captureSymbol.source, slot, route, semantics)
								: kind !== 'sync-computed-derive' &&
									route.rowValue !== true &&
									route.fixedValue !== true)),
				);
				return routes.length > 0 ? [{ ...slot, routes }] : [];
			});
		// A forwarded prop this module cannot route, or the child's own props hold, leaves the claim to the child's binding.
		if (
			republished &&
			captureSymbol.kind !== 'behavior' &&
			(captureSlots.length < captureSymbol.captureSlots.length ||
				captureSlots.every(
					(slot, index) =>
						slot.routes.every(readsOwnInstance) ||
						!captureSymbol.captureSlots[index]!.routes.some((route) => route.kind === 'passthrough-route'),
				))
		)
			return [];
		return [
			{
				...symbol.captureSymbol,
				// Republished to this module's composers, the claim belongs to the component that composes its owner here.
				owner: { componentName: edge.parentComponentName },
				loaderSymbolId: symbol.id,
				...forwarded,
				captureSlots,
			},
		];
	});
}

// A republished claim's caller stands further down than this module's edges reach.
function calledBelow(route: CaptureSlotRoute, innerEdges: number): CaptureSlotRoute {
	return route.kind === 'callback-route' && route.callerEdges !== undefined
		? { ...route, callerEdges: route.callerEdges + innerEdges }
		: route;
}

// The resolver takes a republished claim's node ids as they are, so a value another component of this module holds is named under that component's place here.
function placedAtOwner(
	route: CaptureSlotRoute,
	path: ReadonlyArray<SemanticComponentEdge>,
	input: CaptureAnalysisInput,
): CaptureSlotRoute {
	const placed = (graphNodeId: string, ownerEdgeCount: number) =>
		protocolInstanceQualifies(graphNodeId) === true
			? componentEdgeInstancePath(path.slice(0, ownerEdgeCount), input.semanticGraph.componentEdges) +
				graphNodeId
			: graphNodeId;
	if (route.kind === 'graph-reference')
		return {
			...route,
			graphNodeId: placed(route.graphNodeId, route.ownerEdgeCount ?? path.length - 1),
		};
	if (route.kind !== 'row-local' || !route.rows) return route;
	const rowEdge = path.findIndex((edge) => edge.id === route.rowEdgeId);
	return {
		...route,
		rows: route.rows.map((step) =>
			step.graphNodeId ? { ...step, graphNodeId: placed(step.graphNodeId, rowEdge) } : step,
		),
	};
}

// What reads the slot: the symbol itself, or a computed's derive it runs.
const slotKind = (kind: PlannedSymbol['kind'], slot: CaptureSlot): PlannedSymbol['kind'] =>
	slot.deriveSymbolId ? 'sync-computed-derive' : kind;

/** Whether a symbol's emitted body reads this slot through its capture context rather than straight from the graph. */
export function captureSlotReadInContext(slot: CaptureSlot): boolean {
	return slot.routes.some(
		(route) =>
			route.componentEdgeId !== undefined ||
			// A composing module supplies this slot's edge.
			route.kind === 'widget-callback-route' ||
			// This module already resolved the slot itself.
			route.kind === 'callback-slot-route',
	);
}

// A derive or runner the edge places in a row reads that row's item from its own instance's props, as a local symbol's does.
function ownPropRead(
	kind: PlannedSymbol['kind'],
	slot: Pick<CaptureSlot, 'propName' | 'path'>,
): RowItemDeriveRead | undefined {
	return slot.propName && (kind === 'sync-computed-derive' || kind === 'async-computed-runner')
		? { graphNodeId: PROTOCOL_PROPS_GRAPH_NODE_ID, path: [slot.propName, ...slot.path] }
		: undefined;
}

// The read a derive makes of the props of the instance its edge path ends at.
function ownInstancePropRoute(
	componentEdgeId: string,
	componentEdgePath: ReadonlyArray<string>,
	read: RowItemDeriveRead,
): CaptureSlotRoute {
	return {
		kind: 'graph-reference',
		componentEdgeId,
		componentEdgePath,
		graphNodeId: read.graphNodeId,
		path: read.path,
		ownerEdgeCount: componentEdgePath.length,
	};
}

// A body that reads its own instance's props by itself needs a route only where a composer in between holds the value.
function routesBeyondOwnRead(
	slot: CaptureSlot,
	routes: CaptureSlotRoute[],
): CaptureSlotRoute[] {
	return captureSlotReadInContext(slot) || !routes.every(readsOwnInstance) ? routes : [];
}

function readsOwnInstance(route: CaptureSlotRoute): boolean {
	return route.kind === 'graph-reference' && route.ownerEdgeCount === route.componentEdgePath?.length;
}

// A republished claim's graph reads name the child module's nodes, which this module holds under the edge's instance.
function republishedGraphNodeId(
	graphNodeId: string,
	path: ReadonlyArray<SemanticComponentEdge>,
	input: CaptureAnalysisInput,
): { readonly graphNodeId?: string } {
	return protocolInstanceQualifies(graphNodeId) === true
		? {
				graphNodeId:
					componentEdgeInstancePath(path, input.semanticGraph.componentEdges) +
					graphNodeId,
			}
		: {};
}

// The callback stays the child module's symbol, asked for by its place under this module's edges.
function republishedCallbackRoute(
	route: Extract<CaptureSlotRoute, { readonly kind: 'callback-route' }>,
	componentEdgeId: string,
	path: ReadonlyArray<SemanticComponentEdge>,
	input: CaptureAnalysisInput,
): CaptureSlotRoute {
	return {
		kind: 'callback-route',
		componentEdgeId,
		componentEdgePath: path.map((step) => step.id),
		callbackSymbolId:
			componentEdgeInstancePath(path, input.semanticGraph.componentEdges) +
			(route.composerPath ?? '') +
			route.callbackSymbolId,
		...(route.callerEdges === undefined ? {} : { callerEdges: route.callerEdges }),
		...(route.value ? { value: route.value } : {}),
	};
}

// A child counts a row's pieces from its own root, which sits below this path.
function republishedRowRoute(
	route: Extract<CaptureSlotRoute, { readonly kind: 'row-local' }>,
	path: ReadonlyArray<SemanticComponentEdge>,
	input: CaptureAnalysisInput,
): Pick<typeof route, 'rowPiece' | 'rows'> {
	if (route.rowPiece === undefined || !route.rows) return {};
	return {
		rowPiece: route.rowPiece + path.length,
		rows: route.rows.map((step) => ({
			...step,
			...(step.graphNodeId ? republishedGraphNodeId(step.graphNodeId, path, input) : {}),
		})),
	};
}

/**
 * Whether this edge is the one that composes the claim's owning component.
 *
 * A child module publishes ONE claim manifest for every component it exports,
 * and the linker offers that manifest to every edge into the module, so
 * `<NkfRoot>` is handed `<NkfItem>`'s `onKeyDown` claim. Binding it there names a
 * prop the root never takes: the capture refuses against the wrong edge, and at a
 * guarded call site the claim folds to a valueless constant the consumer's
 * handler is then skipped by.
 *
 * A claim whose owner this module composes nowhere keeps today's behaviour: the
 * edge that received it is the only reader it has, and a widget-callback claim
 * carries no owner at all (its slot belongs to the family, not to one part), so
 * requiring an owner here would refuse every one of them.
 */
function claimBelongsToEdge(
	claim: {
		readonly ownerComponentName?: string;
		readonly moduleComponentNames?: ReadonlyArray<string>;
	},
	edge: SemanticComponentEdge,
	input: CaptureAnalysisInput,
): boolean {
	const ownerComponentName = claim.ownerComponentName;
	if (ownerComponentName === undefined) return true;
	if (edge.childComponentName === ownerComponentName) return true;
	// An edge placing another of the child's components binds the owner's claim only through that component's republished rows.
	if (claim.moduleComponentNames?.includes(edge.childComponentName)) return false;
	return !input.semanticGraph.componentEdges.some(
		(candidate) => candidate.childComponentName === ownerComponentName,
	);
}

/** The module's own composition graph, as a composing module needs it to place this module's claims. */
export function componentComposition(
	semanticGraph: Pick<SemanticGraphArtifact, 'components' | 'componentEdges'>,
): NonNullable<CaptureAnalysisArtifact['componentComposition']> {
	return {
		components: semanticGraph.components.map((component) => component.name),
		edgeParents: Object.fromEntries(
			semanticGraph.componentEdges.map((edge) => [edge.id, edge.parentComponentName]),
		),
	};
}

// Projected children are compiler-owned template content, not a runtime prop
// value. Component edges retain enough structure to make that classification
// when imported capture metadata is rebound into the consuming module.
function wasProjectedThroughComponentEdge(
	propName: string | undefined,
	edge: SemanticComponentEdge,
): boolean {
	return (
		propName === 'children' &&
		!edge.children.text &&
		(edge.children.childCount > 0 || edge.props.some((prop) => prop.name === 'children'))
	);
}

// Text-only children reach the child as the live value of their one text node.
function edgePropBinding(
	edge: SemanticComponentEdge,
	propName: string,
): SemanticComponentEdge['props'][number] | undefined {
	const prop = edge.props.find((candidate) => candidate.name === propName);
	const text = edge.children.text;
	// Children passed on ride the projection, so no value of the composer's stands for them.
	if (prop || propName !== PROJECTION_PROP_NAME || !text || readsProjectedChildren(text)) return prop;
	return {
		name: propName,
		kind: 'graph-reference',
		...text,
	};
}

// `{...rest}` on a component tag hands the child every prop the composer received under its own name, save what the rest binding left out.
function spreadCarriedPropBinding(
	edge: SemanticComponentEdge,
	propName: string,
): SemanticComponentEdge['props'][number] | undefined {
	const spread = edge.props.findLast(
		(candidate) => candidate.kind === 'spread' && !candidate.excludeNames.includes(propName),
	);
	if (spread?.kind !== 'spread') return undefined;
	return {
		name: propName,
		source: `${spread.source}.${propName}`,
		kind: 'graph-reference',
		graphNodeId: spread.graphNodeId,
		graphBindingKind: 'prop',
		path: [...spread.path, propName],
		...(spread.sourceSpan ? { sourceSpan: spread.sourceSpan } : {}),
	};
}

function symbolCaptureSlots(
	symbol: PlannedSymbol,
	input: CaptureAnalysisInput,
	semantics: SymbolSourceSemanticsReader,
): ReadonlyArray<CaptureSlot> {
	const reads = lazySymbolReads(symbol, input);
	const ordinals = new Map<string, number>();
	const slots = reads.map((read) => captureSlot(read, symbol, input, semantics, ordinals));
	if (symbol.kind === 'event-handler' || symbol.kind === 'callback-prop')
		return [
			...deriveSlots(symbol, input, semantics),
			...slots,
			...widgetCallbackSlots(symbol, input, semantics),
		];

	// A non-callback lazy symbol does not need an opaque presentation value at
	// resume time: it rendered once, and the value has no live graph route that
	// could schedule it again. Keep callback captures fail-closed above, but drop
	// opaque routes (and empty slots) for update-only symbols.
	const routedOf = (slot: CaptureSlot) =>
		slot.routes.filter(
			(route) =>
				(route.kind !== 'unsupported-opaque' && route.kind !== 'row-local') ||
				behaviorCallsOpaque(symbol.kind, symbolSource(symbol), slot, route, semantics),
		);
	const bound = slots.some((slot) => routedOf(slot).length > 0);
	return slots.flatMap((slot) => {
		const routed = routedOf(slot);
		// One emitted body serves every use and every slot, so what has no live route is still answered: from its own instance's props.
		const ownRead = ownPropRead(symbol.kind, slot);
		if (routed.length === 0 && !(bound && ownRead)) return [];
		const routes = ownRead
			? slot.routes.map((route) =>
					routed.includes(route) || !route.componentEdgeId
						? route
						: ownInstancePropRoute(
								route.componentEdgeId,
								route.componentEdgePath ?? [route.componentEdgeId],
								ownRead,
							),
				)
			: routed;
		return [{ ...slot, routes }];
	});
}

// A behavior reads a value with no live route from its own instance's props; only one it calls cannot come from there.
function behaviorCallsOpaque(
	kind: PlannedSymbol['kind'],
	source: string,
	slot: CaptureSlot,
	route: CaptureSlotRoute,
	semantics: SymbolSourceSemanticsReader,
): boolean {
	return (
		kind === 'behavior' &&
		route.kind === 'unsupported-opaque' &&
		semantics.read(source).invokes(slot.source)
	);
}

// A computed the symbol derives after its writes reads its component's props through this symbol, as its own derive would.
function deriveSlots(
	symbol: Extract<PlannedSymbol, { readonly kind: 'event-handler' | 'callback-prop' }>,
	input: CaptureAnalysisInput,
	semantics: SymbolSourceSemanticsReader,
): ReadonlyArray<CaptureSlot> {
	return (symbol.readsAfterWrite ?? []).flatMap(({ deriveSymbolId }) => {
		const derive = input.symbolResolver.symbols.find(({ id }) => id === deriveSymbolId);
		return derive
			? symbolCaptureSlots(derive, input, semantics).flatMap((slot) =>
					slot.propName
						? [{ ...slot, id: `${slot.id}@${deriveSymbolId}`, deriveSymbolId }]
						: [],
				)
			: [];
	});
}

/** How a symbol's source spells a `shared()` callback call. */
export function callbackCalleeIn(
	symbol: PlannedSymbol,
	{ definitionId, calleeSource }: Pick<SemanticSharedCallbackInvocation, 'definitionId' | 'calleeSource'>,
): string {
	const respelled =
		symbol.kind === 'behavior'
			? symbol.graphAccess?.respelledCallbacks
			: 'respelledCallbacks' in symbol
				? symbol.respelledCallbacks
				: undefined;
	return (
		respelled?.find((entry) => entry.definitionId === definitionId && entry.calleeSource === calleeSource)?.spelled ??
		calleeSource
	);
}

/**
 * A handler that invokes a widget callback slot — directly or through a factory
 * method inlined into it — captures that slot instead of reading it. The slot
 * has no graph node and no seed: the family module records which widget root
 * prop answers it, and a composing module turns that into the ordinary callback
 * route the root's own edge proves.
 */
function widgetCallbackSlots(
	symbol: PlannedSymbol,
	input: CaptureAnalysisInput,
	semantics: SymbolSourceSemanticsReader,
): ReadonlyArray<CaptureSlot> {
	const invocations = input.semanticGraph.sharedCallbackInvocations ?? [];
	if (invocations.length === 0) return [];

	const invoked = semantics.read(symbolSource(symbol));
	return invocations.flatMap((invocation) => {
		const calleeSource = callbackCalleeIn(symbol, invocation);
		if (!invoked.invokes(calleeSource)) return [];

		const binding = (input.semanticGraph.sharedCallbackBindings ?? []).find(
			(candidate) =>
				candidate.definitionId === invocation.definitionId &&
				candidate.slotName === invocation.slotName,
		);
		if (!binding) return [];

		return [
			{
				id: `capture-slot:widget-callback:${invocation.definitionId}:${invocation.slotName}:${symbol.id}`,
				bindingId: `widget-callback:${invocation.definitionId}:${invocation.slotName}`,
				source: calleeSource,
				...(invocation.sourceSpan ? { sourceSpan: invocation.sourceSpan } : {}),
				owner: {},
				path: [],
				routes: [
					// A part's claim, for the composing module to answer from the root
					// edge that encloses it. A callback prop has no such answer — it is
					// invoked by whatever composed its edge, so no consumer binds it.
					...(symbol.kind === 'callback-prop'
						? []
						: [
								{
									kind: 'widget-callback-route' as const,
									sharedDefinitionId: invocation.definitionId,
									slotName: invocation.slotName,
									rootPropName: binding.propName,
									rootComponentName: binding.componentName,
								},
							]),
					// The answer that needs no consumer at all: the root wrote the
					// answering symbol id into the slot's own graph node, and the
					// dispatching instance resolves that node exactly as it resolves the
					// rest of the widget's state. A capture context reaches only a part
					// the composing module BOUND, and it binds one per component edge —
					// so a part written inside a page-local component, or under a repeat,
					// runs with no capture context and its dispatch would otherwise fold
					// away silently.
					{
						kind: 'callback-slot-route' as const,
						graphNodeId: sharedCallbackSlotGraphNodeId(
							invocation.definitionId,
							invocation.slotName,
						),
						rootPropName: binding.propName,
						rootComponentName: binding.componentName,
					},
				],
			},
		];
	});
}

/**
 * The widget root this composed part belongs to: the innermost enclosing
 * component edge into the same family module that IS the root the claim named.
 * Nesting is the relationship the author already wrote, so no id, prop, or name
 * has to be spelled twice — but nesting alone is not enough. Every part of a
 * family shares the root's `importSource`, so a same-family intermediate
 * (`<WcbLabel>`, a pagination `item`) textually encloses the dispatching part
 * exactly the way the root does. Selecting on enclosure alone hands the root's
 * claim to that intermediate, which carries no such prop, and the consumer's
 * callback then reaches nobody. Genuinely nested roots still resolve to the
 * innermost one: the ordering is innermost-first and only the matching
 * candidates are considered.
 */
function enclosingWidgetRootEdge(
	edge: SemanticComponentEdge,
	edges: ReadonlyArray<SemanticComponentEdge>,
	route: Extract<CaptureSlotRoute, { readonly kind: 'widget-callback-route' }>,
): SemanticComponentEdge | undefined {
	const span = edge.sourceSpan;
	if (!span) return undefined;

	const enclosing = edges
		.filter(
			(candidate) =>
				candidate.id !== edge.id &&
				candidate.importSource === edge.importSource &&
				candidate.sourceSpan !== undefined &&
				candidate.sourceSpan.filename === span.filename &&
				candidate.sourceSpan.start <= span.start &&
				candidate.sourceSpan.end >= span.end,
		)
		.sort(
			(left, right) =>
				(right.sourceSpan?.start ?? 0) - (left.sourceSpan?.start ?? 0) ||
				(left.sourceSpan?.end ?? 0) - (right.sourceSpan?.end ?? 0),
		);

	// The name the family module declared is the authoritative test. The prop the
	// claim named is the fallback for a shape whose authored name cannot be
	// recovered — a member tag off a barrel this build did not compile — where an
	// enclosing same-family edge that actually passes the claimed prop is the root
	// by the only evidence available.
	return (
		enclosing.find((candidate) => edgeRendersComponent(candidate, route.rootComponentName)) ??
		enclosing.find((candidate) =>
			candidate.props.some((prop) => prop.name === route.rootPropName),
		)
	);
}

/**
 * Whether this edge renders the component the family module declared under this
 * name. The consumer may have aliased the import (`importedName` holds the
 * authored export) or written it as a member tag off a barrel object
 * (`<Pagination.Root>`), so the last segment answers too.
 */
function edgeRendersComponent(edge: SemanticComponentEdge, componentName: string): boolean {
	return [edge.importedName, edge.childComponentName].some(
		(name) =>
			name !== undefined &&
			(name === componentName || name.split('.').at(-1) === componentName),
	);
}

/**
 * The consumer handler a widget part's slot invocation reaches: the callback
 * prop on the widget root that encloses this part. The resolved route is keyed
 * back onto the part's own edge, because that is the instance whose dispatch
 * runs it. When nothing in this module encloses the part — its root was placed
 * by a SIBLING part, which only the consumer's nesting relates it to — the route
 * asks the graph instead: the slot is a node of the widget's own definition, so
 * the part's own instance resolves it exactly as it resolves its other reads.
 */
function resolveWidgetCallbackRoute(
	route: Extract<CaptureSlotRoute, { readonly kind: 'widget-callback-route' }>,
	edge: SemanticComponentEdge,
	input: CaptureAnalysisInput,
): CaptureSlotRoute {
	const rootEdge = enclosingWidgetRootEdge(edge, input.semanticGraph.componentEdges, route);
	const resolved: CaptureSlotRoute = rootEdge
		? widgetRootPropCaptureRoute(rootEdge, route, input)
		: {
				kind: 'callback-slot-route',
				graphNodeId: sharedCallbackSlotGraphNodeId(
					route.sharedDefinitionId,
					route.slotName,
				),
				rootPropName: route.rootPropName,
				rootComponentName: route.rootComponentName,
			};
	return { ...resolved, componentEdgeId: edge.id, componentEdgePath: [edge.id] };
}

/**
 * The claimed prop as this root edge passes it. A valueless compiler-known
 * constant is the answer to exactly one question — did the root the claim named
 * pass the callback at all — so it is produced only from that root's own prop
 * list, never as the generic "prop is absent somewhere on the path" fold. Every
 * other way the prop fails to reduce stays `unsupported-opaque`, which
 * `opaqueSlotDiagnostics` already reports as a build error: an unbindable claim
 * refuses the build instead of shipping a callback that silently reaches nobody.
 */
function widgetRootPropCaptureRoute(
	rootEdge: SemanticComponentEdge,
	route: Extract<CaptureSlotRoute, { readonly kind: 'widget-callback-route' }>,
	input: CaptureAnalysisInput,
): CaptureSlotRoute {
	return rootEdge.props.some((prop) => prop.name === route.rootPropName)
		? propCaptureRoute([rootEdge], route.rootPropName, [], input, false)
		: createCompilerKnownConstantCaptureRoute(rootEdge.id, [rootEdge.id], undefined);
}

// Handlers already carry their lowered reads. Other lazy symbols are planned
// from view records, so recover prop ownership from the semantic read that
// produced the record without adding another field to the emitted wire shape.
function lazySymbolReads(
	symbol: PlannedSymbol,
	input: CaptureAnalysisInput,
): ReadonlyArray<LoweredStateRead> {
	if ('reads' in symbol && symbol.reads) return symbol.reads;

	if (symbol.kind === 'dom-update') {
		// Its record hands it the value, and the element it writes is another component's.
		if (symbol.contentOfEdgeId) return [];
		return propReadForLazySymbol(
			{
				source: symbol.source,
				graphNodeId: symbol.graphNodeId,
				path: domUpdatePath(symbol, input),
			},
			symbol,
			input,
		);
	}

	if (symbol.kind === 'branch-update') {
		return symbol.testReads.flatMap((read) => propReadForLazySymbol(read, symbol, input));
	}

	if (symbol.kind === 'behavior') {
		if (symbol.graphAccess && symbol.inputSources.length === 0) return symbol.graphAccess.reads;
		const componentName = behaviorComponentName(symbol, input);
		return symbol.inputSources.flatMap((source) => {
			const read = input.semanticGraph.stateReads.find(
				(candidate) =>
					candidate.source === source &&
					(!componentName || candidate.componentName === componentName),
			);
			if (!read) return [];
			const resolved = resolveGraphPath(
				read.source,
				graphBindingMap(input.semanticGraph, undefined, read.componentName),
				semanticAliasMap(input.semanticGraph, undefined, read.componentName),
			);
			return resolved
				? propReadForLazySymbol(
						{
							source,
							graphNodeId: resolved.binding.id,
							path: resolved.path,
						},
						symbol,
						input,
					)
				: [];
		});
	}

	if (symbol.kind === 'async-computed-runner' || symbol.kind === 'sync-computed-derive') {
		return (symbol.dependencies ?? []).flatMap((dependency) =>
			propReadForLazySymbol(dependency, symbol, input),
		);
	}

	return [];
}

function behaviorComponentName(
	symbol: Extract<PlannedSymbol, { readonly kind: 'behavior' }>,
	input: CaptureAnalysisInput,
): string | undefined {
	return input.semanticGraph.behaviors.find((behavior) => behavior.hostNodeId === symbol.hostNodeId)
		?.componentName;
}

function domUpdatePath(
	symbol: Extract<PlannedSymbol, { readonly kind: 'dom-update' }>,
	input: CaptureAnalysisInput,
): ReadonlyArray<string> {
	const read = input.semanticGraph.templateReads.find(
		(candidate) =>
			candidate.hostNodeId === symbol.hostNodeId && candidate.source === symbol.source,
	);
	if (symbol.graphNodeId === 'prop:props') {
		const declaration = componentPropDeclarationForSymbol(symbol, read?.sourceSpan, input);
		if (!declaration || declaration.propPath.length > 0) return declaration?.propPath ?? [];
		// A whole-props parameter (`props.title`) reads through the member path it names.
		const resolved = resolveGraphPath(
			symbol.source,
			graphBindingMap(input.semanticGraph, undefined, declaration.componentName),
			semanticAliasMap(input.semanticGraph, undefined, declaration.componentName),
		);
		return resolved?.binding.id === 'prop:props' ? resolved.path : [];
	}
	const resolved = resolveGraphPath(
		symbol.source,
		graphBindingMap(input.semanticGraph),
		semanticAliasMap(input.semanticGraph),
	);
	return resolved?.path ?? [];
}

function propReadForLazySymbol(
	read: Pick<LoweredStateRead, 'source' | 'graphNodeId' | 'path'>,
	symbol: PlannedSymbol,
	input: CaptureAnalysisInput,
): ReadonlyArray<LoweredStateRead> {
	if (!read.graphNodeId.startsWith('prop:') || read.path[0] === SSR_CALLBACKS_PROP_NAME) return [];
	const semanticRead = semanticReadForSymbol(symbol, read.source, input);
	// Only state reads name the authored prop binding; template reads are host-scoped.
	const stateRead = semanticRead && !isTemplateRead(semanticRead) ? semanticRead : undefined;
	const defaulted = defaultedPropDeclaration(symbol, input);
	if (defaulted)
		return [
			{
				...read,
				componentName: defaulted.componentName,
				...(samePath(read.path, defaulted.propPath) ? { bindingId: defaulted.bindingId } : {}),
			},
		];
	const declaration =
		templateComputedPropDeclaration(symbol, read.source, input) ??
		componentPropDeclarationForSymbol(
			symbol,
			semanticRead?.sourceSpan,
			input,
			stateRead?.bindingId,
		);
	return [
		{
			...read,
			...(semanticRead?.sourceSpan ? { sourceSpan: semanticRead.sourceSpan } : {}),
			...(declaration?.bindingId ? { bindingId: declaration.bindingId } : {}),
			...(declaration?.componentName
				? { componentName: declaration.componentName }
				: stateRead?.componentName
					? { componentName: stateRead.componentName }
					: {}),
		},
	];
}

// The computed that applies a destructured prop's default reads the props of the component that declared it.
function defaultedPropDeclaration(
	symbol: PlannedSymbol,
	input: CaptureAnalysisInput,
): SemanticComponentPropDeclaration | undefined {
	if (symbol.kind !== 'sync-computed-derive') return undefined;
	return input.semanticGraph.componentPropBindings.find(
		(declaration) => declaration.defaultedGraphNodeId === symbol.graphNodeId,
	);
}

function samePath(left: ReadonlyArray<string>, right: ReadonlyArray<string>): boolean {
	return left.length === right.length && left.every((part, index) => part === right[index]);
}

// A computed minted for one markup expression, component prop or branch condition reads the props of the component that wrote it.
function templateComputedPropDeclaration(
	symbol: PlannedSymbol,
	source: string,
	input: CaptureAnalysisInput,
): SemanticComponentPropDeclaration | undefined {
	if (symbol.kind !== 'sync-computed-derive') return undefined;
	const componentName = input.semanticGraph.graphBindings.find(
		(binding) => binding.id === symbol.graphNodeId,
	)?.componentName;
	const name = leadingName(source);
	if (!componentName || !name) return undefined;
	return input.semanticGraph.componentPropBindings.find(
		(declaration) =>
			declaration.componentName === componentName && declaration.localName === name,
	);
}

function isTemplateRead(
	read: SemanticStateRead | SemanticTemplateRead,
): read is SemanticTemplateRead {
	return 'hostNodeId' in read;
}

function semanticReadForSymbol(symbol: PlannedSymbol, source: string, input: CaptureAnalysisInput) {
	if (symbol.kind === 'dom-update') {
		return input.semanticGraph.templateReads.find(
			(read) => read.hostNodeId === symbol.hostNodeId && read.source === source,
		);
	}
	const reads = input.semanticGraph.stateReads.filter((read) => read.source === source);
	if (symbol.kind === 'behavior') {
		const componentName = behaviorComponentName(symbol, input);
		return (componentName && reads.find((read) => read.componentName === componentName)) || reads[0];
	}
	// A name several components declare resolves to the read inside the component that declared the computed.
	const componentId =
		symbol.kind === 'sync-computed-derive' || symbol.kind === 'async-computed-runner'
			? input.semanticGraph.graphBindings.find((binding) => binding.id === symbol.graphNodeId)
					?.componentId
			: undefined;
	const range = componentId ? componentSourceRange(componentId) : undefined;
	return (
		(range &&
			reads.find(
				(read) =>
					read.sourceSpan !== undefined &&
					read.sourceSpan.start >= range.start &&
					read.sourceSpan.end <= range.end,
			)) ||
		reads[0]
	);
}

function componentPropDeclarationForSymbol(
	symbol: PlannedSymbol,
	readSpan: { readonly start: number; readonly end: number } | undefined,
	input: CaptureAnalysisInput,
	bindingId?: string,
) {
	if (bindingId) {
		const direct = input.semanticGraph.componentPropBindings.find(
			(declaration) => declaration.bindingId === bindingId,
		);
		if (direct) return direct;
	}
	const propName =
		symbol.kind === 'dom-update' && symbol.graphNodeId.startsWith('prop:')
			? symbol.graphNodeId === 'prop:props'
				? leadingName(symbol.source)
				: symbol.graphNodeId.slice('prop:'.length)
			: leadingName(symbolSource(symbol));
	return input.semanticGraph.componentPropBindings.find((declaration) => {
		if (declaration.localName !== propName && declaration.propPath[0] !== propName)
			return false;
		if (!readSpan) return true;
		const range = componentSourceRange(declaration.componentId);
		return range ? range.start <= readSpan.start && range.end >= readSpan.end : false;
	});
}

function componentSourceRange(componentId: string) {
	const match = /^component:(\d+):(\d+)$/.exec(componentId);
	return match ? { start: Number(match[1]), end: Number(match[2]) } : undefined;
}

/**
 * What a capture slot is named after: the component and prop an authored read
 * resolves to, or the graph node and path when no prop declares it. Nothing here
 * is a source offset — an id built from offsets moves whenever text is inserted
 * earlier in the module, which makes emitted handler bytes depend on declaration
 * order.
 */
function captureSlotIdentity(
	read: LoweredStateRead,
	declaration: SemanticComponentPropDeclaration | undefined,
	componentName: string | undefined,
	propName: string | undefined,
	routePath: ReadonlyArray<string>,
): string {
	const owner = componentName ?? 'module';
	const prop =
		declaration && declaration.propPath.length > 0
			? declaration.propPath
			: propName
				? [propName]
				: declaration?.propPath;
	return prop
		? `prop:${owner}:${[...prop, ...routePath].join('.')}`
		: `graph:${owner}:${read.graphNodeId}:${routePath.join('.')}`;
}

function captureSlot(
	read: LoweredStateRead,
	symbol: PlannedSymbol,
	input: CaptureAnalysisInput,
	semantics: SymbolSourceSemanticsReader,
	ordinals: Map<string, number>,
): CaptureSlot {
	const declaration = propDeclaration(read, input);
	const componentName = declaration?.componentName ?? read.componentName;
	const propName = read.graphNodeId.startsWith('prop:') ? read.path[0] : undefined;
	const routePath = propName ? read.path.slice(1) : read.path;
	// An absent prop reads as undefined unless a handler calls it, or reads into it, with no guard;
	// a derive reads an absent prop as undefined, as an imported claim's derive already does.
	const absentUse =
		symbol.kind === 'event-handler' || symbol.kind === 'callback-prop'
			? absentPropUse(semantics, symbolSource(symbol), read.source, routePath, handlerSourceStart(symbol, input))
			: null;
	const absentPropIsUndefined =
		symbol.kind === 'sync-computed-derive' ||
		symbol.kind === 'behavior' ||
		(absentUse === null &&
			(symbol.kind === 'event-handler' || symbol.kind === 'callback-prop'));
	// The levels that run this callback know it by its place alone, so it reads the props of the component that wrote it there.
	const readsOwnProps = levelCallbackEdge(symbol, input.semanticGraph.componentEdges) !== undefined;
	let routes = propName && readsOwnProps
		? [ownPropsRoute(propName, routePath)]
		: propName
		? propCaptureRoutes(
				componentName,
				propName,
				routePath,
				input,
				absentPropIsUndefined,
				symbol.kind === 'sync-computed-derive' || symbol.kind === 'async-computed-runner'
					? read
					: undefined,
			).map((route) => withAbsentUse(route, absentUse))
		: [
				{
					kind: 'graph-reference' as const,
					graphNodeId: read.graphNodeId,
					path: read.path,
				},
			];
	const { invokes, passesToCall } = semantics.read(symbolSource(symbol));
	const behaviorMayCall =
		symbol.kind === 'behavior' && (invokes(read.source) || passesToCall(read.source));
	if (
		routes.some((route) => route.kind === 'callback-route') &&
		!behaviorMayCall &&
		!invokes(read.source)
	) {
		routes = routes.map((route) =>
			route.kind === 'callback-route'
				? {
						kind: 'unsupported-opaque' as const,
						componentEdgeId: route.componentEdgeId,
						...(route.componentEdgePath
							? { componentEdgePath: route.componentEdgePath }
							: {}),
						expression: read.source,
						...(read.sourceSpan ? { sourceSpan: read.sourceSpan } : {}),
					}
				: route,
		);
	}
	if (symbol.kind === 'event-handler' || symbol.kind === 'callback-prop') routes = routes.map(asHandlerReads);
	const fieldPaths = constantFieldPaths(symbol, declaration);
	if (fieldPaths) routes = keepConstantFields(routes, fieldPaths);
	// Two reads of the same thing in one symbol stay distinct by arrival order.
	const identity = captureSlotIdentity(read, declaration, componentName, propName, routePath);
	const ordinal = ordinals.get(identity) ?? 0;
	ordinals.set(identity, ordinal + 1);

	return {
		id: `capture-slot:${identity}#${ordinal}`,
		bindingId: read.bindingId ?? `graph-binding:${read.graphNodeId}`,
		source: read.source,
		...(read.sourceSpan ? { sourceSpan: read.sourceSpan } : {}),
		owner: {
			...(declaration?.componentId ? { componentId: declaration.componentId } : {}),
			...(componentName ? { componentName } : {}),
			...(declaration?.sourceSpan ? { declarationSpan: declaration.sourceSpan } : {}),
		},
		...((propName ?? read.followedProp) ? { propName: propName ?? read.followedProp } : {}),
		...(behaviorMayCall ? { mayCall: true as const } : {}),
		...('dependencies' in symbol &&
		symbol.dependencies?.some(({ source, path }) => source === read.source && path[0] === SSR_CALLBACKS_PROP_NAME)
			? { toldById: true as const }
			: {}),
		...(propName &&
		routePath.length === 0 &&
		(symbol.kind === 'event-handler' || symbol.kind === 'callback-prop') &&
		componentName &&
		(readsOwnProps || composesItself(componentName, input.semanticGraph.componentEdges)) &&
		invokes(read.source)
			? { levelCallback: true as const }
			: {}),
		...(propName &&
		routes.some((route) => route.componentEdgeId !== undefined) &&
		input.semanticGraph.components.some((component) => component.name === componentName && (component.exportName || component.otherExportNames))
			? { exportedOwner: true as const }
			: {}),
		path: routePath,
		routes,
		...(fieldPaths ? { fieldPaths } : {}),
	};
}

function keepConstantFields(
	routes: ReadonlyArray<CaptureSlotRoute>,
	fieldPaths: ReadonlyArray<ReadonlyArray<string>>,
): CaptureSlotRoute[] {
	return routes.map((route) =>
		route.kind === 'compiler-known-constant'
			? { ...route, value: valueAlongPaths(route.value, fieldPaths) }
			: route,
	);
}

const ownPropsRoute = (propName: string, readPath: ReadonlyArray<string>): CaptureSlotRoute => ({
	kind: 'graph-reference',
	graphNodeId: PROTOCOL_PROPS_GRAPH_NODE_ID,
	path: [propName, ...readPath],
});

function propCaptureRoutes(
	componentName: string | undefined,
	propName: string,
	readPath: ReadonlyArray<string>,
	input: CaptureAnalysisInput,
	absentPropIsUndefined = false,
	deriveRead?: RowItemDeriveRead,
): ReadonlyArray<CaptureSlotRoute> {
	const edges = componentName
		? input.semanticGraph.componentEdges.filter(
				(edge) => edge.childComponentName === componentName,
			)
		: [];
	// A component that composes itself is entered once per level, and one edge
	// stands for all of them, so no call site's value is the value every instance
	// receives: the read resolves against the level's own props instead.
	if (
		edges.length === 0 ||
		(componentName && composesItself(componentName, input.semanticGraph.componentEdges))
	) {
		return [ownPropsRoute(propName, readPath)];
	}

	return edges.flatMap((edge) =>
		componentEdgePathsEndingAt(edge, input.semanticGraph).map((path) =>
			propCaptureRoute(path, propName, readPath, input, absentPropIsUndefined, deriveRead),
		),
	);
}

// A derive re-runs outside any dispatch, so a row's item reaches it from the props of the
// instance the row placed, which a changed item rebuilds; a handler reads the row's own locals.
type RowItemDeriveRead = { readonly graphNodeId: string; readonly path: ReadonlyArray<string> };

function propCaptureRoute(
	componentEdgePath: ReadonlyArray<SemanticComponentEdge>,
	propName: string,
	readPath: ReadonlyArray<string>,
	input: CaptureAnalysisInput,
	absentPropIsUndefined = false,
	deriveRead?: RowItemDeriveRead,
	forwardedPath: ReadonlyArray<string> = [],
): CaptureSlotRoute {
	const terminalEdge = componentEdgePath.at(-1);
	if (!terminalEdge) {
		throw new Error('Capture route planning requires a terminal component edge.');
	}
	return resolvePropCaptureRoute(
		componentEdgePath,
		componentEdgePath.length - 1,
		propName,
		forwardedPath,
		readPath,
		terminalEdge.id,
		input,
		absentPropIsUndefined,
		deriveRead,
	);
}

function resolvePropCaptureRoute(
	componentEdgePath: ReadonlyArray<SemanticComponentEdge>,
	edgeIndex: number,
	propName: string,
	forwardedPath: ReadonlyArray<string>,
	readPath: ReadonlyArray<string>,
	terminalEdgeId: string,
	input: CaptureAnalysisInput,
	absentPropIsUndefined: boolean,
	deriveRead?: RowItemDeriveRead,
): CaptureSlotRoute {
	const edge = componentEdgePath[edgeIndex];
	if (!edge) throw new Error('Capture route ancestry ended before its terminal value.');
	const edgePathIds = componentEdgePath.map((candidate) => candidate.id);
	const prop = edgePropBinding(edge, propName) ?? spreadCarriedPropBinding(edge, propName);
	if (!prop) {
		if (absentPropIsUndefined) {
			return createCompilerKnownConstantCaptureRoute(terminalEdgeId, edgePathIds, undefined);
		}
		return {
			kind: 'unsupported-opaque',
			componentEdgeId: terminalEdgeId,
			componentEdgePath: edgePathIds,
			expression: propName,
			absentProp: true,
		};
	}
	if (prop.kind === 'graph-reference') {
		const scoped = resolveGraphPath(
			prop.source,
			graphBindingMap(input.semanticGraph, undefined, edge.parentComponentName),
			semanticAliasMap(input.semanticGraph, undefined, edge.parentComponentName),
		);
		if (scoped?.binding.kind === 'prop') {
			const upstreamPropName = scoped.path[0];
			if (edgeIndex > 0 && upstreamPropName) {
				const upstream = resolvePropCaptureRoute(
					componentEdgePath,
					edgeIndex - 1,
					upstreamPropName,
					[...scoped.path.slice(1), ...forwardedPath],
					readPath,
					terminalEdgeId,
					input,
					absentPropIsUndefined,
					deriveRead,
				);
				if (!deriveRead || (upstream.kind !== 'row-local' && !(upstream.kind === 'unsupported-opaque' && upstream.heldByRow)))
					return upstream;
				return {
					kind: 'graph-reference',
					componentEdgeId: terminalEdgeId,
					componentEdgePath: edgePathIds,
					graphNodeId: prop.graphNodeId,
					path: [...prop.path, ...forwardedPath, ...readPath],
					...(edgeIndex < componentEdgePath.length - 1
						? { ownerEdgeCount: edgeIndex }
						: {}),
				};
			}
			const follows = upstreamPropName && !deriveRead
				? input.semanticGraph.graphBindings.find(
						(binding) =>
							binding.componentName === edge.parentComponentName && binding.followsProps?.includes(upstreamPropName),
					)
				: undefined;
			if (follows) {
				return {
					kind: 'graph-reference',
					componentEdgeId: terminalEdgeId,
					componentEdgePath: edgePathIds,
					graphNodeId: follows.id,
					path: [...scoped.path, ...forwardedPath, ...readPath],
					...(edgeIndex < componentEdgePath.length - 1 ? { ownerEdgeCount: edgeIndex } : {}),
				};
			}
			if (upstreamPropName && scoped.bindingId) {
				return {
					kind: 'passthrough-route',
					componentEdgeId: terminalEdgeId,
					componentEdgePath: edgePathIds,
					bindingId: scoped.bindingId,
					propName: upstreamPropName,
					path: [...scoped.path.slice(1), ...forwardedPath],
				};
			}
			return {
				kind: 'unsupported-opaque',
				componentEdgeId: terminalEdgeId,
				componentEdgePath: edgePathIds,
				expression: prop.source,
				...(prop.sourceSpan ? { sourceSpan: prop.sourceSpan } : {}),
			};
		}
		return {
			kind: 'graph-reference',
			componentEdgeId: terminalEdgeId,
			componentEdgePath: edgePathIds,
			graphNodeId: scoped?.binding.id ?? prop.graphNodeId,
			path: [...(scoped?.path ?? prop.path), ...forwardedPath, ...readPath],
			...(edgeIndex < componentEdgePath.length - 1 ? { ownerEdgeCount: edgeIndex } : {}),
			...(scoped?.binding.kind === 'computed' && scoped.binding.async === true
				? { asyncValue: true as const }
				: {}),
		};
	}
	if (prop.kind === 'serializable') {
		return createCompilerKnownConstantCaptureRoute(
			terminalEdgeId,
			edgePathIds,
			valueAtPath(prop.value, forwardedPath),
		);
	}
	if (prop.kind === 'opaque' && prop.buildTimeValue) {
		return createCompilerKnownConstantCaptureRoute(
			terminalEdgeId,
			edgePathIds,
			valueAtPath(prop.buildTimeValue.value, forwardedPath),
		);
	}
	if (prop.kind === 'callback' && forwardedPath.length === 0 && readPath.length === 0) {
		const route = callbackRouteOf(componentEdgePath, edgeIndex, propName, input);
		if (route) return route;
	}

	const rowItem = rowItemPath(prop.source, edge, input);
	if (rowItem && deriveRead && edgeIndex === componentEdgePath.length - 1)
		return ownInstancePropRoute(terminalEdgeId, edgePathIds, deriveRead);
	const rows =
		rowItem && (edge.keyedRepeatScopeIds.length > 1 || input.inOwnRow)
			? nestedRowSteps(rowItem.itemName, edge, input)
			: undefined;
	if (rowItem && ((edge.keyedRepeatScopeIds.length < 2 && !input.inOwnRow) || rows))
		return {
			kind: 'row-local',
			componentEdgeId: terminalEdgeId,
			componentEdgePath: edgePathIds,
			itemName: rowItem.itemName,
			path: [...rowItem.path, ...forwardedPath, ...readPath],
			...(rows ? { rows, rowEdgeId: edge.id } : {}),
		};
	const handlerRoute =
		prop.kind === 'opaque' && prop.handlerValue
			? callbackRouteOf(componentEdgePath, edgeIndex, propName, input)
			: undefined;
	return {
		kind: 'unsupported-opaque',
		componentEdgeId: terminalEdgeId,
		componentEdgePath: edgePathIds,
		expression: prop.source,
		...(handlerRoute ? { handlerRoute: { ...handlerRoute, value: [...forwardedPath, ...readPath] } } : {}),
		...(prop.sourceSpan ? { sourceSpan: prop.sourceSpan } : {}),
		...(readsOnlyRowLocals(prop.source, edge, input) ? { rowValue: true as const } : {}),
		...(rowItemProp(prop) ? { heldByRow: true as const } : {}),
		...(prop.kind === 'opaque' && prop.rowFollows?.readsState ? { rowStateRepeatId: prop.rowFollows.repeatId } : {}),
		...(prop.kind === 'opaque' && prop.fixedValue ? { fixedValue: true as const } : {}),
		...('unroutableHandler' in prop && prop.unroutableHandler
			? { unroutableHandler: prop.unroutableHandler }
			: {}),
	};
}

type CallbackPropSymbol = Extract<PlannedSymbol, { readonly kind: 'callback-prop' }>;

/** The route to the symbol planned for the prop one edge of a path passes, called from the component the path ends at. */
function callbackRouteOf(
	componentEdgePath: ReadonlyArray<SemanticComponentEdge>,
	edgeIndex: number,
	propName: string,
	input: CaptureAnalysisInput,
): Extract<CaptureSlotRoute, { readonly kind: 'callback-route' }> | undefined {
	const edge = componentEdgePath[edgeIndex]!;
	const symbol = input.symbolResolver.symbols.find(
		(candidate): candidate is CallbackPropSymbol =>
			candidate.kind === 'callback-prop' &&
			candidate.componentEdgeId === edge.id &&
			candidate.propName === propName,
	);
	if (!symbol) return undefined;
	const composerPath = componentEdgeInstancePath(
		componentEdgePath.slice(0, edgeIndex),
		input.semanticGraph.componentEdges,
	);
	return {
		kind: 'callback-route',
		componentEdgeId: componentEdgePath.at(-1)!.id,
		componentEdgePath: componentEdgePath.map((candidate) => candidate.id),
		callbackSymbolId: symbol.id,
		...(composerPath ? { composerPath } : {}),
		...(edge.keyedRepeatScopeIds.length > 0 && usesOwnInstance(symbol) ? { writerPieces: edgeIndex } : {}),
		...(edge.keyedRepeatScopeIds.length === 0 &&
		readsProps(symbol) &&
		(input.inOwnRow || symbol.elementHandleReads?.length)
			? { callerEdges: componentEdgePath.length - edgeIndex }
			: {}),
		...callbackRowItems(symbol.source, edge, input),
	};
}

const asHandlerReads = (route: CaptureSlotRoute): CaptureSlotRoute =>
	route.kind === 'unsupported-opaque' && route.handlerRoute ? route.handlerRoute : route;

function usesOwnInstance(symbol: CallbackPropSymbol): boolean {
	return [...(symbol.reads ?? []), ...(symbol.writes ?? [])].some(
		({ graphNodeId }) => protocolInstanceQualifies(graphNodeId) === true,
	);
}

function readsProps(symbol: CallbackPropSymbol): boolean {
	return (symbol.reads ?? []).some(({ graphNodeId }) => graphNodeId.startsWith('prop:'));
}

function callbackRowItems(
	source: string,
	edge: SemanticComponentEdge,
	input: CaptureAnalysisInput,
): Pick<Extract<CaptureSlotRoute, { readonly kind: 'callback-route' }>, 'rowItems' | 'rowEdgeId'> {
	if (!input.inOwnRow || edge.keyedRepeatScopeIds.length === 0) return {};
	const { freeNames } = rowLocalReader(input).read(source);
	const names = new Set(
		input.semanticGraph.keyedRepeats
			.filter((repeat) => edge.keyedRepeatScopeIds.includes(repeat.id) && freeNames.has(repeat.itemName))
			.map((repeat) => repeat.itemName),
	);
	const rowItems = [...names].flatMap((name) => {
		const rows = nestedRowSteps(name, edge, input);
		return rows ? [{ name, rows }] : [];
	});
	return rowItems.length > 0 ? { rowItems, rowEdgeId: edge.id } : {};
}

// A level further down may call this callback, and its event names the items of its own rows.
function levelRows(symbol: PlannedSymbol, input: CaptureAnalysisInput): Pick<ExtractedCaptureSymbol, 'levelRows'> {
	const edge = levelCallbackEdge(symbol, input.semanticGraph.componentEdges);
	if (!edge || symbol.kind !== 'callback-prop') return {};
	const { rowItems } = callbackRowItems(symbol.source, edge, { ...input, inOwnRow: true });
	return rowItems ? { levelRows: rowItems } : {};
}

/** The edge that hands this callback to a component whose levels find it by id. */
function levelCallbackEdge(
	symbol: PlannedSymbol,
	edges: ReadonlyArray<SemanticComponentEdge>,
): SemanticComponentEdge | undefined {
	if (symbol.kind !== 'callback-prop') return undefined;
	const edge = edges.find((candidate) => candidate.id === symbol.componentEdgeId);
	return edge?.props.some(
		(prop) => prop.kind === 'callback' && prop.levelCallback && prop.name === symbol.propName,
	)
		? edge
		: undefined;
}

// An edge prop that is the item of a keyed row the edge renders in, or a static member path on it.
function rowItemPath(
	source: string | undefined,
	edge: SemanticComponentEdge,
	input: CaptureAnalysisInput,
): { readonly itemName: string; readonly path: ReadonlyArray<string> } | undefined {
	if (!source || edge.keyedRepeatScopeIds.length === 0) return undefined;
	const segments = source.trim().split('.');
	if (!segments.every(isIdentifierName)) return undefined;
	const [itemName, ...path] = segments;
	const enclosing = input.semanticGraph.keyedRepeats.filter((repeat) =>
		edge.keyedRepeatScopeIds.includes(repeat.id),
	);
	for (const repeat of enclosing.toReversed()) {
		if (repeat.itemName === itemName) return itemName ? { itemName, path } : undefined;
		const aliased = aliasedItemPath(repeat.itemAliases, source.trim());
		if (aliased) return { itemName: repeat.itemName, path: aliased };
	}
	return undefined;
}

// Rows that share one parent cannot be told apart by position, so an item in nested rows is found by its rows' keys; undefined when a row on the way has no collection to look in.
function nestedRowSteps(
	itemName: string,
	edge: SemanticComponentEdge,
	input: CaptureAnalysisInput,
): ReadonlyArray<RowLocalStep> | undefined {
	const repeatOf = (id: string | undefined) =>
		input.semanticGraph.keyedRepeats.find((repeat) => repeat.id === id);
	let repeat = repeatOf(
		edge.keyedRepeatScopeIds.findLast((id) => repeatOf(id)?.itemName === itemName),
	);
	const steps: RowLocalStep[] = [];
	while (repeat) {
		const rowIndex = edge.keyedRepeatScopeIds.indexOf(repeat.id);
		if (rowIndex < 0) return undefined;
		const step = {
			rowIndex,
			keyPath: repeat.keyPath,
			...(repeat.keyParts ? { keyParts: repeat.keyParts } : {}),
			...(repeat.indexKey ? { indexKey: true as const } : {}),
		};
		if (repeat.collectionGraphNodeId) {
			steps.unshift({
				...step,
				graphNodeId: repeat.collectionGraphNodeId,
				collectionPath: repeat.collectionPath,
			});
			return steps;
		}
		if (!repeat.enclosingItemPath) return undefined;
		steps.unshift({ ...step, itemPath: repeat.enclosingItemPath });
		repeat = repeatOf(repeat.enclosingRepeatId);
	}
	return undefined;
}

// Whether an edge prop's expression reads nothing but the item and index of the keyed rows the edge renders in.
function readsOnlyRowLocals(
	source: string,
	edge: SemanticComponentEdge,
	input: CaptureAnalysisInput,
): boolean {
	if (edge.keyedRepeatScopeIds.length === 0) return false;
	const rowLocals = new Set(
		input.semanticGraph.keyedRepeats.flatMap((repeat) =>
			edge.keyedRepeatScopeIds.includes(repeat.id)
				? [
						repeat.itemName,
						...(repeat.itemAliases ?? []).map((alias) => alias.name),
						...(repeat.indexName ? [repeat.indexName] : []),
					]
				: [],
		),
	);
	const semantics = rowLocalReader(input).read(source);
	return (
		!semantics.analysisFailed &&
		semantics.freeNames.size > 0 &&
		[...semantics.freeNames].every((name) => rowLocals.has(name))
	);
}

const rowLocalReaders = new WeakMap<CaptureAnalysisInput, SymbolSourceSemanticsReader>();

function rowLocalReader(input: CaptureAnalysisInput): SymbolSourceSemanticsReader {
	let reader = rowLocalReaders.get(input);
	if (!reader) rowLocalReaders.set(input, (reader = createSymbolSourceSemanticsReader()));
	return reader;
}

function withAbsentUse(route: CaptureSlotRoute, use: RefusedAbsentUse | null): CaptureSlotRoute {
	return route.kind === 'unsupported-opaque' && route.absentProp && use !== null
		? { ...route, absentUse: use }
		: route;
}

export function createCompilerKnownConstantCaptureRoute(
	componentEdgeId: string,
	componentEdgePath: ReadonlyArray<string>,
	value: unknown,
): Extract<CaptureSlotRoute, { readonly kind: 'compiler-known-constant' }> {
	return {
		kind: 'compiler-known-constant',
		componentEdgeId,
		componentEdgePath,
		value,
	};
}



/**
 * The fields of a destructured prop a symbol reaches: one path per use of the
 * prop in the symbol's source, following static member and index reads
 * (`node.children![0]!.id` reaches `children.0.id`, a method call stops before
 * the method). Null when that cannot be said, and the whole value is kept.
 */
function constantFieldPaths(
	symbol: PlannedSymbol,
	declaration: SemanticComponentPropDeclaration | undefined,
): ReadonlyArray<ReadonlyArray<string>> | null {
	if (!declaration || declaration.propPath.length !== 1) return null;
	const source = symbolSource(symbol);
	if (!source) return null;
	const paths = propFieldPathsMemo(declaration.localName, source, () =>
		propFieldPaths(source, declaration.localName),
	);
	return paths && paths.length > 0 ? paths : null;
}

const propFieldPathsMemo = createSourceMemo<ReadonlyArray<ReadonlyArray<string>> | null>(2048);

function propFieldPaths(
	source: string,
	localName: string,
): ReadonlyArray<ReadonlyArray<string>> | null {
	const semantic = analyzeModule(`(${source});`, { path: CAPTURE_SOURCE_PARSE_FILENAME });
	if (semantic.diagnostics.some(({ severity }) => severity === 'error')) return null;
	return unresolvedReferences(semantic).flatMap(({ name, node, inTypePosition }) =>
		name === localName && !inTypePosition ? [memberPathAbove(node, semantic)] : [],
	);
}

function memberPathAbove(identifier: Node, semantic: AnalyzedModule): string[] {
	const path: string[] = [];
	let current = identifier;
	for (const parent of [...semantic.ancestors(identifier)].slice(1)) {
		if (unwrapTypeAssertion(parent) !== parent || parent.type === 'ChainExpression') {
			current = parent;
			continue;
		}
		if (parent.type !== 'MemberExpression' || parent.object !== current) break;
		const key = memberKey(parent);
		if (key === null) break;
		const above = semantic.parentOf(parent);
		if (above?.type === 'CallExpression' && above.callee === parent) break;
		path.push(key);
		current = parent;
	}
	return path;
}

// What would throw in `source` if the prop that `read` reads were missing, matched on the prop's own root binding.
function absentPropUse(
	semantics: SymbolSourceSemanticsReader,
	source: string,
	read: string,
	pathBelowProp: ReadonlyArray<string>,
	sourceStart: SourcePosition | undefined,
): RefusedAbsentUse | null {
	const chain = semantics.read(read).memberChain;
	const use: AbsentUse | null = chain
		? semantics
				.read(source)
				.absentUse(chain.root, chain.keys.length > pathBelowProp.length ? chain.keys[0] : undefined)
		: { kind: 'use', source: read, offset: 0 };
	if (!use) return null;
	const at = sourceStart ? positionWithin(sourceStart, source, use.offset) : undefined;
	return { kind: use.kind, source: use.source, ...(at ? { at } : {}) };
}

type RefusedAbsentUse = NonNullable<Extract<CaptureSlotRoute, { readonly kind: 'unsupported-opaque' }>['absentUse']>;

function positionWithin(start: SourcePosition, source: string, offset: number): SourcePosition {
	const lines = source.slice(0, offset).split('\n');
	return {
		filename: start.filename,
		line: start.line + lines.length - 1,
		column: lines.length === 1 ? start.column + offset : lines.at(-1)!.length + 1,
	};
}

// Only a handler whose source is its own authored text can be placed in its file.
function handlerSourceStart(symbol: PlannedSymbol, input: CaptureAnalysisInput): SourcePosition | undefined {
	if (symbol.kind !== 'event-handler' && symbol.kind !== 'callback-prop') return undefined;
	const span = 'sourceSpan' in symbol ? symbol.sourceSpan : undefined;
	const module = input.moduleSource;
	if (!span || module === undefined || module.slice(span.start, span.end) !== symbolSource(symbol)) return undefined;
	const { line, column } = sourcePosition(
		moduleLineStarts('', module, () => lineStarts(module)),
		module.length,
		span.start,
	);
	return { filename: span.filename, line, column: column + 1 };
}

// Built once per module: splitting the prefix for every handler made a many-handler file quadratic.
const moduleLineStarts = createSourceMemo<ReadonlyArray<number>>();

function lazySymbolRole(kind: string | undefined): string {
	if (kind === 'event-handler') return 'an event handler';
	if (kind === 'dom-update') return 'a DOM update';
	if (kind === 'sync-computed-derive') return 'a computed';
	if (kind === 'async-computed-runner') return 'an async computed';
	if (kind === 'behavior') return 'an attach behavior';
	return 'code';
}

function opaqueSlotDiagnostics(
	symbol: {
		readonly symbolId: string;
		readonly kind?: string;
		readonly captureSlots: ReadonlyArray<CaptureSlot>;
	},
	input: CaptureAnalysisInput,
): ReadonlyArray<CaptureAnalysisDiagnostic> {
	const reportedRoutes = new Set<string>();
	return symbol.captureSlots.flatMap((slot) =>
		slot.routes.flatMap((route) => {
			if (route.kind !== 'unsupported-opaque') return [];
			const edge = input.semanticGraph.componentEdges.find(({ id }) => id === route.componentEdgeId);
			const componentName = slot.owner.componentName ?? edge?.childComponentName ?? 'unknown component';
			const propName = slot.propName ?? 'unknown prop';
			const routeKey = `${route.componentEdgeId}:${propName}`;
			if (reportedRoutes.has(routeKey)) return [];
			reportedRoutes.add(routeKey);
			const absentUse = route.absentProp ? route.absentUse : undefined;
			const callsAbsent = absentUse?.kind === 'call';
			const absentAction = callsAbsent ? 'calls' : absentUse?.kind === 'member' ? 'reads into' : 'uses';
			const absentSource = absentUse?.source ?? propName;
			const absentAt = absentUse?.at ? ` (${absentUse.at.filename}:${absentUse.at.line}:${absentUse.at.column})` : '';
			const primarySpan = route.sourceSpan ?? (route.absentProp ? edge?.sourceSpan : undefined);
			const repeat =
				route.rowStateRepeatId === undefined
					? undefined
					: input.semanticGraph.keyedRepeats.find(({ id }) => id === route.rowStateRepeatId);
			if (repeat)
				return [
					rowStateDiagnostic({
						route,
						repeat,
						graph: input.semanticGraph,
						componentName,
						propName,
						symbolId: symbol.symbolId,
						primarySpan,
					}),
				];
			return [
				{
					code: CAPTURE_OPAQUE_PROP_CODE,
					severity: 'error' as const,
					phase: CAPTURE_ANALYSIS_PHASE,
					title: 'Lazy handler prop capture is not resumable',
					message: route.absentProp
						? `"${componentName}" ${absentAction} its prop "${propName}" in \`${absentSource}\`${absentAt} without checking that it was passed, and this <${componentName}> passes no "${propName}", so that code would throw when it runs in the browser.`
						: `"${componentName}" reads its prop "${propName}" as \`${slot.source}\` in ${lazySymbolRole(symbol.kind)}, which runs in the browser, but this <${componentName}> passes \`${route.expression}\`: code that runs only while the page renders, with no way for the browser to get its value.`,
					why: route.unroutableHandler
						? route.unroutableHandler.why
						: route.absentProp
							? 'A prop the caller leaves out is undefined. Reading it, or checking it, works; calling it or reading a field of it throws unless the code checks first that it is there.'
							: 'A demanded capture slot must route to a graph node, a compiler-known constant, or a callback symbol. Constant data reaches the browser as its build-time value: literals, object and array literals, and static member or index reads of a module `const` in this file or of a plain-data `const` export of an imported module that no statement there writes through. This expression is none of those - a function call, a `let`, a class instance, a namespace import, or a constant its module mutates - so its value exists only when the render runs.',
					...(primarySpan ? { primarySpan } : {}),
					passId: CAPTURE_ANALYSIS_PASS_ID,
					artifactKeys: ['semanticGraph', 'symbolResolver', 'captureAnalysis'],
					symbolId: symbol.symbolId,
					componentEdgeId: route.componentEdgeId,
					componentName,
					propName,
					source: route.expression,
					suggestions: [
						{
							message: route.unroutableHandler
								? route.unroutableHandler.rewrite
								: route.absentProp
									? !callsAbsent
										? `Read it optionally as ${propName}?.…, guard it with if (${propName}) or ${propName} ? … : …, or pass ${propName} where "${componentName}" is rendered.`
										: `Call it optionally as ${propName}?.(…), guard it with if (${propName}), or pass ${propName} where "${componentName}" is rendered.`
									: route.fixedValue && (symbol.kind === 'event-handler' || symbol.kind === 'callback-prop')
										? `Work the value out inside the handler from what the browser has, such as \`new URLSearchParams(location.search)\` for a value from the page url, or hold it in state() in the component that renders "${componentName}" and pass that.`
										: isEventAttribute(propName)
										? `Pass ${propName} an arrow written inline (${propName}={() => …}) or the name of a const arrow or function declared in the component body (${propName}={add}).`
										: `Pass plain constant data (such as TREE[0] from a module that only declares it), pass a string, number or boolean literal (such as an id) and look the value up inside "${componentName}", or hold the value in state() in the component that renders "${componentName}".`,
						},
					],
					docsUrl: 'https://markless.dev/errors/MARKLESS_CAPTURE_OPAQUE_PROP',
				},
			];
		}),
	);
}

// Several symbols of the child can read the one value a row hands over.
function withoutRepeatedRowState(
	diagnostics: ReadonlyArray<CaptureAnalysisDiagnostic>,
): ReadonlyArray<CaptureAnalysisDiagnostic> {
	const seen = new Set<string>();
	return diagnostics.filter(({ message, componentEdgeId, propName }) => {
		const key = `${componentEdgeId}:${propName}:${message}`;
		return !seen.has(key) && seen.add(key);
	});
}

function rowStateDiagnostic(input: {
	readonly route: Extract<CaptureSlotRoute, { readonly kind: 'unsupported-opaque' }>;
	readonly repeat: SemanticKeyedRepeat;
	readonly graph: SemanticGraphArtifact;
	readonly componentName: string;
	readonly propName: string;
	readonly symbolId: string;
	readonly primarySpan: SourceSpan | undefined;
}): CaptureAnalysisDiagnostic {
	const { route, repeat, graph, componentName, propName, symbolId, primarySpan } = input;
	const item = repeat.itemPattern ?? repeat.itemName;
	return {
		code: CAPTURE_OPAQUE_PROP_CODE,
		severity: 'error',
		phase: CAPTURE_ANALYSIS_PHASE,
		title: 'A row hands on state it looks up with its own item',
		message: `This row gives <${componentName}> \`${route.expression}\` as "${propName}", which reads state with a value of the row's own item \`${item}\`. The browser cannot update that value for one row.`,
		why: 'Each piece of the page is tied to the exact state it shows, or to its row in the list. Which part of the state this value reads is different in every row, so it is tied to neither.',
		...(primarySpan ? { primarySpan } : {}),
		passId: CAPTURE_ANALYSIS_PASS_ID,
		artifactKeys: ['semanticGraph', 'symbolResolver', 'captureAnalysis'],
		symbolId,
		componentEdgeId: route.componentEdgeId,
		componentName,
		propName,
		source: route.expression,
		suggestions: [
			{
				message: rowValueAdvice(repeat, graph, { source: route.expression, name: propName }),
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_CAPTURE_OPAQUE_PROP',
	};
}

/**
 * A prop the emitted symbol still names, with no capture slot behind it.
 *
 * State lowering reduces plain dotted prop paths; an indexed one
 * (`steps[0].target`) produces no read at all, so the prop name survives into
 * the emitted handler module as a free identifier and the first dispatch throws
 * `ReferenceError`. A build that passes and then crashes is worse than a build
 * that refuses, so it refuses here.
 */
function unreducedPropReadDiagnostics(
	symbol: {
		readonly symbolId: string;
		readonly source: string;
		readonly owner?: { readonly componentName?: string };
		readonly captureSlots: ReadonlyArray<CaptureSlot>;
	},
	plan: PlannedSymbol | undefined,
	input: CaptureAnalysisInput,
	semantics: SymbolSourceSemanticsReader,
): ReadonlyArray<CaptureAnalysisDiagnostic> {
	const sourceSemantics = semantics.read(symbol.source);
	const { freeNames, analysisFailed } = sourceSemantics;
	if (analysisFailed || freeNames.size === 0) return [];
	const routed = new Set(
		symbol.captureSlots.flatMap((slot) => (slot.propName ? [slot.propName] : [])),
	);
	const span = plan && 'sourceSpan' in plan ? plan.sourceSpan : undefined;

	return input.semanticGraph.componentPropBindings.flatMap((declaration) => {
		if (!declaration.localName || !freeNames.has(declaration.localName)) return [];
		if (declaration.defaultedGraphNodeId !== undefined) return [];
		if (!declarationOwnsSymbol(declaration, symbol.owner?.componentName, span)) return [];
		const propName = declaration.propPath[0] ?? declaration.localName;
		if (routed.has(propName) || routed.has(declaration.localName)) return [];
		const wholeProps = declaration.propPath.length === 0;
		const memberKeys = wholeProps
			? sourceSemantics.staticMemberKeys(declaration.localName)
			: null;
		if (memberKeys && memberKeys.size > 0 && [...memberKeys].every((key) => routed.has(key)))
			return [];
		const componentName = declaration.componentName;
		return [
			{
				code: CAPTURE_OPAQUE_PROP_CODE,
				severity: 'error' as const,
				phase: CAPTURE_ANALYSIS_PHASE,
				title: 'Lazy handler prop capture is not resumable',
				message: wholeProps
					? `Cannot bind lazy symbol "${symbol.symbolId}" because "${componentName}" uses its whole props object "${declaration.localName}" in \`${symbol.source}\` - passed on, spread, destructured, or indexed with a runtime key - so the compiler cannot tell which props it needs, and "${declaration.localName}" would reach the browser unbound.`
					: `Cannot bind lazy symbol "${symbol.symbolId}" because prop "${propName}" for "${componentName}" is read through a path the compiler cannot reduce to a capture slot, so "${declaration.localName}" would reach the browser unbound.`,
				why: 'A demanded capture slot must route to a graph node, a compiler-known constant, or a callback symbol. A prop path state lowering cannot reduce - an indexed element, a computed key, or an optional-chained call with no plain read beside it - produces no route at all, and the emitted handler would throw a ReferenceError on its first dispatch.',
				primarySpan: declaration.sourceSpan,
				passId: CAPTURE_ANALYSIS_PASS_ID,
				artifactKeys: ['semanticGraph', 'symbolResolver', 'captureAnalysis'],
				symbolId: symbol.symbolId,
				componentName,
				propName,
				source: symbol.source,
				suggestions: [
					{
						message: wholeProps
							? `Read each prop by name (${declaration.localName}.title or ${declaration.localName}['title']), or destructure the parameter (function ${componentName}({ title })).`
							: `Read ${declaration.localName} through plain property access (${declaration.localName}.someName), or pass the value this handler needs as its own prop.`,
					},
				],
				docsUrl: 'https://markless.dev/errors/MARKLESS_CAPTURE_OPAQUE_PROP',
			},
		];
	});
}

// Which component's props a symbol may name: the component its own capture
// slots already named, or - for a symbol with no slots yet - the one whose
// source range contains it.
function declarationOwnsSymbol(
	declaration: SemanticComponentPropDeclaration,
	ownerComponentName: string | undefined,
	span: SourceSpan | undefined,
): boolean {
	if (ownerComponentName !== undefined) return declaration.componentName === ownerComponentName;
	const range = componentSourceRange(declaration.componentId);
	return Boolean(span && range && range.start <= span.start && range.end >= span.end);
}

const computedOwner = (symbol: PlannedSymbol, graph: CaptureAnalysisInput['semanticGraph']) =>
	'graphNodeId' in symbol
		? graph.graphBindings.find(({ id }) => id === symbol.graphNodeId)?.componentName
		: undefined;

const awaitedIn = (graph: CaptureAnalysisInput['semanticGraph'], componentName: string | undefined) =>
	(graph.awaitedInBody ?? []).flatMap((awaited) =>
		componentName !== undefined && awaited.componentName === componentName ? [awaited.diagnostic] : [],
	);

// `binding` is the component-local the symbol was proven to read. It is absent
// when the source itself could not be analyzed: there is no name to blame, but
// the captures are unknown, which refuses for the same reason.
function unsupportedCaptureDiagnostic(
	symbol: {
		readonly symbolId: string;
		readonly kind: PlannedSymbol['kind'];
		readonly source: string;
	},
	binding: SemanticLocalBinding | undefined,
): CaptureAnalysisDiagnostic {
	const span = binding?.sourceSpan ? { primarySpan: binding.sourceSpan } : {};
	const suggestions = [
		{
			message: binding
				? suggestionForBinding(binding.kind, symbol.kind)
				: UNREADABLE_SOURCE_SUGGESTION,
		},
	];
	const shared = {
		severity: 'error' as const,
		phase: CAPTURE_ANALYSIS_PHASE,
		...span,
		passId: CAPTURE_ANALYSIS_PASS_ID,
		artifactKeys: ['semanticGraph', 'symbolResolver', 'captureAnalysis'],
		symbolId: symbol.symbolId,
		source: symbol.source,
		suggestions,
	};

	if (symbol.kind === 'event-handler' || symbol.kind === 'callback-prop') {
		return {
			...shared,
			code: EVENT_HANDLER_EMIT_UNSUPPORTED_CODE,
			title: 'This event handler cannot run in the browser yet',
			message: binding
				? `Cannot emit lazy ${symbol.kind} symbol "${symbol.symbolId}" because it reads component-local "${binding.name}", a local ${bindingKindLabel(binding.kind)} value that cannot cross a resume boundary.`
				: `Cannot emit lazy ${symbol.kind} symbol "${symbol.symbolId}" because ${UNREADABLE_SOURCE_REASON}`,
			why: 'Lazy handler symbols run after browser resume. Handler bodies may use graph references, element handles, props/shared values, module imports, or serializable capture-plane inputs; unsupported body locals would otherwise become silent no-op code.',
			docsUrl: 'https://markless.dev/errors/MARKLESS_EVENT_HANDLER_EMIT_UNSUPPORTED',
		};
	}

	if (symbol.kind === 'behavior') {
		return {
			...shared,
			code: BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED_CODE,
			title: 'This element behavior cannot run in the browser yet',
			message: binding
				? `Cannot emit lazy behavior symbol "${symbol.symbolId}" because it reads component-local "${binding.name}", a local ${bindingKindLabel(binding.kind)} value that cannot cross a resume boundary.`
				: `Cannot emit lazy behavior symbol "${symbol.symbolId}" because ${UNREADABLE_SOURCE_REASON}`,
			why: 'Element behavior symbols run after browser resume. Behavior factories may use module functions, graph inputs, element handles, props/shared values, or serializable capture-plane inputs; unsupported body locals would otherwise become missing behavior code.',
			docsUrl: 'https://markless.dev/errors/MARKLESS_BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED',
		};
	}

	return {
		...shared,
		code: CAPTURE_UNSUPPORTED_VALUE_CODE,
		title: binding
			? `Cannot capture local ${bindingKindLabel(binding.kind)} in lazy symbol`
			: 'Cannot check the captures of this lazy symbol',
		message: binding
			? `Cannot capture "${binding.name}" in lazy ${symbol.kind} symbol "${symbol.symbolId}" because local ${bindingKindLabel(binding.kind)} values cannot cross a resume boundary.`
			: `Cannot emit lazy ${symbol.kind} symbol "${symbol.symbolId}" because ${UNREADABLE_SOURCE_REASON}`,
		why: 'Lazy symbols run after browser resume. Captures must be graph references, element handles, props/shared values, module imports, or serializable constants.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_CAPTURE_UNSUPPORTED_VALUE',
	};
}

// Class instances in the values the payload carries: a shared() factory's return, and a state() initializer.

type ClassInstanceProperty = {
	readonly path: string;
	readonly constructorName: string;
	readonly sourceSpan?: SourceSpan;
};

function classInstanceValueDiagnostics(
	semanticGraph: CaptureAnalysisInput['semanticGraph'],
): ReadonlyArray<CaptureAnalysisDiagnostic> {
	const diagnostics: CaptureAnalysisDiagnostic[] = [];

	for (const definition of semanticGraph.sharedDefinitions ?? []) {
		for (const returned of factoryReturnExpressions(definition.factorySource)) {
			if (isClassInstanceValue(returned)) {
				diagnostics.push(
					sharedFactoryClassInstanceDiagnostic(
						definition,
						constructorDisplayName(returned),
					),
				);
				continue;
			}
			for (const property of classInstanceProperties(returned)) {
				diagnostics.push(sharedFactoryPropertyDiagnostic(definition, property));
			}
		}
	}

	for (const binding of semanticGraph.graphBindings ?? []) {
		if (binding.kind !== 'state') continue;
		for (const instance of binding.classInstances ?? []) {
			diagnostics.push(
				instance.path.length === 0
					? stateClassInstanceDiagnostic(binding, instance)
					: stateInitializerPropertyDiagnostic(binding, {
							path: instance.path.join('.'),
							constructorName: `a \`${instance.source}\``,
							...(instance.sourceSpan ? { sourceSpan: instance.sourceSpan } : {}),
						}),
			);
		}
	}

	return diagnostics;
}

function stateClassInstanceDiagnostic(
	binding: SemanticGraphBinding,
	instance: SemanticStateClassInstance,
): CaptureAnalysisDiagnostic {
	const held = instance.element
		? `an array of \`${instance.constructorName}\` instances, \`${instance.source}\``
		: `a \`${instance.constructorName}\` instance, \`${instance.source}\``;
	return {
		code: STATE_CLASS_INSTANCE_CODE,
		severity: 'error',
		phase: CAPTURE_ANALYSIS_PHASE,
		passId: CAPTURE_ANALYSIS_PASS_ID,
		artifactKeys: ['semanticGraph', 'captureAnalysis'],
		...(instance.sourceSpan ? { primarySpan: instance.sourceSpan } : {}),
		source: instance.source,
		statePath: binding.name,
		title: 'A class instance cannot be stored in state',
		message: `state "${binding.name}" holds ${held}. Class instances in state are not supported yet: the server render cannot write one into the page, and a method that changes \`this\` records no change, so the page would not update.`,
		why: 'state() crosses from the server to the browser as data. A class instance is data plus methods, and the methods do not cross: the browser would get a plain object, and a write made inside a method is invisible to Markless.',
		suggestions: [
			{
				message: `Keep the fields as plain data in state and turn each method into a function beside it that takes the data: \`function update(${binding.name}, ...) { ... }\`, called as \`update(${binding.name}, ...)\`. Markless tracks what that function changes.`,
			},
			{
				message: `Or keep plain data in state and build the ${instance.constructorName} inside the handler that needs it: \`const value = new ${instance.constructorName}(...)\`, call its methods, then write the fields you need back to state.`,
			},
		],
		docsUrl: `https://markless.dev/errors/${STATE_CLASS_INSTANCE_CODE}`,
	};
}

function sharedFactoryClassInstanceDiagnostic(
	definition: SemanticSharedDefinition,
	constructorName: string,
): CaptureAnalysisDiagnostic {
	return {
		code: SHARED_FACTORY_CLASS_INSTANCE_CODE,
		severity: 'error',
		phase: CAPTURE_ANALYSIS_PHASE,
		passId: CAPTURE_ANALYSIS_PASS_ID,
		artifactKeys: ['semanticGraph', 'captureAnalysis'],
		...(definition.sourceSpan ? { primarySpan: definition.sourceSpan } : {}),
		source: definition.factorySource,
		title: 'A shared() factory cannot return a class instance',
		message: `shared() definition "${definition.name}" returns ${constructorName}, so the definition declares no fields at all: the payload carries nothing for it, and both the server render and the browser handler name a value that was never built.`,
		why: 'A shared() factory declares the graph fields the payload carries and the server render rebuilds. A class instance declares none, so every read of it is a reference to a binding that does not exist in the module doing the reading.',
		suggestions: [
			{
				message: `Return a plain object instead: the durable data becomes fields, and the behaviour becomes methods on the same object (\`shared(() => ({ index: 0, next() { ... } }))\`).`,
			},
			{
				message: `Keep a real ${constructorName} browser-side by declaring it in its own module and importing it. An imported binding is carried into the handler module that uses it, so the instance is built there — after resume, on first interaction — and never has to cross the boundary.`,
			},
		],
		docsUrl: `https://markless.dev/errors/${SHARED_FACTORY_CLASS_INSTANCE_CODE}`,
	};
}

function sharedFactoryPropertyDiagnostic(
	definition: SemanticSharedDefinition,
	property: ClassInstanceProperty,
): CaptureAnalysisDiagnostic {
	return {
		...classInstancePropertyShared(property),
		...(definition.sourceSpan ? { primarySpan: definition.sourceSpan } : {}),
		source: definition.factorySource,
		message: `shared() definition "${definition.name}" puts ${property.constructorName} on "${property.path}". The server render rebuilds this object from its declared graph fields only, so "${property.path}" is missing during render and reading through it throws.`,
	};
}

function stateInitializerPropertyDiagnostic(
	binding: SemanticGraphBinding,
	property: ClassInstanceProperty,
): CaptureAnalysisDiagnostic {
	return {
		...classInstancePropertyShared(property),
		...(property.sourceSpan
			? { primarySpan: property.sourceSpan }
			: binding.sourceSpan
				? { primarySpan: binding.sourceSpan }
				: {}),
		source: binding.initializerSource ?? '',
		message: `state "${binding.name}" initializes "${property.path}" with ${property.constructorName}. The payload carries no value for that field, and a method reached through it is read off the graph as a plain property, so it runs with no receiver and \`this\` is undefined.`,
	};
}

function classInstancePropertyShared(
	property: ClassInstanceProperty,
): Omit<CaptureAnalysisDiagnostic, 'message' | 'source'> {
	return {
		code: STATE_PROPERTY_CLASS_INSTANCE_CODE,
		severity: 'error',
		phase: CAPTURE_ANALYSIS_PHASE,
		passId: CAPTURE_ANALYSIS_PASS_ID,
		artifactKeys: ['semanticGraph', 'captureAnalysis'],
		title: 'A class instance cannot be a field of a shared() or state() value',
		why: 'Only declared graph fields cross the boundary. A class instance is not one, so the rebuilt object has a hole where the field was, and any method reached through the graph arrives unbound.',
		suggestions: [
			{
				message: `Make the durable data plain fields on the same object, and put the behaviour beside them as methods (\`{ index: 0, next() { ... } }\`).`,
			},
			{
				message: `Keep a real ${property.constructorName} browser-side by declaring it in its own module and importing it, so it is built inside the handler module that uses it rather than crossing the boundary.`,
			},
		],
		docsUrl: `https://markless.dev/errors/${STATE_PROPERTY_CLASS_INSTANCE_CODE}`,
	};
}

/** The expressions a factory returns, without the parentheses around them. */
function factoryReturnExpressions(factorySource: string): ReadonlyArray<Node> {
	const factory = parsedExpression(factorySource);
	return isFunctionNode(factory) ? returnedExpressions(factory).map(unwrapParens) : [];
}

/**
 * Class-instance fields of an object literal, addressed by the path the author
 * reads them at. Nested object literals count — a rebuilt `{ a: { nav } }` has
 * the same hole one level down — but arrays and function bodies do not, because
 * neither is a field the graph declares.
 */
function classInstanceProperties(node: Node, prefix = ''): ReadonlyArray<ClassInstanceProperty> {
	if (node.type !== 'ObjectExpression') return [];

	return node.properties.flatMap((property) => {
		const key = property.type === 'Property' ? propertyKey(property) : null;
		if (property.type !== 'Property' || key === null) return [];
		const path = prefix ? `${prefix}.${key}` : key;
		const value = unwrapParens(property.value);
		return isClassInstanceValue(value)
			? [{ path, constructorName: constructorDisplayName(value) }]
			: classInstanceProperties(value, path);
	});
}

/** How the message names the constructor. Display only — the classification is `isClassInstanceValue`. */
const constructorDisplayName = (node: Node): string =>
	node.type === 'NewExpression' && node.callee.type === 'Identifier'
		? `a \`new ${node.callee.name}()\``
		: 'a class instance';

const unwrapParens = (node: Node): Node =>
	node.type === 'ParenthesizedExpression' ? unwrapParens(node.expression) : node;

/** The single expression a source spells, or null when it does not parse as one. */
function parsedExpression(source: string): Node | null {
	try {
		const [statement] = parseJavaScriptModule(`(${source});`, CAPTURE_SOURCE_PARSE_FILENAME).body;
		return statement?.type === 'ExpressionStatement' ? unwrapParens(statement.expression) : null;
	} catch {
		return null;
	}
}

const AWAITED_VALUE_CODE = 'MARKLESS_AWAITED_VALUE_IN_BODY' as const;

const UNREADABLE_SOURCE_REASON =
	'the compiler could not read its source, so the values it captures across the resume boundary are unknown.';

const UNREADABLE_SOURCE_SUGGESTION =
	'Simplify the body until the compiler can read it: move helpers to module scope and keep the body to graph references, element handles, props/shared values, and serializable values.';

function bindingKindLabel(kind: SemanticLocalBinding['kind']): string {
	if (kind === 'class-instance') return 'class instance';
	if (kind === 'dom-node') return 'DOM node';
	if (kind === 'non-serializable-constant') return 'non-serializable constant';

	return 'function';
}

function suggestionForBinding(
	kind: SemanticLocalBinding['kind'],
	symbolKind: PlannedSymbol['kind'],
): string {
	if (kind === 'class-instance') {
		return 'Represent durable data with state()/computed(), hoist serializable helpers to module scope, or move DOM-backed setup into a host element behavior with attach.';
	}

	if (kind === 'dom-node') {
		return 'Use element() with el={...} for DOM locators, or move DOM-backed setup into a host element behavior with attach.';
	}

	if (kind === 'non-serializable-constant') {
		return 'Keep captured constants serializable, move functions to module scope, or represent durable data with state()/computed().';
	}

	if (symbolKind === 'event-handler' || symbolKind === 'callback-prop')
		return 'Declare the function with `function` or `const` so the handler can run its definition, or represent durable data with state()/computed().';
	if (symbolKind === 'behavior')
		return 'Declare the function with `function` or `const`, and pass the state() and prop values a behavior factory or the functions it calls read as arguments, as in attach={setup(value)}. A function written in the attribute may call one that reads or writes them: attach={(element) => setup(element)}.';
	return 'Move the helper to module scope, inline the derivation, or represent durable data with state()/computed().';
}

function symbolSource(symbol: PlannedSymbol): string {
	if (symbol.kind === 'event-handler') return symbol.source;
	if (symbol.kind === 'callback-prop') return symbol.source;
	if (symbol.kind === 'dom-update') return symbol.source;
	if (symbol.kind === 'behavior') return symbol.source;
	if (symbol.kind === 'async-computed-runner') return symbol.source;
	if (symbol.kind === 'sync-computed-derive') return symbol.source;
	if (symbol.kind === 'state-initializer') return symbol.source;

	return '';
}
