import { sharedDefinitionFilename } from './foreign-scope.ts';
import { updateMomentWriteDiagnostics } from './update-moment-writes.ts';
import type {
	CaptureSlot,
	SemanticSharedInstance,
	BoundSymbolResolverArtifact,
	BoundSymbolResolverInput,
	BoundSymbolResolverRow,
	BoundSymbolCaptureRoute,
	RowLocalStep,
	ExtractedCaptureSymbol,
	HandlerSpelling,
	LoweredElementHandleRead,
	LoweredStateRead,
	LoweredStateWrite,
	LoweredWriteThrough,
	PlannedSymbol,
	StateLoweringDiagnostic,
	PlannedSymbolCrossModuleInline,
	RespelledCallback,
	SemanticGraphAlias,
	SemanticGraphArtifact,
	SemanticGraphBinding,
	SemanticModuleImport,
	SourceSpan,
	SymbolResolverInput,
	SymbolResolverPlan,
} from '../artifacts.ts';
import {
	asyncComputedReadPath,
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
	type ResolvedGraphPath,
} from '../artifact-helpers/graph-paths.ts';
import {
	protocolBoundSymbolPrefix,
	protocolBoundSymbolSegment,
	protocolInstanceQualifies,
} from '@markless/serializer';
import { sourceWithoutStringOrCommentText } from '../artifact-helpers/source-text.ts';
import {
	componentEdgeHostSegment,
	componentEdgeInstancePath,
	componentEdgeInstanceSegment,
	componentEdgePathsEndingAt,
} from '../component-edge-instance.ts';
import type { Expression } from '@markless/yuku/yuku';
import {
	getIdentifierName,
	isFunctionExpressionNode,
	isFunctionNode,
	memberKey,
	walkNode,
	type FunctionNode,
} from '../ast/nodes.ts';
import { parseJavaScriptModule, type Program } from '../js-ast.ts';
import { unchained } from './semantic-graph/client-env.ts';
import { COMPONENT_EDGE_ID_PREFIX } from '../component-edge-instance.ts';
import { createSourceMemo } from './semantic-graph/shared-ast.ts';
import {
	createSymbolSourceSemanticsReader,
	type SymbolSourceSemanticsReader,
} from './capture-semantics.ts';
import {
	componentSharedSeedWrite,
	resolveSharedInstanceGraphPath,
	sharedCallbackSlotGraphNodeId,
	sharedInstanceVisibleFrom,
} from './semantic-graph/collect-shared.ts';
import { isUpdateMomentEvent } from '@markless/web/fns/update-moment-names';
import { asyncKeyInputs, asyncReach } from './paired-async-values.ts';
import { handlerCatchBoundaryIds, resolveBoundaryRunners } from './public-render/boundary-runner.ts';
import { forwardedSpreadAttributeUpdates } from './spread-forwarding.ts';
import { withReadsAfterWrite } from './reads-after-write.ts';
import { leadingName, standsAlone } from '../artifact-helpers/names.ts';
import { shortHash } from '../artifact-helpers/short-hash.ts';

type ListedEvent = SymbolResolverInput['payloadArena']['view']['events'][number];

/**
 * The handler lists (`onClick={[a, b]}`) whose rest a late failure has to stop, by host and event
 * name. A handler that throws at once already ends its list where it is run; one whose promise
 * rejects may be answered by a `@catch` first, and then nothing at the run tells it failed.
 */
function listsThatCanFailLate(events: ReadonlyArray<ListedEvent>): ReadonlyMap<string, string> {
	const byHost = new Map<string, ListedEvent[]>();
	for (const event of events) {
		if (event.handlerSource === undefined || isUpdateMomentEvent(event.eventName)) continue;
		const key = `${event.hostNodeId}:${event.eventName}`;
		byHost.set(key, [...(byHost.get(key) ?? []), event]);
	}
	return new Map(
		[...byHost]
			.filter(([, list]) =>
				list.slice(0, -1).some((event) => event.handlerReturnsPromise || event.handlerMayReject),
			)
			// Two files' lists can meet on one element, so the name holds more than the host.
			.map(([key, list]) => [key, shortHash([key, ...list.map((event) => event.handlerSource)].join('\n'))]),
	);
}

export function planSymbolResolver(input: SymbolResolverInput): SymbolResolverPlan {
	const symbols: PlannedSymbol[] = [];
	let nextSymbolId = 0;
	// One reader per plan run, so a source shared by several symbols is analyzed
	// once and nothing is retained between compilations.
	const semanticsReader = createSymbolSourceSemanticsReader();
	// A handle this module hands to a child part through `el=` is still a handle
	// here, even though no element of this module's own markup binds it.
	const reachableElementHandles = [
		...input.payloadArena.view.elementHandles,
		...input.semanticGraph.componentEdges.flatMap((edge) =>
			edge.props.flatMap((prop) =>
				prop.kind === 'graph-reference' && prop.graphBindingKind === 'element'
					? [{ name: prop.source }]
					: [],
			),
		),
	];
	// Every handle this module can name, by the graph node state lowering resolves
	// its reads to. A read that lands here is a handle read, not a state read.
	const handlesByGraphNodeId = elementHandlesByGraphNodeId(
		input.payloadArena,
		input.semanticGraph,
	);

	const required = requiredElementHandles(input.semanticGraph);
	const handleReadsOf = (reads: ReadonlyArray<LoweredStateRead> | undefined) =>
		elementHandleReads(reads, handlesByGraphNodeId).map((read) =>
			required.ids.has(read.handleId) ? { ...read, required: true as const } : read,
		);
	const handleCallsOf = (source: string) =>
		collectElementHandleCalls(source, reachableElementHandles).map((call) =>
			required.names.has(call.handleName) ? { ...call, required: true as const } : call,
		);
	const entryMarksOf = entryMarksResolver(input.semanticGraph);
	const numberReads = input.semanticGraph.templateReads.filter((read) => read.numberField);
	const numberHosts = new Set(numberReads.map((read) => read.hostNodeId));
	const rowNumberHosts = new Set(numberReads.flatMap((read) => (read.keyedRepeatId ? [read.hostNodeId] : [])));

	// `onClick={[a, b]}` is several records on one host and event name. Their
	// authored order is the order they run, and `order` is where the view payload
	// files each symbol inside that record's single `symbolIds` list.
	const eventHandlerOrder = new Map<string, number>();
	const boundaryRunners = resolveBoundaryRunners(input.semanticGraph);
	const handlerTargets = handlerCatchBoundaryIds(input.semanticGraph);
	const catchRunnerFor = (boundaryId: string | undefined) =>
		(boundaryId ? boundaryRunners.get(boundaryId)?.runnerGraphNodeId : undefined) ?? undefined;
	// A boundary a handler can fail also re-runs its own gate, after every value it reads.
	const boundaryResets = (boundaryId: string): ReadonlyArray<ReadonlyArray<string>> => {
		const resets = resetOrder(
			(boundaryRunners.get(boundaryId)?.reads ?? []).map((read) => read.graphNodeId),
			input.semanticGraph.graphBindings,
		);
		const runner = catchRunnerFor(boundaryId);
		return handlerTargets.has(boundaryId) && runner && !resets.some(([id]) => id === runner)
			? [...resets, [runner, ...resets.map(([id]) => id!)]]
			: resets;
	};
	const lists = listsThatCanFailLate(input.payloadArena.view.events);
	const momentWrites: StateLoweringDiagnostic[] = [];
	for (const event of input.payloadArena.view.events) {
		if (event.handlerSource === undefined) continue;

		const orderKey = `${event.hostNodeId}:${event.eventName}`;
		const order = eventHandlerOrder.get(orderKey) ?? 0;
		eventHandlerOrder.set(orderKey, order + 1);
		const sourceSpan = event.handlerSpan;
		const inlined = inlineSharedMethodCalls(
			event.handlerSource,
			input.semanticGraph,
			semanticsReader,
			instancesUsedIn(
				input.semanticGraph.sharedInstances,
				[sourceSpan, ...(event.handlerDefinitionSpans ?? [])],
				event.componentName,
			),
		);
		const source = inlined.source;
		const fileNames = fileNamesOf(event.handlerSpellings);
		const moduleImports = referencedModuleImports(input.semanticGraph.moduleImports, source, fileNames);
		const crossModuleInline = crossModuleInlineMark(
			inlined.foreignBodies,
			input.semanticGraph.moduleImports,
		);
		const renames = [
			...inlined.renames,
			...handlerRenames(event.handlerSpellings, [sourceSpan, ...(event.handlerDefinitionSpans ?? [])]),
		];
		const reads = eventReads(
			withInlinedNames(input.stateLowering?.reads, renames, semanticsReader),
			[sourceSpan, ...inlined.spans, ...(event.handlerDefinitionSpans ?? [])],
			source,
			semanticsReader,
		);

		const loweredWrites = withInlinedNames(input.stateLowering?.writes, renames, semanticsReader);
		const writes = eventWrites(source, loweredWrites, [
			sourceSpan,
			...inlined.spans,
			...(event.handlerDefinitionSpans ?? []),
		]);
		momentWrites.push(...updateMomentWriteDiagnostics(event.eventName, writes, sourceSpan));
		const shownReads = handlerShownReads(reads, writes, input.semanticGraph);
		const entryMarks = entryMarksOf(ownTurnWrites(source, writes, semanticsReader));
		const catchRunnerGraphNodeId = catchRunnerFor(event.handlerCatchBoundaryId);

		symbols.push({
			id: `symbol:${nextSymbolId++}`,
			kind: 'event-handler',
			hostNodeId: event.hostNodeId,
			eventName: event.eventName,
			source,
			sourceSpan,
			parameters: event.handlerParameters,
			...(fileNames ? { fileNames } : {}),
			...(moduleImports.length > 0 ? { moduleImports } : {}),
			...(crossModuleInline ? { crossModuleInline } : {}),
			...respelledCallbacks(inlined.renames, input.semanticGraph.sharedCallbackInvocations, semanticsReader),
			...(inlined.factoryLocals.length > 0 ? { inlinedFactoryLocals: inlined.factoryLocals } : {}),
			order,
			reads,
			writes,
			...(shownReads ? { shownReads } : {}),
			...(entryMarks ? { entryMarks } : {}),
			elementHandleCalls: handleCallsOf(source),
			elementHandleReads: handleReadsOf(reads),
			...(event.handlerCatchResets?.length
				? {
						catchResets: event.handlerCatchResets.map((reset) => ({
							name: reset.name,
							resets: boundaryResets(reset.boundaryId),
						})),
					}
				: {}),
			...(catchRunnerGraphNodeId ? { catchRunnerGraphNodeId } : {}),
			...(event.eventName === 'submit' && (event.handlerReturnsPromise || event.handlerMayReject)
				? { submitsOnce: true as const }
				: {}),
			...(event.fieldReads && !event.relayedPropName && rowNumberHosts.has(event.hostNodeId) ? { rowNumberField: true as const } : {}),
			...(lists.has(orderKey) ? { inList: lists.get(orderKey)! } : {}),
			...(event.fieldFollows && !event.relayedPropName ? { fieldFollows: event.fieldFollows } : {}),
			...(event.fieldReads && !event.relayedPropName
				? { seesFieldAtEvent: true as const, ...(event.notesFieldWrites && { notesFieldWrites: true as const }) }
				: {}),
		});
	}

	for (const edge of input.semanticGraph.componentEdges) {
		for (const edgeProp of edge.props) {
			const prop = plannedCallback(edgeProp);
			if (!prop) continue;
			// A callback prop carries no runtime shared instance either, so a method
			// it calls is inlined the way an event handler's is.
			const inlined = inlineSharedMethodCalls(
				prop.source,
				input.semanticGraph,
				semanticsReader,
				instancesUsedIn(
					input.semanticGraph.sharedInstances,
					[prop.sourceSpan, ...(prop.definitionSpans ?? [])],
					edge.parentComponentName,
				),
			);
			const source = inlined.source;
			const fileNames = fileNamesOf(prop.spellings);
			const moduleImports = referencedModuleImports(
				input.semanticGraph.moduleImports,
				source,
				fileNames,
			);
			const crossModuleInline = crossModuleInlineMark(
				inlined.foreignBodies,
				input.semanticGraph.moduleImports,
			);
			const renames = [
				...inlined.renames,
				...handlerRenames(prop.spellings, [prop.sourceSpan, ...(prop.definitionSpans ?? [])]),
			];
			const reads = prop.relayedRead
				? [prop.relayedRead]
				: eventReads(
						withInlinedNames(input.stateLowering?.reads, renames, semanticsReader),
						[
							prop.sourceSpan,
							...inlined.spans,
							...('definitionSpans' in prop ? (prop.definitionSpans ?? []) : []),
						],
						source,
						semanticsReader,
					);
			const loweredWrites = withInlinedNames(input.stateLowering?.writes, renames, semanticsReader);
			const callbackWrites = eventWrites(source, loweredWrites, [
				prop.sourceSpan,
				...inlined.spans,
				...('definitionSpans' in prop ? (prop.definitionSpans ?? []) : []),
			]);
			const callbackEntryMarks = entryMarksOf(ownTurnWrites(source, callbackWrites, semanticsReader));
			const catchRunnerGraphNodeId = catchRunnerFor(
				'catchBoundaryId' in prop ? prop.catchBoundaryId : undefined,
			);
			symbols.push({
				id: `symbol:${nextSymbolId++}`,
				kind: 'callback-prop',
				componentEdgeId: edge.id,
				propName: prop.name,
				...(prop.answersValue ? { answersValue: true as const } : {}),
				source,
				sourceSpan: prop.sourceSpan,
				parameters: prop.parameters ?? [],
				...(fileNames ? { fileNames } : {}),
				...(moduleImports.length > 0 ? { moduleImports } : {}),
				...(crossModuleInline ? { crossModuleInline } : {}),
			...respelledCallbacks(inlined.renames, input.semanticGraph.sharedCallbackInvocations, semanticsReader),
			...(inlined.factoryLocals.length > 0 ? { inlinedFactoryLocals: inlined.factoryLocals } : {}),
				reads,
				writes: callbackWrites,
				...(callbackEntryMarks ? { entryMarks: callbackEntryMarks } : {}),
				elementHandleReads: handleReadsOf(reads),
				...(prop.catchResets?.length
					? {
							catchResets: prop.catchResets.map((reset) => ({
								name: reset.name,
								resets: boundaryResets(reset.boundaryId),
							})),
						}
					: {}),
				...(catchRunnerGraphNodeId ? { catchRunnerGraphNodeId } : {}),
				// The field a callback hears of is another file's, so what it shows is unknown.
				...(prop.fieldReads ? { seesFieldAtEvent: true as const, notesFieldWrites: true as const } : {}),
				...(prop.handsBack ? { handsBack: prop.handsBack } : {}),
			});
		}
	}

	// A consumer prop that lands on a child's spread host is this module's own
	// rewrite too: the cell it reads is this module's, and the view pass files the
	// record under the same `c<n>:` host its forwarded events use.
	const armTexts = input.semanticGraph.templateReads.filter((read) => read.asyncArmMark);
	for (const domUpdate of [
		...input.payloadArena.view.domUpdates,
		...forwardedSpreadAttributeUpdates(input),
	]) {
		const asyncArmMark = armTexts.find(
			({ hostNodeId, source, target }) =>
				hostNodeId === domUpdate.hostNodeId &&
				source === domUpdate.source &&
				target.kind === 'text' &&
				domUpdate.target?.kind === 'text' &&
				target.textNode === domUpdate.target.textNode &&
				target.prefix === domUpdate.target.prefix &&
				target.suffix === domUpdate.target.suffix,
		)?.asyncArmMark;
		symbols.push({
			id: `symbol:${nextSymbolId++}`,
			kind: 'dom-update',
			hostNodeId: domUpdate.hostNodeId,
			source: domUpdate.source,
			graphNodeId: domUpdate.graphNodeId,
			target: domUpdate.target,
			...(asyncArmMark ? { asyncArmMark } : {}),
			...(numberHosts.has(domUpdate.hostNodeId) && domUpdate.target?.kind === 'property' && domUpdate.target.name === 'value'
				? { numberField: true as const }
				: {}),
		});
	}

	// A text of mixed children is written in the element of the child that shows it, by the page that knows its comment.
	for (const edge of input.semanticGraph.componentEdges)
		for (const text of edge.children.markedTexts ?? [])
			symbols.push({
				id: `symbol:${nextSymbolId++}`,
				kind: 'dom-update',
				hostNodeId: edge.id,
				source: text.source,
				graphNodeId: text.graphNodeId,
				target: { kind: 'text', mark: text.mark },
				contentOfEdgeId: edge.id,
			});

	[
		...input.payloadArena.view.behaviors,
		...input.payloadArena.view.keyedRepeats.flatMap((repeat) => repeat.rowBehaviors ?? []),
	].forEach((behavior, order) => {
		const authored = input.semanticGraph.behaviors.find(
			(candidate) =>
				candidate.hostNodeId === behavior.hostNodeId &&
				candidate.source === behavior.source,
		);
		symbols.push({
			id: `symbol:${nextSymbolId++}`,
			kind: 'behavior',
			hostNodeId: behavior.hostNodeId,
			source: behavior.source,
			functionSource: behavior.functionSource,
			inputSources: behavior.inputSources,
			moduleImport: findModuleImport(
				input.semanticGraph.moduleImports,
				behavior.functionSource,
			),
			order,
			...(authored?.carriesBodyFunctions ? { carriesBodyFunctions: true as const } : {}),
			...(authored?.callsFactory ? { callsFactory: true as const } : {}),
			...(authored?.moduleScopeFactory ? { moduleScopeFactory: true as const } : {}),
			...behaviorGraphAccess(authored, input, semanticsReader, boundaryResets, handleReadsOf),
		});
	});

	for (const computed of input.payloadArena.state.computed) {
		const source = computed.functionSource ?? '';
		const moduleImports = referencedModuleImports(input.semanticGraph.moduleImports, source);
		const rosterPosition = computed.async
			? undefined
			: (input.semanticGraph.elementRosterPositions ?? []).find(
					(record) => record.computedGraphNodeId === computed.graphNodeId,
				);
		const rosterCount = computed.async
			? undefined
			: (input.semanticGraph.elementRosterCounts ?? []).find(
					(record) => record.computedGraphNodeId === computed.graphNodeId,
				);

		symbols.push({
			id: `symbol:${nextSymbolId++}`,
			kind: computed.async ? 'async-computed-runner' : 'sync-computed-derive',
			graphNodeId: computed.graphNodeId,
			name: computed.name,
			source,
			...(computed.dependencies && computed.dependencies.length > 0
				? { dependencies: computed.dependencies }
				: {}),
			...(rosterPosition ? { rosterPosition } : {}),
			...(rosterCount ? { rosterCount } : {}),
			...(moduleImports.length > 0 ? { moduleImports } : {}),
		});
	}

	for (const binding of input.semanticGraph.graphBindings) {
		const source = binding.drawnSource ?? (binding.initialValueKnown ? undefined : binding.initializerSource);
		if (binding.kind !== 'state' || !source) continue;
		// A shared state adopted from another file reads that file's imports, which symbol-modules carries.
		const definedIn = sharedDefinitionFilename(binding.id);
		const moduleImports =
			definedIn !== null && definedIn !== input.semanticGraph.moduleId
				? []
				: referencedModuleImports(
						input.semanticGraph.moduleImports,
						source,
					);
		symbols.push({
			id: `symbol:${nextSymbolId++}`,
			kind: 'state-initializer',
			graphNodeId: binding.id,
			name: binding.name,
			source,
			...(moduleImports.length > 0 ? { moduleImports } : {}),
		});
	}

	for (const write of input.semanticGraph.stateWrites) {
		const seed = componentSharedSeedWrite(write, input.semanticGraph);
		if (!seed) continue;
		const source = write.valueSource ?? '';
		const moduleImports = referencedModuleImports(input.semanticGraph.moduleImports, source);
		symbols.push({
			id: `symbol:${nextSymbolId++}`,
			kind: 'shared-seed',
			graphNodeId: seed.resolved.binding.id,
			path: seed.resolved.path,
			componentName: seed.componentName,
			name: write.target,
			source,
			...(moduleImports.length > 0 ? { moduleImports } : {}),
		});
	}

	// A widget root filling a callback slot seeds that slot's node with the id of
	// the symbol its own prop was compiled into, so a part invoking the slot
	// reaches the consumer's handler through the graph rather than through an
	// enclosure its own module cannot see.
	const seededSlots = new Set<string>();
	for (const binding of input.semanticGraph.sharedCallbackBindings ?? []) {
		const graphNodeId = sharedCallbackSlotGraphNodeId(binding.definitionId, binding.slotName);
		if (seededSlots.has(graphNodeId)) continue;
		seededSlots.add(graphNodeId);
		symbols.push({
			id: `symbol:${nextSymbolId++}`,
			kind: 'shared-seed',
			graphNodeId,
			path: [],
			componentName: binding.componentName,
			name: binding.slotName,
			source: binding.propName,
			callbackSlotPropName: binding.propName,
		});
	}

	// Boundary settle symbols (gate-blind; protocol-view wires only boundaries
	// with a plan arms entry).
	for (const boundary of input.payloadArena.view.asyncBoundaries) {
		const graphNodeId = boundaryRunners.get(boundary.id)?.runnerGraphNodeId;
		if (!graphNodeId) continue;
		symbols.push({
			id: `symbol:${nextSymbolId++}`,
			kind: 'async-boundary-update',
			boundaryId: boundary.id,
			graphNodeId,
		});
	}

	// Branch flip symbols (gate-blind like the arena; protocol-view wires only
	// gate-supported ones onto branch records).
	for (const site of input.semanticGraph.branchSites) {
		const resolved = branchSiteTestRead(site, input.semanticGraph);
		symbols.push({
			id: `symbol:${nextSymbolId++}`,
			kind: 'branch-update',
			branchSiteId: site.id,
			testSource: site.testSource,
			testReads: resolved ? [{ source: site.testSource, ...resolved }] : [],
		});
	}

	return {
		passId: 'symbol-resolver',
		dynamicImportOwner: 'generated-symbol-resolver',
		symbols: withReadsAfterWrite(symbols, input, semanticsReader),
		syncPolicies: input.semanticGraph.events
			.filter((event) => event.hasSyncPolicyCandidate)
			.map((event) => ({
				eventId: event.id,
				hostNodeId: event.hostNodeId,
				eventName: event.eventName,
				syncPolicy: event.syncPolicy,
			})),
		diagnostics: momentWrites.length ? [...input.payloadArena.diagnostics, ...momentWrites] : input.payloadArena.diagnostics,
	};
}

/** The graph value a branch's condition reads, or null when the render that made the branch settles it. */
export function branchSiteTestRead(
	site: SemanticGraphArtifact['branchSites'][number],
	semanticGraph: SemanticGraphArtifact,
): { readonly graphNodeId: string; readonly path: ReadonlyArray<string> } | null {
	// A recombined condition already has its node: the semantic graph minted one
	// computed over every read inside it. Prefer that over re-resolving the
	// authored text, which names no binding once it is more than a bare read.
	if (site.testComputedGraphNodeId) return { graphNodeId: site.testComputedGraphNodeId, path: [] };
	if (site.testReadsRowItem || site.armIndexSource !== undefined) return null;
	// Resolve equal local names within the component that owns the branch.
	const resolved = resolveBranchTestRead(
		site.testReadPath ?? site.testSource,
		semanticGraph,
		graphBindingMap(semanticGraph, undefined, site.componentName),
		semanticAliasMap(semanticGraph, undefined, site.componentName),
		site.componentName,
	);
	return resolved ? { graphNodeId: resolved.binding.id, path: resolved.path } : null;
}

/**
 * What a BARE branch condition tests. The instance resolver goes first because it
 * is the only reading that knows what a part local HOLDS: the binding map answers
 * `panel.open` only when the part's local happens to repeat the factory's own
 * state variable name, which is a spelling coincidence, not evidence. It answers
 * nothing when the root is not an instance local, so every other shape keeps the
 * resolution it had. Neither answering still mints nothing rather than a node no
 * one proved: a repeat local or a literal is settled by the render that made it.
 *
 * `componentName` is the body the condition was authored in. Without it the
 * instance resolver matched the local against every instance in the module and
 * the last declaration won, so one widget's arm flipped on another widget's cell.
 */
function resolveBranchTestRead(
	testSource: string,
	semanticGraph: SemanticGraphArtifact,
	bindings: ReadonlyMap<string, SemanticGraphBinding>,
	aliases: ReadonlyMap<string, SemanticGraphAlias>,
	componentName?: string,
): ResolvedGraphPath | null {
	return (
		resolveSharedInstanceGraphPath(testSource, semanticGraph, componentName) ??
		resolveGraphPath(testSource, bindings, aliases)
	);
}

/**
 * Whether every edge answers this slot with the SAME compile-time value. Such a
 * slot is emitted as that value, so it needs no bound row to read it from —
 * and one whose edges disagree does, or the instances would share one answer.
 * So does one of an exported component: the one symbol serves edges of modules this compile does not see.
 */
export function captureSlotFoldsToConstant(slot: {
	readonly exportedOwner?: true;
	readonly routes: ReadonlyArray<{ readonly kind: string; readonly value?: unknown }>;
}): boolean {
	if (slot.exportedOwner) return false;
	const constants = slot.routes.flatMap((route) =>
		route.kind === 'compiler-known-constant' ? [route.value] : [],
	);
	return (
		constants.length > 0 &&
		constants.length === slot.routes.length &&
		new Set(constants.map((value) => JSON.stringify(value) ?? 'undefined')).size === 1
	);
}

// Only a behavior that runs a callback on this path needs a row; its values are on its own instance.
function slotMayRunCallback(slot: CaptureSlot, componentEdgePath: ReadonlyArray<string>): boolean {
	return slot.routes.some(
		(route) =>
			(route.kind === 'callback-route' ||
				(route.kind === 'passthrough-route' && slot.mayCall === true)) &&
			route.componentEdgePath?.join('/') === componentEdgePath.join('/'),
	);
}

export function planBoundSymbolResolver(
	input: BoundSymbolResolverInput,
): BoundSymbolResolverArtifact {
	const pathsByTerminalEdge = new Map(
		input.semanticGraph.componentEdges.map(
			(edge) => [edge.id, componentEdgePathsEndingAt(edge, input.semanticGraph)] as const,
		),
	);
	const rows: BoundSymbolResolverRow[] = [];

	for (const symbol of input.captureAnalysis.extractedSymbols) {
		// A write to the page is handed its value by its record, so every instance runs the same code.
		if (symbol.kind === 'dom-update') continue;
		const edgeDependentSlots = symbol.captureSlots.filter((slot) =>
			slot.routes.some((route) => route.componentEdgeId !== undefined),
		);
		const terminalEdgeIds = new Set(
			edgeDependentSlots.flatMap((slot) =>
				slot.routes.flatMap((route) =>
					route.componentEdgeId ? [route.componentEdgeId] : [],
				),
			),
		);
		for (const terminalEdgeId of terminalEdgeIds) {
			for (const path of pathsByTerminalEdge.get(terminalEdgeId) ?? []) {
				const componentEdgePath = path.map((edge) => edge.id);
				// A composer nested in this module holds its nodes under its own place; a republished symbol's routes already say so.
				const ownerPath = (ownerEdgeCount: number | undefined) =>
					symbol.innerInstancePath === undefined
						? componentEdgeInstancePath(
								path.slice(0, ownerEdgeCount ?? -1),
								input.semanticGraph.componentEdges,
							)
						: '';
				const captureSlots = edgeDependentSlots.flatMap((slot) => {
					const route = slot.routes.find(
						(candidate) =>
							candidate.componentEdgeId === terminalEdgeId &&
							(!candidate.componentEdgePath ||
								(candidate.componentEdgePath.every(
									(edgeId, index) => componentEdgePath[index] === edgeId,
								) &&
									candidate.componentEdgePath.length ===
										componentEdgePath.length)),
					);
					return route && route.kind !== 'unsupported-opaque'
						? [
								{
									slotId: slot.id,
									path: slot.path,
									route: qualifiedRoute(route, ownerPath, componentEdgePath),
									// A forwarded prop no composer answers stays a read of the behavior's own instance.
									...(slot.propName &&
									!(symbol.kind === 'behavior' && route.kind === 'passthrough-route')
										? {
												legacyGraphRead: {
													graphNodeId: 'prop:props',
													path: [slot.propName, ...slot.path],
												},
											}
										: {}),
								},
							]
						: [];
				});
				if (symbol.kind === 'behavior') {
					// A prop nothing can change is read from the instance it was drawn with.
					if (
						!edgeDependentSlots.some((slot) => slotMayRunCallback(slot, componentEdgePath)) &&
						!captureSlots.some(({ route }) => route.kind === 'graph-reference')
					)
						continue;
				} else if (captureSlots.length !== edgeDependentSlots.length) continue;
				if (
					symbol.kind !== 'event-handler' &&
					symbol.kind !== 'callback-prop' &&
					captureSlots.every((slot) => slot.route.kind === 'compiler-known-constant') &&
					// A derive's or runner's constant slot is emitted as its value, so edges that disagree need a row each.
					((symbol.kind !== 'sync-computed-derive' &&
						symbol.kind !== 'async-computed-runner') ||
						edgeDependentSlots.every(captureSlotFoldsToConstant))
				)
					continue;
				const ancestry = path.map((edge) => ({
					componentEdgeId: edge.id,
					branchScopeIds: edge.branchScopeIds,
					keyedRepeatScopeIds: edge.keyedRepeatScopeIds,
				}));
				const instancePath =
					componentEdgeInstancePath(path, input.semanticGraph.componentEdges) +
					(symbol.innerInstancePath ?? '');
				const rowPieces = boundRowPieces(
					path,
					input.semanticGraph.componentEdges,
					symbol.innerRowPieces,
				);
				const hostPath =
					instancePath && !rowPieces
						? handleOwnerHostPath(path, input.semanticGraph, symbol)
						: undefined;
				rows.push({
					id: boundSymbolId(symbol.symbolId, ancestry),
					// Imported symbols keep the child-local ID in the bound record ID,
					// but the parent resolver owns a module-scoped loader ID. Using that
					// loader ID as the row key prevents a child `symbol:0` from claiming
					// an unrelated parent-owned `symbol:0` record.
					baseSymbolId: symbol.loaderSymbolId ?? symbol.symbolId,
					...(symbol.loaderSymbolId ? { loaderSymbolId: symbol.loaderSymbolId } : {}),
					...(instancePath ? { instancePath } : {}),
					...(rowPieces ? { rowPieces } : {}),
					...(hostPath ? { hostPath } : {}),
					...(symbol.touchesPageSpaceGraph
						? { touchesPageSpaceGraph: true as const }
						: {}),
					...(symbol.readsElementHandle ? { readsElementHandle: symbol.readsElementHandle } : {}),
					...(symbol.kind === 'behavior' ? { behavior: true as const } : {}),
					componentEdgePath,
					ancestry,
					captureSlots,
				});
			}
		}
	}

	const edges = input.semanticGraph.componentEdges;
	const componentEdgeInstancePaths = edges.flatMap((edge) => {
		const instancePath = componentEdgeInstanceSegment(edge, edges);
		return instancePath ? [{ componentEdgeId: edge.id, instancePath }] : [];
	});
	return {
		passId: 'bound-symbol-resolver',
		rows: withCallbackRowsNamed(rows),
		componentEdgeInstancePaths,
	};
}

// The route table resolves an instance path one edge at a time and keeps one row per inner edge, so a callback whose captures differ per instance is named by its own row.
function withCallbackRowsNamed(rows: BoundSymbolResolverRow[]): BoundSymbolResolverRow[] {
	const callbackRows = new Map<string, BoundSymbolResolverRow>();
	for (const row of rows)
		if (!row.loaderSymbolId && row.instancePath)
			callbackRows.set(`${row.instancePath}${row.baseSymbolId}`, row);
	return rows.map((row) => ({
		...row,
		captureSlots: row.captureSlots.map((slot) => {
			const route = slot.route;
			if (route.kind !== 'callback-route' || !route.composerPath) return slot;
			const callbackRow = callbackRows.get(route.composerPath + route.callbackSymbolId);
			// A keyed callback row is placed by the dispatching row's pieces, which only a keyed handler row carries.
			if (!callbackRow || (callbackRow.rowPieces && !row.rowPieces)) return slot;
			const { composerPath: _composerPath, ...named } = route;
			return {
				...slot,
				route: {
					...named,
					callbackSymbolId: callbackRow.id,
					...(callbackRow.rowPieces ? { callbackRowPieces: callbackRow.rowPieces.length } : {}),
				},
			};
		}),
	}));
}

function qualifiedRoute(
	route: BoundSymbolCaptureRoute,
	ownerPath: (ownerEdgeCount: number | undefined) => string,
	componentEdgePath: ReadonlyArray<string>,
): BoundSymbolCaptureRoute {
	if ((route.kind === 'row-local' || route.kind === 'callback-route') && route.rowEdgeId) {
		const rowPiece = componentEdgePath.indexOf(route.rowEdgeId);
		const owner = ownerPath(rowPiece);
		const placed = (rows: ReadonlyArray<RowLocalStep>) =>
			rows.map((step) =>
				step.graphNodeId && owner && protocolInstanceQualifies(step.graphNodeId) === true
					? { ...step, graphNodeId: owner + step.graphNodeId }
					: step,
			);
		const { rowEdgeId: _rowEdgeId, ...rest } = route;
		return rest.kind === 'row-local'
			? { ...rest, rowPiece, rows: placed(rest.rows ?? []) }
			: { ...rest, rowPiece, rowItems: rest.rowItems?.map((item) => ({ ...item, rows: placed(item.rows) })) };
	}
	if (route.kind !== 'graph-reference') return route;
	const { ownerEdgeCount, asyncValue, ...own } = route;
	const rest = asyncValue ? { ...own, path: asyncComputedReadPath(own.path) } : own;
	const composerPath = ownerPath(ownerEdgeCount);
	return composerPath && protocolInstanceQualifies(rest.graphNodeId) === true
		? { ...rest, graphNodeId: composerPath + rest.graphNodeId }
		: rest;
}


// Only a component that binds an element() handle has handles a reader must find by host id.
function handleOwnerHostPath(
	path: ReadonlyArray<SymbolResolverInput['semanticGraph']['componentEdges'][number]>,
	semanticGraph: SymbolResolverInput['semanticGraph'],
	symbol: ExtractedCaptureSymbol,
): string | undefined {
	const owner = path.at(-1)?.childComponentName;
	// An imported component's bindings are in its own module; its symbol says that it reads one.
	const readsOwn = symbol.readsElementHandle
		? symbol.readsElementHandle === 'own'
		: symbol.innerInstancePath === undefined &&
			semanticGraph.elementHandleBindings.some((binding) => binding.componentName === owner);
	if (!readsOwn) return undefined;
	return [
		...path.map((edge) => componentEdgeHostSegment(edge, semanticGraph.componentEdges)),
		...(symbol.innerRowPieces ?? []).map(([hostSegment]) => hostSegment),
	].join('');
}

// A row inside a keyed repeat is one instance per rendered row, and only the dispatching record's host id names the row.
function boundRowPieces(
	path: ReadonlyArray<SymbolResolverInput['semanticGraph']['componentEdges'][number]>,
	edges: SymbolResolverInput['semanticGraph']['componentEdges'],
	inner: BoundSymbolResolverRow['rowPieces'] = [],
): BoundSymbolResolverRow['rowPieces'] {
	if (
		!path.some((edge) => edge.keyedRepeatScopeIds.length > 0) &&
		!inner.some(([, , rows]) => rows > 0)
	)
		return undefined;
	return [
		...path.map(
			(edge) =>
				[
					componentEdgeHostSegment(edge, edges),
					componentEdgeInstanceSegment(edge, edges),
					edge.keyedRepeatScopeIds.length,
				] as const,
		),
		...inner,
	];
}

export function boundSymbolIdPrefix(baseSymbolId: string): string {
	return protocolBoundSymbolPrefix(baseSymbolId);
}

function boundSymbolId(baseSymbolId: string, ancestry: BoundSymbolResolverRow['ancestry']): string {
	const segment = (values: ReadonlyArray<string>) =>
		values.map(protocolBoundSymbolSegment).join(',');
	return `${boundSymbolIdPrefix(baseSymbolId)}:${ancestry
		.map((entry) => {
			const scopes =
				entry.branchScopeIds.length === 0 && entry.keyedRepeatScopeIds.length === 0
					? ''
					: `b=${segment(entry.branchScopeIds)};k=${segment(entry.keyedRepeatScopeIds)}`;
			// Every edge id carries the same prefix, so the id spells only what follows it.
			const edgeId = protocolBoundSymbolSegment(
				entry.componentEdgeId.startsWith(COMPONENT_EDGE_ID_PREFIX)
					? entry.componentEdgeId.slice(COMPONENT_EDGE_ID_PREFIX.length)
					: entry.componentEdgeId,
			);
			return scopes ? `${edgeId}[${scopes}]` : edgeId;
		})
		.join('/')}`;
}

function instancesUsedIn(
	instances: ReadonlyArray<SemanticSharedInstance>,
	spans: ReadonlyArray<SourceSpan | undefined>,
	componentName: string | undefined,
): ReadonlyArray<SemanticSharedInstance> {
	const usedHere = ({ uses }: SemanticSharedInstance) =>
		uses?.some((use) => spans.some((span) => span && use >= span.start && use < span.end)) ?? false;
	const named = new Set(instances.filter(usedHere).map(({ localName }) => localName));
	return instances.filter(
		(instance) =>
			!instance.uses ||
			(named.has(instance.localName) ? usedHere(instance) : sharedInstanceVisibleFrom(instance, componentName)),
	);
}

// A shared() definition returns methods that close over its factory graph. A
// handler that calls one carries no runtime instance, so the call is replaced
// by the method's own body; the method's declaration span travels with it so
// the writes inside it are attributed to this handler.
function inlineSharedMethodCalls(
	source: string,
	semanticGraph: SymbolResolverInput['semanticGraph'],
	semanticsReader: SymbolSourceSemanticsReader,
	sharedInstances: ReadonlyArray<SemanticSharedInstance>,
): {
	readonly source: string;
	readonly spans: ReadonlyArray<SourceSpan>;
	readonly foreignBodies: ReadonlyArray<ForeignInlinedBody>;
	readonly renames: ReadonlyArray<InlinedNames>;
	readonly factoryLocals: ReadonlyArray<string>;
} {
	if (!source || sharedInstances.length === 0)
		return { source, spans: [], foreignBodies: [], renames: [], factoryLocals: [] };

	const spans: SourceSpan[] = [];
	const foreignBodies: ForeignInlinedBody[] = [];
	const renames: InlinedNames[] = [];
	const factoryLocals = new Set<string>();
	const instances = new Map(sharedInstances.map(({ localName, definitionId }) => [localName, definitionId]));
	const owners = new Map(
		[...semanticsReader.read(withoutMethodCalls(source, sharedInstances, semanticGraph, semanticsReader)).freeNames].map((name) => [
			name,
			instances.get(name) ?? '',
		]),
	);
	const emitted = inlineInstanceMethodCalls(
		source,
		sharedInstances,
		{ semanticGraph, semanticsReader, spans, foreignBodies, renames, owners, factoryLocals },
		[],
	);
	return { source: emitted.source, spans, foreignBodies, renames, factoryLocals: [...factoryLocals] };
}

// A local that only calls the store's methods is gone once they are inlined, so its name is free for a store's state.
function withoutMethodCalls(
	source: string,
	sharedInstances: ReadonlyArray<SemanticSharedInstance>,
	{ sharedDefinitions }: SymbolResolverInput['semanticGraph'],
	semanticsReader: SymbolSourceSemanticsReader,
): string {
	let rest = source;
	for (const { localName, definitionId } of sharedInstances)
		for (const property of sharedDefinitions.find(({ id }) => id === definitionId)?.returnProperties ?? []) {
			const callee = `${localName}.${property.name}`;
			if (property.kind === 'method' && property.source && invokesMethod(rest, callee, semanticsReader))
				rest = replaceMethodCalls(rest, callee, (args) => `[${args}]`);
		}
	return rest;
}

/** The names one inlined body's own state took, because the source it was put into already used them. */
type InlinedNames = {
	readonly span: SourceSpan;
	readonly names: ReadonlyMap<string, string>;
	readonly definitionId: string;
};

function respelledCallbacks(
	renames: ReadonlyArray<InlinedNames>,
	invocations: SymbolResolverInput['semanticGraph']['sharedCallbackInvocations'],
	semanticsReader: SymbolSourceSemanticsReader,
): { readonly respelledCallbacks?: ReadonlyArray<RespelledCallback> } {
	const respelled = new Map<string, RespelledCallback>();
	for (const { names, definitionId } of renames)
		for (const { definitionId: owner, calleeSource } of invocations) {
			const spelled = owner === definitionId ? semanticsReader.read(calleeSource).renamed(names) : undefined;
			if (spelled && spelled !== calleeSource)
				respelled.set(`${definitionId} ${calleeSource}`, { definitionId, calleeSource, spelled });
		}
	return respelled.size > 0 ? { respelledCallbacks: [...respelled.values()] } : {};
}

// A handler and every body inlined into it share one scope, so a name two of them use for different state is respelled in the later one.
function ownNamesTaken(
	definitionId: string,
	freeNames: ReadonlySet<string>,
	{ semanticGraph, owners }: MethodInlineContext,
): ReadonlyMap<string, string> {
	const names = new Map<string, string>();
	for (const { name, kind, sharedDefinitionId } of semanticGraph.graphBindings) {
		if (sharedDefinitionId !== definitionId || !freeNames.has(name)) continue;
		if (kind === 'prop') continue;
		const owner = owners.get(name);
		if (owner === undefined) owners.set(name, definitionId);
		else if (owner !== definitionId)
			names.set(name, `${name}$${semanticGraph.sharedDefinitions.findIndex(({ id }) => id === definitionId)}`);
	}
	return names;
}

type Renames = Pick<InlinedNames, 'span' | 'names'> & {
	/** What a variable of the handler that holds state is called; its writes are found by that name. */
	readonly ownNames?: ReadonlyMap<string, string>;
	readonly spellings?: ReadonlyArray<HandlerSpelling>;
};

function handlerRenames(
	spellings: ReadonlyArray<HandlerSpelling> | undefined,
	spans: ReadonlyArray<SourceSpan | undefined>,
): ReadonlyArray<Renames> {
	if (!spellings) return [];
	return spans.flatMap((span) => {
		if (!span) return [];
		const here = spellings.filter(({ at }) => at.some((start) => start >= span.start && start < span.end));
		const spelled = (of: HandlerSpelling['of']) =>
			new Map(here.filter((item) => item.of === of).map(({ name, spelling }) => [name, spelling]));
		return [{ span, names: spelled('state'), ownNames: spelled('handler'), spellings: here }];
	});
}

function withLocalNames(through: LoweredWriteThrough, names: ReadonlyMap<string, string>): LoweredWriteThrough {
	const named = <Holder extends { readonly local: string }>(holder: Holder): Holder => ({
		...holder,
		local: names.get(holder.local) ?? holder.local,
	});
	return { ...named(through), ...(through.enclosing && { enclosing: through.enclosing.map(named) }) };
}

function respelledAt(text: string, start: number, spellings: ReadonlyArray<HandlerSpelling>): string {
	return spellings
		.flatMap(({ name, spelling, at }) => at.map((place) => ({ from: place - start, length: name.length, spelling })))
		.filter(({ from }) => from >= 0 && from < text.length)
		.sort((left, right) => right.from - left.from)
		.reduce((given, { from, length, spelling }) => given.slice(0, from) + spelling + given.slice(from + length), text);
}

function withInlinedNames<T extends { readonly source: string; readonly sourceSpan?: SourceSpan }>(
	records: ReadonlyArray<T> | undefined,
	renames: ReadonlyArray<Renames>,
	semanticsReader: SymbolSourceSemanticsReader,
): ReadonlyArray<T> | undefined {
	if (renames.length === 0) return records;
	return records?.map((record) => {
		const at = record.sourceSpan;
		const rename = at && renames.find(({ span }) => spanContains(span, at));
		if (!rename) return record;
		const write = record as T &
			Pick<LoweredStateWrite, 'valueSource' | 'argumentSources' | 'through' | 'passedTo' | 'passedAt'>;
		const { passedTo, passedAt } = write;
		if (passedTo && passedAt && rename.spellings) {
			const argument = respelledAt(passedTo.argument, passedAt.argument, rename.spellings);
			const callee = respelledAt(passedTo.callee, passedAt.callee, rename.spellings);
			return { ...record, source: argument, passedTo: { ...passedTo, argument, callee } };
		}
		if (write.through && rename.ownNames)
			return {
				...record,
				source: semanticsReader.read(record.source).renamed(rename.ownNames) ?? record.source,
				through: withLocalNames(write.through, rename.ownNames),
			};
		const { names } = rename;
		const respelled = (source: string) => semanticsReader.read(source).renamed(names) ?? source;
		const inlinedName = names.get(rootIdentifierName(record.source));
		return {
			...record,
			...(inlinedName && { inlinedName }),
			source: respelled(record.source),
			...(write.valueSource !== undefined && { valueSource: respelled(write.valueSource) }),
			...(write.argumentSources && { argumentSources: write.argumentSources.map(respelled) }),
		};
	});
}

type MethodInlineContext = {
	readonly semanticGraph: SymbolResolverInput['semanticGraph'];
	readonly semanticsReader: SymbolSourceSemanticsReader;
	readonly spans: SourceSpan[];
	readonly foreignBodies: ForeignInlinedBody[];
	readonly renames: InlinedNames[];
	/** The definition whose state each free name of the emitted source means; '' for the handler's own. */
	readonly owners: Map<string, string>;
	readonly factoryLocals: Set<string>;
};

function inlineInstanceMethodCalls(
	source: string,
	instances: ReadonlyArray<SemanticSharedInstance>,
	context: MethodInlineContext,
	composing: ReadonlyArray<string>,
): { readonly source: string; readonly awaits: boolean } {
	const { semanticGraph, semanticsReader, spans, foreignBodies, factoryLocals } = context;
	let emitted = source;
	let awaits = false;
	for (const instance of instances) {
		const definition = semanticGraph.sharedDefinitions.find(
			(item) => item.id === instance.definitionId,
		);
		if (!definition || composing.includes(definition.id)) continue;
		for (const property of definition.returnProperties ?? []) {
			if (property.kind !== 'method' || !property.source) continue;
			const callee = `${instance.localName}.${property.name}`;
			if (!invokesMethod(emitted, callee, semanticsReader)) continue;
			const method = sharedMethodSource(property.source);
			if (method === null) continue;
			// A method that dispatches to a consumer callback awaits that dispatch,
			// so the inlined body has to be an async context.
			const ownDispatch = semanticGraph.sharedCallbackInvocations.some(
				(invocation) =>
					invocation.definitionId === definition.id &&
					method.body.includes(invocation.calleeSource),
			);
			// A call on an instance this definition's factory composes is inlined inside the copy, from that instance,
			// unless the copy binds that name itself (a parameter or local shadows it).
			const body = `(${method.parameters}) => {${method.body}}`;
			// An `await` only parses inside an async function, so an async body is read as one.
			const readableBody = property.async ? `async ${body}` : body;
			const copied = semanticsReader.read(readableBody);
			const names = ownNamesTaken(definition.id, copied.freeNames, context);
			const renamed = names.size > 0 ? copied.renamed(names) : undefined;
			const respelled = renamed?.slice(readableBody.length - body.length) ?? body;
			const inner = inlineInstanceMethodCalls(
				`(${respelled})`,
				(semanticGraph.composedSharedInstances ?? []).filter(
					(composed) =>
						composed.composedBy === definition.id &&
						!copied.analysisFailed &&
						copied.freeNames.has(composed.localName),
				),
				context,
				[...composing, definition.id],
			);
			// A composed method that awaits a dispatch already made this copy async; it waits for it too.
			const dispatches = ownDispatch || inner.awaits;
			// An async method is an async copy, awaited only when it dispatches.
			const arrow =
				(ownDispatch || property.async) && !inner.awaits ? `(async ${inner.source.slice(1)}` : inner.source;
			// The dispatching body is awaited where the authored call stood, so the
			// statements the author wrote after it still run after it. Left
			// unawaited, the call is fire-and-forget: the rest of the handler races
			// the dispatch, and the end-of-dispatch flush closes over only the
			// awaited leg, so whatever the dispatch writes late is dropped. The
			// parentheses keep the await a valid operand wherever the call stood.
			// `awaited` is false only where `replaceMethodCalls` has established
			// there is nothing after the call to order against.
			const replaced = replaceMethodCalls(
				emitted,
				callee,
				(args, awaited) =>
					dispatches && awaited ? `(await ${arrow}(${args}))` : `${arrow}(${args})`,
				dispatches,
			);
			// Unchanged is the refusal: no call site could be inlined, so the
			// authored calls stand and fail the compile as unresolved references.
			if (replaced === emitted) continue;
			emitted = replaced;
			if (dispatches) awaits = true;
			const bodySpans = [...(property.sourceSpan ? [property.sourceSpan] : []), ...(property.usedSpans ?? [])];
			spans.push(...bodySpans);
			if (names.size > 0)
				for (const span of bodySpans) context.renames.push({ span, names, definitionId: definition.id });
			// The definition file the body was adopted from. A body from THIS file
			// is the supported same-module inline; a body from another file arrived
			// with its own module scope, which this module does not have.
			const definitionFilename =
				property.sourceSpan?.filename ?? definition.sourceSpan?.filename;
			if (definitionFilename !== undefined && definitionFilename !== semanticGraph.filename) {
				foreignBodies.push({
					filename: definitionFilename,
					definitionId: definition.id,
					...(copied.analysisFailed ? {} : { freeNames: copied.freeNames }),
					globalNames: property.globalNames ?? [],
					method: `${instance.localName}.${property.name}`,
					body: method.body,
				});
			} else for (const name of property.factoryLocals ?? []) factoryLocals.add(name);
		}
	}
	return { source: emitted, awaits };
}

/** One shared() method body spliced in from a file other than the compiled one. */
type ForeignInlinedBody = {
	readonly filename: string;
	readonly definitionId: string;
	readonly freeNames?: ReadonlySet<string>;
	readonly globalNames: ReadonlyArray<string>;
	readonly method: string;
	readonly body: string;
};

/**
 * The cross-module inline mark, or undefined when every inlined body was this
 * module's own.
 *
 * `capturedImportNames` is the collision half: a consumer import whose local
 * name the foreign body also uses as a value is carried into the emitted module
 * and silently binds that name to the CONSUMER's value. A name used only as a
 * type is gone before the module runs, so it is no collision.
 */
function crossModuleInlineMark(
	foreignBodies: ReadonlyArray<ForeignInlinedBody>,
	moduleImports: ReadonlyArray<SemanticModuleImport>,
): PlannedSymbolCrossModuleInline | undefined {
	if (foreignBodies.length === 0) return undefined;

	// A body names a type too, and one its parse could not answer for falls back to its text.
	const captured = foreignBodies.flatMap(({ freeNames, body }) =>
		freeNames ? moduleImports.filter((item) => freeNames.has(item.localName)) : referencedModuleImports(moduleImports, body),
	);
	const sortedUnique = (values: ReadonlyArray<string>) => [...new Set(values)].sort();
	return {
		definitionFilenames: sortedUnique(foreignBodies.map((item) => item.filename)),
		adopted: sortedUnique(foreignBodies.map((item) => item.definitionId)).map((definitionId) => {
			const bodies = foreignBodies.filter((item) => item.definitionId === definitionId);
			const globalNames = sortedUnique(bodies.flatMap((item) => item.globalNames));
			return {
				definitionId,
				...(bodies.every((item) => item.freeNames)
					? { freeNames: sortedUnique(bodies.flatMap((item) => [...item.freeNames!])) }
					: {}),
				...(globalNames.length > 0 ? { globalNames } : {}),
			};
		}),
		methods: sortedUnique(foreignBodies.map((item) => item.method)),
		capturedImportNames: sortedUnique(captured.filter((item) => !item.typeOnly).map((item) => item.localName)),
	};
}

/**
 * Whether the handler really calls the shared method, asked of the analyzer's
 * callee table rather than of the source text - the same name inside a string
 * literal or a comment is not a call.
 *
 * A source the analyzer could not read falls back to the text test, which is
 * what an unparsable handler already got before this pass had a semantic
 * substrate.
 */
function invokesMethod(
	source: string,
	callee: string,
	semanticsReader: SymbolSourceSemanticsReader,
): boolean {
	const semantics = semanticsReader.read(source);
	return semantics.analysisFailed ? source.includes(`${callee}()`) : semantics.invokes(callee);
}

// The statements between the method's own braces, from the authored property
// text (`login() { ... }`, `setAll(on: boolean) { ... }`). The parameter list
// travels with the body: the inlined arrow binds it to the call's own arguments,
// which is the same scoping the call had.
function sharedMethodSource(
	propertySource: string,
): { readonly parameters: string; readonly body: string } | null {
	const open = propertySource.indexOf('(');
	if (open === -1) return null;
	const close = sharedMethodParameterEnd(propertySource, open);
	if (close === -1) return null;

	const bodyStart = propertySource.indexOf('{', close);
	const bodyEnd = propertySource.lastIndexOf('}');
	if (bodyStart === -1 || bodyEnd <= bodyStart) return null;

	return {
		parameters: propertySource.slice(open + 1, close),
		body: propertySource.slice(bodyStart + 1, bodyEnd),
	};
}

/**
 * Where the parameter list's own closing parenthesis stands.
 *
 * A first-`)` scan cuts a parameter whose type or default carries parentheses
 * of its own - `done: () => void`, `now = Date.now()` - in half. The arrow
 * spliced in from that half does not parse, so every later pass reads the
 * handler as unreadable and the emitter prints an empty symbol: the whole
 * handler body disappears at dispatch with no diagnostic anywhere. The parser
 * answers the question exactly, and a source it cannot read falls back to a
 * delimiter scan, which is still right wherever the old first-`)` scan was.
 */
const sharedMethodParameterEndMemo = createSourceMemo<number>(2048);

function sharedMethodParameterEnd(propertySource: string, open: number): number {
	return sharedMethodParameterEndMemo(String(open), propertySource, () =>
		scanSharedMethodParameterEnd(propertySource, open),
	);
}

function scanSharedMethodParameterEnd(propertySource: string, open: number): number {
	const moduleSource = `const __marklessSharedMethod = { ${propertySource} };`;
	const offset = moduleSource.indexOf(propertySource);
	try {
		// Authored method text keeps its TypeScript annotations.
		const ast = parseJavaScriptModule(moduleSource, 'generated.ts');
		let bodyStart = -1;
		walkNode(ast, (node) => {
			if (bodyStart === -1 && isFunctionExpressionNode(node) && node.body)
				bodyStart = node.body.start - offset;
		});
		if (bodyStart > open) {
			const close = propertySource.lastIndexOf(')', bodyStart);
			if (close > open) return close;
		}
	} catch {
		// An unparsable method falls through to the scan below.
	}

	let depth = 0;
	for (let index = open; index < propertySource.length; index += 1) {
		const character = propertySource[index];
		if (character === '(') depth += 1;
		else if (character === ')') {
			depth -= 1;
			if (depth === 0) return index;
		}
	}
	return -1;
}

/**
 * Every call of `callee` in this source, replaced by what `build` makes of its
 * own argument text. The calls are found in the parsed expression rather than in
 * the text, so the same spelling inside a string or a comment is left alone, and
 * an argument list containing parentheses or commas keeps its own boundaries. A
 * source the parser cannot read is returned unchanged: it inlines nothing rather
 * than splicing text it did not understand.
 *
 * `awaitsCall` says the replacement text contains `await`, which is legal only
 * inside an async function. The handler the author wrote is usually synchronous,
 * so the function that encloses the call is marked async here as well - both to
 * keep this source parsable by every later pass and because the emitter reads
 * that same leading `async` when it decides whether the symbol module it prints
 * is async.
 *
 * A call inside a NESTED synchronous function cannot be fixed that way: marking
 * that function async changes what its own caller receives, and the author wrote
 * a callback, not a promise. Two cases are separated there:
 *
 * - the call stands alone as the last statement of that function, which is the
 *   shape a callback passed to a runtime option has - `onDismiss: () => {
 *   modal.setOpen(false); }`. Nothing follows it, so there is no ordering for
 *   `await` to protect and none is emitted: the body is inlined as it stands and
 *   the function keeps returning what it returned.
 * - anywhere else, the site is left alone. The authored call survives into the
 *   emitted module, where the unresolved-reference check names it and fails the
 *   compile - loudly, rather than by quietly dropping the statement.
 *
 * Either way it is decided PER CALL SITE. A single unsupported site used to
 * abandon the whole replacement, which left every other call of the same method
 * in the same handler unlowered as well.
 */
function replaceMethodCalls(
	source: string,
	callee: string,
	build: (argumentSource: string, awaited: boolean) => string,
	awaitsCall = false,
): string {
	const moduleSource = `const __marklessInlineSource = ${source};`;
	let ast: Program;
	try {
		// Authored handler sources keep their TypeScript annotations, so the parse
		// has to be told it is reading TypeScript.
		ast = parseJavaScriptModule(moduleSource, 'generated.ts');
	} catch {
		return source;
	}
	const offset = moduleSource.indexOf(source);
	const edits: Array<{ start: number; end: number; text: string; unawaited: string }> = [];
	// Every function in this source, so a replacement carrying `await` can ask
	// which one encloses the call it stands in, and whether the call is the last
	// thing that function does.
	const functions: Array<{
		start: number;
		end: number;
		isAsync: boolean;
		tail: { start: number; end: number } | null;
	}> = [];
	walkNode(ast, (node) => {
		if (isFunctionNode(node))
			functions.push({
				start: node.start,
				end: node.end,
				isAsync: node.async,
				tail: tailStatementExpression(node),
			});
		if (
			node.type !== 'CallExpression' ||
			moduleSource.slice(node.callee.start, node.callee.end) !== callee
		)
			return;
		const argumentSource = node.arguments
			.map(({ start, end }) => moduleSource.slice(start, end))
			.join(', ');
		edits.push({
			start: node.start,
			end: node.end,
			text: build(argumentSource, true),
			unawaited: build(argumentSource, false),
		});
	});
	if (edits.length === 0) return source;

	// Outermost first, then apply from the end so earlier offsets stay valid; a
	// call nested inside one already replaced travelled with that replacement.
	const ordered = [...edits].sort((left, right) => left.start - right.start);
	const applied: typeof ordered = [];
	for (const edit of ordered)
		if (!applied.some((held) => held.end >= edit.end)) applied.push(edit);
	let mutations: Array<{ start: number; end: number; text: string }> = [...applied];
	if (awaitsCall) {
		const asyncified = new Set<number>();
		mutations = [];
		for (const edit of applied) {
			const enclosing = [...functions]
				.filter((fn) => fn.start <= edit.start && fn.end >= edit.end)
				.sort((left, right) => left.end - left.start - (right.end - right.start));
			const innermost = enclosing[0];
			// No enclosing function at all: `await` cannot stand here and there is
			// nothing to mark async, so the site is skipped and its authored call
			// survives for the unresolved-reference check to refuse.
			if (!innermost) continue;
			if (innermost.isAsync) {
				mutations.push(edit);
				continue;
			}
			if (enclosing.length > 1) {
				// A nested synchronous function. Marking it async would change what
				// its caller receives, so only a call standing alone as its last
				// statement is inlined, unawaited: nothing follows it there, so the
				// order the author wrote is kept exactly.
				if (
					innermost.tail &&
					innermost.tail.start === edit.start &&
					innermost.tail.end === edit.end
				) {
					mutations.push({ start: edit.start, end: edit.end, text: edit.unawaited });
				}
				continue;
			}
			mutations.push(edit);
			asyncified.add(innermost.start);
		}
		if (mutations.length === 0) return source;
		for (const start of asyncified) mutations.push({ start, end: start, text: 'async ' });
	}

	let emitted = moduleSource;
	// Highest offset first, so every earlier offset is still valid when applied.
	for (const mutation of [...mutations].sort((left, right) => right.start - left.start))
		emitted = emitted.slice(0, mutation.start) + mutation.text + emitted.slice(mutation.end);
	return emitted.slice(offset, emitted.length - 1);
}

/**
 * The expression a function's LAST statement evaluates, when its
 * body is a block ending in a bare expression statement.
 *
 * "Last statement" is read off the function's own statement list, so a call
 * buried in a branch does not qualify: something after that branch could still
 * run. The expression's own span is returned rather than the statement's,
 * because the call has to BE the statement — `foo(instance.close())` ends the
 * body too, and there the call's value is consumed by `foo`.
 */
function tailStatementExpression({ body }: FunctionNode): Expression | null {
	const last = body?.type === 'BlockStatement' ? body.body.at(-1) : undefined;
	return last?.type === 'ExpressionStatement' ? last.expression : null;
}

function behaviorGraphAccess(
	authored: SymbolResolverInput['semanticGraph']['behaviors'][number] | undefined,
	input: SymbolResolverInput,
	semanticsReader: SymbolSourceSemanticsReader,
	boundaryResets: (boundaryId: string) => ReadonlyArray<ReadonlyArray<string>>,
	handleReadsOf: (reads: ReadonlyArray<LoweredStateRead>) => ReadonlyArray<LoweredElementHandleRead>,
): Pick<Extract<PlannedSymbol, { readonly kind: 'behavior' }>, 'graphAccess'> {
	const sourceSpan = authored?.functionSpan;
	if (!authored || !sourceSpan) return {};
	// An inline attach function carries no runtime shared instance either, so a method it calls is inlined as a handler's is.
	const ownSpans = [sourceSpan, ...(authored.functionDefinitionSpans ?? [])];
	const inlined = inlineSharedMethodCalls(
		authored.functionSource,
		input.semanticGraph,
		semanticsReader,
		instancesUsedIn(input.semanticGraph.sharedInstances, ownSpans, authored.componentName),
	);
	const source = inlined.source;
	const spans = [...ownSpans, ...inlined.spans];
	const renames = [...inlined.renames, ...handlerRenames(authored.functionSpellings, ownSpans)];
	const named = <T extends LoweredStateRead | LoweredStateWrite>(records: ReadonlyArray<T> | undefined) =>
		withInlinedNames(records, renames, semanticsReader);
	const reads = eventReads(named(input.stateLowering?.reads), spans, source, semanticsReader);
	const writes = eventWrites(source, named(input.stateLowering?.writes), spans);
	const catchResets = (authored.catchResets ?? []).map((reset) => ({
		name: reset.name,
		resets: boundaryResets(reset.boundaryId),
	}));
	const changed = source !== authored.functionSource;
	// An inline attach in a @for row may read the row's names, which only this emission lowers to the runtime's locals.
	const inRow = (authored.keyedRepeatScopeIds?.length ?? 0) > 0;
	if (!changed && !inRow && reads.length === 0 && writes.length === 0 && catchResets.length === 0) return {};
	const fileNames = fileNamesOf(authored.functionSpellings);
	const moduleImports = referencedModuleImports(input.semanticGraph.moduleImports, source, fileNames);
	const crossModuleInline = crossModuleInlineMark(inlined.foreignBodies, input.semanticGraph.moduleImports);
	const elementHandleReads = handleReadsOf(reads);
	return {
		graphAccess: {
			sourceSpan,
			parameters: authored.functionParameters ?? [],
			...(changed ? { source } : {}),
			...(fileNames ? { fileNames } : {}),
			...(moduleImports.length > 0 ? { moduleImports } : {}),
			...(crossModuleInline ? { crossModuleInline } : {}),
			...respelledCallbacks(inlined.renames, input.semanticGraph.sharedCallbackInvocations, semanticsReader),
			...(inlined.factoryLocals.length > 0 ? { inlinedFactoryLocals: inlined.factoryLocals } : {}),
			reads,
			writes,
			...(elementHandleReads.length > 0 ? { elementHandleReads } : {}),
			...(catchResets.length > 0 ? { catchResets } : {}),
		},
	};
}

// The async values a reset may re-run, each followed by the async values it reads, so a rejected input re-runs in their place.
function resetOrder(
	reads: ReadonlyArray<string>,
	bindings: SymbolResolverInput['semanticGraph']['graphBindings'],
): ReadonlyArray<ReadonlyArray<string>> {
	const { isAsync, asyncInputs } = asyncReach(new Map(bindings.map((binding) => [binding.id, binding])));
	const order: string[][] = [];
	const placed = new Set<string>();
	const place = (graphNodeId: string): void => {
		if (placed.has(graphNodeId)) return;
		placed.add(graphNodeId);
		const inputs = asyncInputs(graphNodeId);
		for (const input of inputs) place(input);
		order.push([graphNodeId, ...inputs]);
	};
	for (const read of reads) for (const value of isAsync(read) ? [read] : asyncInputs(read)) place(value);
	return order;
}

// Async values whose key reads, directly or through sync computeds, a symbol the handler writes.
function entryMarksResolver(
	semanticGraph: Pick<SymbolResolverInput['semanticGraph'], 'graphBindings' | 'asyncBoundaries'>,
): (writes: ReadonlyArray<LoweredStateWrite>) => ReadonlyArray<string> | undefined {
	const bindings = semanticGraph.graphBindings;
	const bindingMap = new Map(bindings.map((binding) => [binding.id, binding]));
	const keyInputsOf = asyncKeyInputs(bindingMap);
	// A boundary's own gate fetches nothing: a write re-runs only the async values it joins, and those carry their own marks.
	const gates = new Set(semanticGraph.asyncBoundaries.flatMap((boundary) => boundary.gateGraphNodeId ?? []));
	const asyncIds = bindings
		.filter((binding) => binding.kind === 'computed' && binding.async === true && !gates.has(binding.id))
		.map((binding) => binding.id);
	return (writes) => {
		if (writes.length === 0) return undefined;
		const written = new Set(writes.map((write) => write.graphNodeId));
		const marks = asyncIds.filter((asyncId) => {
			for (const input of keyInputsOf(asyncId)) if (written.has(input)) return true;
			return false;
		});
		return marks.length > 0 ? marks : undefined;
	};
}

// Reads a handler pairs with an async-backed value; an input it writes stays live so a second click builds on the first.
function handlerShownReads(
	reads: ReadonlyArray<LoweredStateRead>,
	writes: ReadonlyArray<LoweredStateWrite>,
	semanticGraph: SymbolResolverInput['semanticGraph'],
): ReadonlyArray<{ readonly graphNodeId: string; readonly path: ReadonlyArray<string> }> | undefined {
	const written = new Set(writes.map((write) => write.graphNodeId));
	const shown = new Map<string, { readonly graphNodeId: string; readonly path: ReadonlyArray<string> }>();
	for (const read of reads)
		if (!written.has(read.graphNodeId))
			shown.set(`${read.graphNodeId} ${read.path.join('.')}`, {
				graphNodeId: read.graphNodeId,
				path: read.path,
			});
	const asyncBacked = new Set(
		semanticGraph.graphBindings
			.filter((binding) => binding.kind === 'computed' && binding.asyncCapable === true)
			.map((binding) => binding.id),
	);
	const reached = [...shown.values()];
	if (reached.length < 2 || !reached.some((read) => asyncBacked.has(read.graphNodeId))) return undefined;
	return reached;
}

function eventWrites(
	handlerSource: string,
	writes: ReadonlyArray<LoweredStateWrite> | undefined,
	handlerSpans: ReadonlyArray<SourceSpan | undefined>,
): ReadonlyArray<LoweredStateWrite> {
	if (!handlerSource || !writes?.length) return [];

	const spans = handlerSpans.filter((span): span is SourceSpan => span !== undefined);
	return writes.filter((write) => {
		if (spans.length > 0 && write.sourceSpan) {
			const containing = spans.some((span) => spanContains(span, write.sourceSpan!));
			if (containing) return true;
			if (handlerSpans[0]) return false;
		}
		return handlerContainsWrite(handlerSource, write);
	});
}

// A write only a nested callback makes runs on whichever turn its callee picks, not the handler's own.
function ownTurnWrites(
	handlerSource: string,
	writes: ReadonlyArray<LoweredStateWrite>,
	semanticsReader: SymbolSourceSemanticsReader,
): ReadonlyArray<LoweredStateWrite> {
	const own = semanticsReader.read(handlerSource).ownTurnSource;
	if (own === undefined || own === handlerSource) return writes;
	return writes.filter(
		(write) => !handlerContainsWrite(handlerSource, write) || handlerContainsWrite(own, write),
	);
}

type EdgeProp = SymbolResolverInput['semanticGraph']['componentEdges'][number]['props'][number];

// A row value a handler of the child reads is a callback too: each read calls it, so it answers with the page as it is then.
function plannedCallback(
	prop: EdgeProp,
): (Exclude<EdgeProp, { readonly kind: 'graph-reference' | 'spread' | 'element-handle-id' }> & { readonly answersValue?: true }) | undefined {
	if (prop.kind === 'callback') return prop;
	if (prop.kind !== 'opaque' || !prop.handlerValue) return undefined;
	const { name, sourceSpan, handlerValue } = prop;
	return {
		name,
		kind: 'callback',
		source: `() => (${handlerValue.source})`,
		definitionSpans: handlerValue.definitionSpans,
		...(handlerValue.spellings ? { spellings: handlerValue.spellings } : {}),
		sourceSpan,
		parameters: [],
		answersValue: true,
	};
}

function eventReads(
	reads: ReadonlyArray<LoweredStateRead> | undefined,
	handlerSpans: ReadonlyArray<SourceSpan | undefined>,
	handlerSource: string,
	semanticsReader: SymbolSourceSemanticsReader,
): ReadonlyArray<LoweredStateRead> {
	const spans = handlerSpans.filter((span): span is SourceSpan => span !== undefined);
	if (spans.length === 0 || !reads?.length) return [];

	const bindsOwnName = handlerBoundName(handlerSource, semanticsReader);
	const contained = reads.filter(
		(read) =>
			read.sourceSpan !== undefined &&
			spans.some((span) => spanContains(span, read.sourceSpan!)) &&
			!bindsOwnName(rootIdentifierName(read.source)),
	);
	const seen = new Set<string>();
	return contained.filter((read) => {
		const key = `${read.bindingId ?? ''}:${read.graphNodeId}:${read.path.join('.')}:${read.source}`;
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}

// A lowered read can sit inside the handler span yet not read component state at
// all: the handler may bind that name itself. Whether a name is bound by the
// source is a scope question, and the analyzer already answers it - a name the
// source binds is not free in it - so the handler's own bindings are read off
// `freeNames` rather than recovered by walking its parameter patterns by hand.
function handlerBoundName(
	handlerSource: string,
	semanticsReader: SymbolSourceSemanticsReader,
): (name: string) => boolean {
	// A source with no text carries no bindings, and a source the analyzer could
	// not read reports no names for lack of an answer rather than because it binds
	// none. Both stay fail-open, keeping every contained read exactly as an
	// unparsable handler did before.
	if (handlerSource.trim() === '') return () => false;
	const semantics = semanticsReader.read(handlerSource);
	if (semantics.analysisFailed) return () => false;

	// A read whose source does not start with an identifier has no root name to
	// attribute, so it is never treated as handler-bound.
	return (name) => name !== '' && !semantics.freeNames.has(name);
}

export function rootIdentifierName(source: string): string {
	return leadingName(source) ?? '';
}

function spanContains(container: SourceSpan, child: SourceSpan): boolean {
	return (
		container.filename === child.filename &&
		child.start >= container.start &&
		child.end <= container.end
	);
}

function handlerContainsWrite(handlerSource: string, write: LoweredStateWrite): boolean {
	if (write.operation === 'assign' && write.valueSource) {
		return handlerContainsAssignment(handlerSource, write);
	}

	if (write.operation === 'update' && write.updateOperator) {
		const source = escapeRegExp(write.source);
		const operator = escapeRegExp(write.updateOperator);
		return (
			new RegExp(`(?:^|[^$0-9A-Z_a-z])${source}\\s*${operator}`).test(handlerSource) ||
			new RegExp(`${operator}\\s*${source}(?:$|[^$0-9A-Z_a-z])`).test(handlerSource)
		);
	}

	if (write.operation === 'delete') {
		return new RegExp(`delete\\s+${escapeRegExp(write.source)}(?:$|[^$0-9A-Z_a-z])`).test(
			handlerSource,
		);
	}

	if (write.operation === 'call' && write.method) {
		return (
			handlerSource.includes(write.source) &&
			handlerSource.includes(`.${write.method}`) &&
			(write.argumentSources ?? []).every((argument) => handlerSource.includes(argument))
		);
	}

	return handlerSource.includes(write.source);
}

function handlerContainsAssignment(handlerSource: string, write: LoweredStateWrite): boolean {
	if (!write.valueSource) return false;

	const source = escapeRegExp(write.source);
	const operator = escapeRegExp(write.assignmentOperator ?? '=');
	const valueSource = escapeRegExp(write.valueSource);

	return new RegExp(
		`(?:^|[^$0-9A-Z_a-z])${source}\\s*${operator}\\s*${valueSource}(?:$|[^$0-9A-Z_a-z])`,
	).test(handlerSource);
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function referencedModuleImports(
	imports: ReadonlyArray<SemanticModuleImport>,
	source: string,
	fileNames: ReadonlyArray<HandlerSpelling> = [],
): ReadonlyArray<SemanticModuleImport> {
	if (!source || imports.length === 0) return [];

	const searchableSource = sourceWithoutStringOrCommentText(source);
	return imports.filter(
		({ localName, tagOnly }) =>
			!tagOnly &&
			(fileNames.some(({ name }) => name === localName) || sourceReferencesIdentifier(searchableSource, localName)),
	);
}

function fileNamesOf(spellings: ReadonlyArray<HandlerSpelling> = []): ReadonlyArray<HandlerSpelling> | undefined {
	const names = spellings.filter((spelling) => spelling.of === 'file');
	return names.length > 0 ? names : undefined;
}

function sourceReferencesIdentifier(source: string, name: string): boolean {
	for (
		let index = source.indexOf(name);
		index !== -1;
		index = source.indexOf(name, index + name.length)
	) {
		if (source[index - 1] === '.' && source.slice(index - 3, index) !== '...') continue;
		if (standsAlone(source, index, index + name.length)) return true;
	}

	return false;
}

function findModuleImport(
	imports: SymbolResolverInput['semanticGraph']['moduleImports'],
	functionSource: string,
) {
	const [rootName] = functionSource.split('.');
	if (!rootName) return undefined;

	return imports.find((item) => item.localName === rootName);
}

// A name or id counts as required only when every handle this module declares under it is.
function requiredElementHandles(semanticGraph: SymbolResolverInput['semanticGraph']): {
	readonly ids: ReadonlySet<string>;
	readonly names: ReadonlySet<string>;
} {
	const ids = new Set<string>();
	const names = new Set<string>();
	const optionalIds = new Set<string>();
	const optionalNames = new Set<string>();
	for (const binding of semanticGraph.graphBindings) {
		if (binding.kind !== 'element') continue;
		const isRequired = !binding.plural && !binding.optional && !binding.sharedDefinitionId;
		(isRequired ? ids : optionalIds).add(binding.id);
		(isRequired ? names : optionalNames).add(binding.name);
	}
	for (const id of optionalIds) ids.delete(id);
	for (const name of optionalNames) names.delete(name);
	return { ids, names };
}

/**
 * Every element() handle this module can name, keyed by the graph node that
 * state lowering resolves a read of it to.
 *
 * Handles bound in a keyed row and handles inside an async boundary arm are
 * collected too: a handler in either place still names the same authored handle,
 * and the resume registry answers by the same name.
 * Handles a shared() factory declares are admitted even when this module never
 * binds them: a read of one must still lower to getElementHandle, not graph.read.
 */
function elementHandlesByGraphNodeId(
	payloadArena: SymbolResolverInput['payloadArena'],
	semanticGraph: SymbolResolverInput['semanticGraph'],
): ReadonlyMap<string, { readonly handleId: string; readonly name: string }> {
	const byGraphNodeId = new Map<string, { handleId: string; name: string }>();
	for (const handle of [
		...payloadArena.view.elementHandles,
		...payloadArena.view.keyedRepeats.flatMap((repeat) => repeat.rowElementHandles ?? []),
		...payloadArena.view.asyncBoundaries.flatMap((boundary) =>
			boundary.armRecords.flatMap((arm) => arm.elementHandles),
		),
	]) {
		if (!byGraphNodeId.has(handle.handleId))
			byGraphNodeId.set(handle.handleId, { handleId: handle.handleId, name: handle.name });
	}
	for (const binding of semanticGraph.graphBindings) {
		if (binding.kind !== 'element' || binding.sharedDefinitionId === undefined) continue;
		if (!byGraphNodeId.has(binding.id))
			byGraphNodeId.set(binding.id, { handleId: binding.id, name: binding.name });
	}
	return byGraphNodeId;
}

/**
 * The reads that are really handle reads.
 *
 * `element()` handles are not graph values, so lowering a read of one into
 * `graph.read` answers `undefined` at dispatch — the defect this record exists to
 * close. The read stays in `reads` as well, so nothing that counts a handler's
 * graph dependencies changes shape; only the emitter treats it differently.
 */
function elementHandleReads(
	reads: ReadonlyArray<LoweredStateRead> | undefined,
	handlesByGraphNodeId: ReadonlyMap<string, { readonly handleId: string; readonly name: string }>,
): ReadonlyArray<LoweredElementHandleRead> {
	if (!reads || reads.length === 0 || handlesByGraphNodeId.size === 0) return [];
	const collected: LoweredElementHandleRead[] = [];
	for (const read of reads) {
		const handle = handlesByGraphNodeId.get(read.graphNodeId);
		// A path off a handle is a DOM property, not part of the handle's identity,
		// so it is carried beside the handle rather than folded into it: the
		// emitter rebuilds the tail onto `getElementHandle(...)`.
		if (!handle) continue;
		if (collected.some((existing) => existing.source === read.source)) continue;
		collected.push({
			source: read.source,
			handleId: handle.handleId,
			handleName: read.inlinedName ?? handle.name,
			...(read.path.length > 0 ? { path: read.path } : {}),
		});
	}
	return collected;
}

// Handler statements like box.focus() reference element() handles; they must
// survive into the emitted symbol (the runtime resolves the handle by name).
// Walks the handler AST so optional calls, nested callbacks, and lookalike
// string/comment text keep authored source semantics.
type ElementHandleCall = {
	readonly handleName: string;
	readonly method: string;
	readonly source: string;
	readonly argumentSources: ReadonlyArray<string>;
	readonly offset: number;
	readonly endOffset: number;
};

const elementHandleCallsMemo = createSourceMemo<ReadonlyArray<ElementHandleCall>>(2048);

function collectElementHandleCalls(
	source: string,
	elementHandles: ReadonlyArray<{ readonly name: string }>,
): ReadonlyArray<ElementHandleCall> {
	if (elementHandles.length === 0) return [];
	return elementHandleCallsMemo(
		elementHandles.map((handle) => handle.name).join(','),
		source,
		() => scanElementHandleCalls(source, elementHandles),
	);
}

function scanElementHandleCalls(
	source: string,
	elementHandles: ReadonlyArray<{ readonly name: string }>,
): ReadonlyArray<ElementHandleCall> {
	const names = new Set(elementHandles.map((handle) => handle.name));
	const calls: Array<{
		handleName: string;
		method: string;
		source: string;
		argumentSources: string[];
		offset: number;
		endOffset: number;
	}> = [];

	const prefix = 'const __marklessHandler = ';
	const wrappedSource = `${prefix}${source};`;
	let ast: Program;
	try {
		// TS filename: handler sources can carry annotations and casts.
		ast = parseJavaScriptModule(wrappedSource, 'generated.ts');
	} catch {
		return [];
	}

	walkNode(ast, (node) => {
		if (node.type !== 'CallExpression') return;

		const callee = unchained(node.callee);
		if (callee.type !== 'MemberExpression') return;

		const handleName = getIdentifierName(unchained(callee.object));
		const method = memberKey(callee);
		if (!handleName || !method || !names.has(handleName)) return;

		const offset = node.start - prefix.length;
		const endOffset = node.end - prefix.length;
		if (offset < 0 || endOffset <= offset || endOffset > source.length) return;

		const argumentSources = node.arguments.map((argument) =>
			wrappedSource.slice(argument.start, argument.end).trim(),
		);
		calls.push({
			handleName,
			method,
			source: source.slice(offset, endOffset),
			argumentSources,
			offset,
			endOffset,
		});
	});

	return calls;
}

