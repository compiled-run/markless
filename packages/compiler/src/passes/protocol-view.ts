import {
	ASYNC_BOUNDARY_ARM,
	ASYNC_PROTOCOL_VERSION,
	PROTOCOL_PROP_GRAPH_NODE_PREFIX,
	PROTOCOL_VISIBLE_EVENT_NAME,
	type ProtocolRowTemplateSlotValue,
	type ProtocolSubmitEventFacts,
	type ProtocolViewPayload,
} from '@markless/serializer';
import type { FieldReads } from '@markless/web/fns/field-properties';
import {
	asyncComputedGraphNodeIds,
	browserGraphReads,
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
} from '../artifact-helpers/graph-paths.ts';
import { repeatRowSiblingElements } from './render-data/row-position.ts';
import { elementAddress } from './semantic-graph/projection-placement.ts';
import type {
	PayloadKeyedRepeat,
	PlannedSymbol,
	ProtocolViewArmRecordSet,
	ProtocolViewPayloadInput,
	ProtocolViewPayloadWithArmRecords,
	RenderDataArtifact,
	SemanticComponentEdge,
	SemanticGraphArtifact,
	SemanticKeyedRepeat,
	SemanticMarkupChunk,
	SemanticMarkupSlot,
	SemanticTextRun,
} from '../artifacts.ts';
import {
	armChildBehaviorInputs,
	armChildRead,
	armChildSyncPolicy,
	armHostPaths,
	type ArmHostPlacement,
} from './arm-child-content.ts';
import { rowsCanChange, rowsDecidedBy } from '../artifact-helpers/prop-deciders.ts';
import { drawsRowArms, planRowChunk, type RowChunkPlan } from './row-chunk-plan.ts';
import {
	constantInBrowser,
	expressionSlotValue,
	markupWithTextRuns,
	rowHoldsUserState,
	mintableSlotValue,
	payloadRecordHosts,
	readsChangingItem,
	resolveRowComponentMint,
	rowFollowedProps,
	rowFollowedText,
	rowPlaceNames,
	rowReadsBesidePatches,
	rowValueDecidedBy,
	slotReadsRow,
	stepsAfterNestedRows,
	pathWithTextRuns,
	isTextBesideNodes,
	textRunIsPlaced,
	textRunOf,
	textRunValue,
	type RowComponentMint,
} from './row-mint.ts';
import { forwardedSpreadViewRecords } from './spread-forwarding.ts';
import { addressedHostNodeIds } from '../artifact-helpers/addressed-hosts.ts';
import { armEscalationCandidateSiteIds, callerOpenedSymbolIds } from './symbol-modules.ts';
import { undoesRefill } from './semantic-graph/page-only-handlers.ts';
import { rowBoundNames } from './semantic-graph/repeat-item-binding.ts';
import { handlerCatchBoundaryIds } from './public-render/boundary-runner.ts';
import { mentionsName } from '../artifact-helpers/names.ts';
import { showsAsyncChain } from './paired-async-values.ts';
import { slotsInWriteOrder } from './select-value-order.ts';
import { componentEdgeInstanceSegment, placedBoundSymbolIds } from '../component-edge-instance.ts';

function renderDataOf(input: ProtocolViewPayloadInput): RenderDataArtifact {
	if (!input.renderData) {
		throw new Error('createProtocolViewPayload requires the registered renderData artifact.');
	}
	return input.renderData;
}

export function createProtocolViewPayload(
	input: ProtocolViewPayloadInput,
): ProtocolViewPayloadWithArmRecords {
	const boundEventSymbols = boundEventSymbolIds(input);
	const eventSymbols = new Map<string, string[]>();
	const domUpdateSymbols = new Map<string, string>();
	const asyncRunnerSymbols = new Map<string, string>();
	const catchTargets = input.semanticGraph
		? handlerCatchBoundaryIds(input.semanticGraph)
		: new Set<string>();

	for (const symbol of input.symbolResolver.symbols) {
		if (symbol.kind === 'event-handler') {
			const key = `${symbol.hostNodeId}:${symbol.eventName}`;
			const symbols = eventSymbols.get(key) ?? [];
			symbols[symbol.order] = boundEventSymbols.get(symbol.id) ?? symbol.id;
			eventSymbols.set(key, symbols);
		}

		if (symbol.kind === 'dom-update') {
			domUpdateSymbols.set(
				`${symbol.hostNodeId}:${domUpdateTargetKey(symbol.target)}:${symbol.graphNodeId}:${symbol.source}`,
				symbol.id,
			);
		}

		if (symbol.kind === 'async-computed-runner') {
			asyncRunnerSymbols.set(symbol.graphNodeId, symbol.id);
		}
	}

	// Branch-arm hosts and async-boundary-arm hosts leave every flat stream:
	// their records ride armRecords in the owning range's coordinate space,
	// since page-absolute locators cannot name elements a flip or an async
	// settle replaces (D3).
	const flipArmHostIds = armHostIds(input);
	const excludedHostIds = new Set([...flipArmHostIds, ...boundaryArmHostIds(input)]);
	// The consumer props a composed child's `{...rest}` carries onto its own
	// elements. Joined here, at build time, they are ordinary view records.
	const forwarded = forwardedSpreadViewRecords(input);
	const keyedRepeats = resumableKeyedRepeats(input);
	// A branch a row template flips is flipped per row; the page record would name one row's anchors.
	const rowFlippedBranchIds = new Set(
		keyedRepeats.flatMap((repeat) =>
			('rowTemplate' in repeat ? (repeat.rowTemplate?.branchSlots ?? []) : []).map(
				(branch) => branch.branchId,
			),
		),
	);
	const rowWrittenHostIds = wholeTextHostIds(input, keyedRepeats);
	// Each row reports its own first sight; the page record would name one row and run it without that row's item.
	const rowVisibleSymbolIds = new Set(
		keyedRepeats.flatMap((repeat) =>
			repeat.rowEvents.flatMap((event) =>
				event.eventName === PROTOCOL_VISIBLE_EVENT_NAME ? event.symbolIds : [],
			),
		),
	);
	return withAddressedLocators({
		version: ASYNC_PROTOCOL_VERSION,
		...optionalAsyncRunnerRegistry(input, asyncRunnerSymbols),
		locators: [
			...input.payloadArena.view.locators.filter(
				(locator) => !excludedHostIds.has(locator.hostNodeId),
			),
			...forwarded.locators,
		],
		events: mergeForwardedEvents(
			oneRecordPerEvent(input.payloadArena.view.events)
				.filter((event) => !excludedHostIds.has(event.hostNodeId))
				.map((event) => ({
					hostNodeId: event.hostNodeId,
					eventName: event.eventName,
					syncPolicy: event.syncPolicy,
					symbolIds: eventSymbols.get(`${event.hostNodeId}:${event.eventName}`) ?? [],
					...submitEventFacts(input, event),
				}))
				.filter((event) => !event.symbolIds.some((symbolId) => rowVisibleSymbolIds.has(symbolId))),
			forwarded.events,
		),
		domUpdates: [
			...input.payloadArena.view.domUpdates
				.filter(
					(domUpdate) =>
						!flipArmHostIds.has(domUpdate.hostNodeId) &&
						!(domUpdate.target.kind === 'text' && rowWrittenHostIds.has(domUpdate.hostNodeId)),
				)
				.map((domUpdate) => ({
					...domUpdate,
					symbolId: domUpdateSymbols.get(
						`${domUpdate.hostNodeId}:${domUpdateTargetKey(domUpdate.target)}:${domUpdate.graphNodeId}:${domUpdate.source}`,
					),
				})),
			...forwarded.domUpdates,
		],
		behaviors: withBehaviorSymbols(
			input,
			input.payloadArena.view.behaviors.filter(
				(behavior) => !excludedHostIds.has(behavior.hostNodeId),
			),
		),
		elementHandles: [
			...input.payloadArena.view.elementHandles.filter(
				(handle) => !excludedHostIds.has(handle.hostNodeId),
			),
			...forwarded.elementHandles,
		],
		keyedRepeats,
		// Branch and boundary anchor pairs share one document-order stream, so
		// re-indexing allocates over the emitted union in anchorOrder.
		branches: nestedEscalationsFirst(
			input,
			supportedBranchRecords(input).filter((branch) => !rowFlippedBranchIds.has(branch.id)),
		),
		asyncBoundaries: input.payloadArena.view.asyncBoundaries.map(
			({ kind: _kind, anchorOrder: _order, armRecords, ...boundary }) => ({
				...boundary,
				...boundaryAsyncSources(input, protocolAsyncBoundaryReads(input, boundary)),
				...boundaryShowsChain(input, protocolAsyncBoundaryReads(input, boundary)),
				armRecords: armRecords.map((set, arm) =>
					wiredArmRecordSet(input, set, boundary.id, arm, keyedRepeats),
				),
				updateSymbolId: boundaryUpdateSymbols(input).get(boundary.id),
				...rerendersOnRefreshField(input, boundary.id, keyedRepeats),
				...rowArmRerenderReadsField(input, boundary.id, boundary.asyncReads),
				...(catchTargets.has(boundary.id) && { catchesHandlers: true as const }),
				startAnchor: {
					...boundary.startAnchor,
					index: emittedPairRank(input, boundary.id) * 2,
				},
				endAnchor: {
					...boundary.endAnchor,
					index: emittedPairRank(input, boundary.id) * 2 + 1,
				},
				asyncReads: protocolAsyncBoundaryReads(input, boundary).map((read) => ({
					...read,
					runnerSymbolId: asyncRunnerSymbols.get(read.graphNodeId),
				})),
			}),
		),
	});
}

// A host no record names is static markup: the browser never looks it up, so it gets no locator.
function withAddressedLocators<
	View extends { readonly locators: ReadonlyArray<{ readonly hostNodeId: string }> },
>(view: View): View {
	const addressed = addressedHostNodeIds(view);
	return {
		...view,
		locators: view.locators.filter((locator) => addressed.has(locator.hostNodeId)),
	};
}

function protocolAsyncBoundaryReads(
	input: ProtocolViewPayloadInput,
	// Only the boundary's reads are walked, so partially projected boundaries qualify.
	boundary: Pick<
		ProtocolViewPayloadInput['payloadArena']['view']['asyncBoundaries'][number],
		'asyncReads'
	>,
): ProtocolViewPayloadInput['payloadArena']['view']['asyncBoundaries'][number]['asyncReads'] {
	const computedByGraphNode = new Map(
		input.payloadArena.state.computed.map((computed) => [computed.graphNodeId, computed]),
	);
	const reads: ProtocolViewPayloadInput['payloadArena']['view']['asyncBoundaries'][number]['asyncReads'][number][] =
		[];
	const seen = new Set<string>();
	const visit = (graphNodeId: string, source: string, path: ReadonlyArray<string>): void => {
		const computed = computedByGraphNode.get(graphNodeId);
		if (!computed || computed.async === true) {
			if (seen.has(graphNodeId)) return;
			seen.add(graphNodeId);
			reads.push({ source, graphNodeId, path });
			return;
		}
		for (const dependency of computed.dependencies ?? []) {
			// The boundary follows the sync computed itself, which moves with the prop; a placement may pass that prop a literal.
			if (dependency.graphNodeId.startsWith(PROTOCOL_PROP_GRAPH_NODE_PREFIX)) continue;
			visit(dependency.graphNodeId, source, dependency.path);
		}
	};
	for (const read of boundary.asyncReads) {
		visit(read.graphNodeId, read.source, read.path);
		const computed = computedByGraphNode.get(read.graphNodeId);
		if (computed?.async === false && !seen.has(read.graphNodeId)) {
			seen.add(read.graphNodeId);
			reads.push(read);
		}
	}
	return reads;
}

// Per sync computed reaching one of the boundary's async reads, those reads: a refresh marks the elements bound to it busy.
function boundaryAsyncSources(
	input: ProtocolViewPayloadInput,
	reads: ReadonlyArray<{ readonly graphNodeId: string }>,
): { readonly asyncSources?: Record<string, string[]> } {
	const computedByGraphNode = new Map(
		input.payloadArena.state.computed.map((computed) => [computed.graphNodeId, computed]),
	);
	const boundaryAsync = new Set(
		reads
			.map((read) => read.graphNodeId)
			.filter((graphNodeId) => computedByGraphNode.get(graphNodeId)?.async === true),
	);
	const reached = new Map<string, Set<string>>();
	const reach = (graphNodeId: string, visiting: Set<string>): Set<string> => {
		const known = reached.get(graphNodeId);
		if (known) return known;
		const found = new Set<string>();
		const computed = computedByGraphNode.get(graphNodeId);
		if (boundaryAsync.has(graphNodeId)) found.add(graphNodeId);
		if (computed?.async !== true && !visiting.has(graphNodeId)) {
			visiting.add(graphNodeId);
			for (const dependency of computed?.dependencies ?? [])
				for (const source of reach(dependency.graphNodeId, visiting)) found.add(source);
			visiting.delete(graphNodeId);
		}
		reached.set(graphNodeId, found);
		return found;
	};
	const mintedGates = new Set(
		input.semanticGraph?.asyncBoundaries.flatMap((boundary) =>
			boundary.gateGraphNodeId ? [boundary.gateGraphNodeId] : [],
		),
	);
	const asyncSources: Record<string, string[]> = {};
	for (const computed of input.payloadArena.state.computed) {
		if (computed.async === true || mintedGates.has(computed.graphNodeId)) continue;
		const sources = reach(computed.graphNodeId, new Set());
		if (sources.size > 0) asyncSources[computed.graphNodeId] = [...sources];
	}
	return Object.keys(asyncSources).length > 0 ? { asyncSources } : {};
}

function boundaryShowsChain(
	input: ProtocolViewPayloadInput,
	reads: ReadonlyArray<{ readonly graphNodeId: string }>,
): { readonly showsChain?: true } {
	const computed = new Map(input.payloadArena.state.computed.map((node) => [node.graphNodeId, node]));
	return showsAsyncChain(computed, reads.map((read) => read.graphNodeId)) ? { showsChain: true } : {};
}

function optionalAsyncRunnerRegistry(
	input: ProtocolViewPayloadInput,
	runnerSymbols: ReadonlyMap<string, string>,
): { readonly asyncRunners?: Readonly<Record<string, string>> } {
	const computedByGraphNode = new Map(
		input.payloadArena.state.computed.map((computed) => [computed.graphNodeId, computed]),
	);
	const demanded = new Set<string>();
	const visit = (graphNodeId: string): void => {
		if (demanded.has(graphNodeId)) return;
		demanded.add(graphNodeId);
		for (const dependency of computedByGraphNode.get(graphNodeId)?.dependencies ?? []) {
			if (computedByGraphNode.has(dependency.graphNodeId)) visit(dependency.graphNodeId);
		}
	};
	for (const boundary of input.payloadArena.view.asyncBoundaries) {
		for (const read of boundary.asyncReads) visit(read.graphNodeId);
	}

	const asyncRunners = Object.fromEntries(
		[...demanded].flatMap((graphNodeId) => {
			const symbolId = runnerSymbols.get(graphNodeId);
			return symbolId ? [[graphNodeId, symbolId]] : [];
		}),
	);
	return Object.keys(asyncRunners).length > 0 ? { asyncRunners } : {};
}

function domUpdateTargetKey(
	target: ProtocolViewPayloadInput['payloadArena']['view']['domUpdates'][number]['target'],
): string {
	if (target.kind === 'attribute') return `attribute:${target.name}`;
	if (target.kind === 'property') return `property:${target.name}`;
	if (target.kind === 'text') {
		return `text:${target.prefix ?? ''}:${target.suffix ?? ''}:${target.trueValue ?? ''}:${target.falseValue ?? ''}:${target.textNode ?? ''}:${target.sibling ?? ''}:${target.mark ?? ''}`;
	}
	if (target.kind === 'class')
		return `class:${target.trueValue ?? ''}:${target.falseValue ?? ''}`;
	return target.kind;
}

function supportedBranchIds(input: ProtocolViewPayloadInput): ReadonlySet<string> {
	// armScoped branches render as anchor-less ternaries re-evaluated on arm
	// settle (need 8): no flip records, no anchor pairs.
	return new Set(
		renderDataOf(input).branches.flatMap((branch) =>
			branch.asyncBoundaryId || branch.update === 'boundary' ? [] : [branch.branchSiteId],
		),
	);
}

function emittedAnchorPairs(input: ProtocolViewPayloadInput) {
	const branchIds = supportedBranchIds(input);
	return [
		...(input.payloadArena.view.branchSites ?? []).filter((site) => branchIds.has(site.id)),
		...input.payloadArena.view.asyncBoundaries.map((boundary) => ({
			id: boundary.id,
			anchorOrder: boundary.anchorOrder,
		})),
	].sort((left, right) => left.anchorOrder - right.anchorOrder);
}

function emittedPairRank(input: ProtocolViewPayloadInput, id: string): number {
	return emittedAnchorPairs(input).findIndex((pair) => pair.id === id);
}

// A branch whose arms the symbol-modules pass could build no parts for, and
// whose every refusal a page re-render answers. Its flip replaces the range
// wholesale, so the per-arm plan below would double-register what the served
// arm already carries.
function escalatingBranchIds(input: ProtocolViewPayloadInput): ReadonlySet<string> {
	return armEscalationCandidateSiteIds({
		source: input.source,
		semanticGraph: input.semanticGraph,
		symbolResolver: input.symbolResolver,
		renderData: input.renderData,
	});
}

// A render hands each escalating branch the records in its range in list order, so a nested one is listed before the branch holding it.
function nestedEscalationsFirst<Branch extends { readonly id: string; readonly escalates?: true }>(
	input: ProtocolViewPayloadInput,
	branches: ReadonlyArray<Branch>,
): ReadonlyArray<Branch> {
	const escalating = branches.filter((branch) => branch.escalates === true);
	if (escalating.length < 2) return branches;
	const { chunks, branches: sites } = renderDataOf(input);
	const held = (branchSiteId: string) => {
		const found = new Set<string>();
		const pending = [...(sites.find((site) => site.branchSiteId === branchSiteId)?.armChunkIds ?? [])];
		const seen = new Set<string>();
		while (pending.length > 0) {
			const id = pending.pop()!;
			if (seen.has(id)) continue;
			seen.add(id);
			for (const slot of chunks.find((chunk) => chunk.id === id)?.slots ?? []) {
				if (slot.kind === 'branch') {
					found.add(slot.branchSiteId);
					pending.push(...slot.armTemplateIds);
				} else if (slot.kind === 'async')
					pending.push(...Object.values(slot.armTemplateIds).flatMap((arm) => (arm ? [arm] : [])));
				else if (slot.kind === 'dynamic-host') pending.push(slot.childChunkId);
				else if (slot.kind === 'child-component' && slot.projectionChunkId) pending.push(slot.projectionChunkId);
			}
		}
		return escalating.filter((branch) => found.has(branch.id)).length;
	};
	const heldCount = new Map(escalating.map((branch) => [branch.id, held(branch.id)] as const));
	const ordered = [...escalating].sort((left, right) => heldCount.get(left.id)! - heldCount.get(right.id)!);
	let next = 0;
	return branches.map((branch) => (branch.escalates === true ? ordered[next++]! : branch));
}

function supportedBranchRecords(input: ProtocolViewPayloadInput) {
	const branchIds = supportedBranchIds(input);
	const escalatingIds = escalatingBranchIds(input);
	const callerOpened = callerOpenedSymbolIds(input);
	const branchSymbols = new Map(
		input.symbolResolver.symbols.flatMap((symbol) =>
			symbol.kind === 'branch-update' ? [[symbol.branchSiteId, symbol] as const] : [],
		),
	);
	return (input.payloadArena.view.branchSites ?? [])
		.filter((site) => branchIds.has(site.id))
		.map((site) => ({
			...(renderDataOf(input).branches.find((branch) => branch.branchSiteId === site.id)
				?.armTests
				? {
						armTests: renderDataOf(input).branches.find(
							(branch) => branch.branchSiteId === site.id,
						)?.armTests,
					}
				: {}),
			...(renderDataOf(input).branches.find((branch) => branch.branchSiteId === site.id)
				?.declaredEmptyArms
				? {
						declaredEmptyArms: renderDataOf(input).branches.find(
							(branch) => branch.branchSiteId === site.id,
						)?.declaredEmptyArms,
					}
				: {}),
			id: site.id,
			startAnchor: {
				strategy: 'dom-order-comment' as const,
				index: emittedPairRank(input, site.id) * 2,
			},
			endAnchor: {
				strategy: 'dom-order-comment' as const,
				index: emittedPairRank(input, site.id) * 2 + 1,
			},
			symbolId: branchSymbols.get(site.id)?.id,
			testReads: browserTestReads(input, branchSymbols.get(site.id)?.testReads),
			...branchContentReadsField(input, site.id),
			...branchArmSeedsField(input, site.id),
			...branchArmComponentsField(input, site.id),
			...(escalatingIds.has(site.id)
				? {
						escalates: true as const,
						// An instance whose caller passes a constant never flips; resume wires what it served off a planned set, empty here.
						...(callerOpened.has(branchSymbols.get(site.id)?.id ?? '') && {
							armRecords: renderDataOf(input)
								.branches.find((branch) => branch.branchSiteId === site.id)!
								.armChunkIds.map(() => ({ events: [], domUpdates: [], behaviors: [], elementHandles: [] })),
						}),
					}
				: { armRecords: branchArmRecords(input, site.id) }),
		}));
}

/**
 * Reads an arm renders directly, with no element of its own to bind to.
 *
 * `@if (open) { <>{count}</> }` has text but no host: bound to the enclosing
 * element the update would set that element's text and erase both arms'
 * markers. These reads refresh the arm's own marker range instead, through the
 * branch's existing update symbol, so nothing outside the served arm moves.
 */
function browserTestReads<Read extends { readonly graphNodeId: string; readonly path: ReadonlyArray<string> }>(
	input: ProtocolViewPayloadInput,
	reads: ReadonlyArray<Read> | undefined,
): ReadonlyArray<Read> {
	return browserGraphReads(reads ?? [], asyncComputedGraphNodeIds(input.semanticGraph));
}

function branchContentReadsField(input: ProtocolViewPayloadInput, branchSiteId: string) {
	const inArm = (input.payloadArena.view.branchContentReads ?? []).filter(
		(read) => read.branchSiteId === branchSiteId,
	);
	const byRow = inArm.length > 0 ? readsTheRowFollows(input, branchSiteId) : [];
	const reads = inArm.filter(
		(read) => !byRow.some((own) => own.graphNodeId === read.graphNodeId && JSON.stringify(own.path) === JSON.stringify(read.path)),
	);
	return reads.length > 0
		? {
				contentReads: reads.map((read) => ({
					graphNodeId: read.graphNodeId,
					path: read.path,
					source: read.source,
				})),
			}
		: {};
}

function readsTheRowFollows(input: ProtocolViewPayloadInput, branchSiteId: string) {
	const graph = input.semanticGraph;
	if (!graph) return [];
	return renderDataOf(input).repeats.flatMap((render) => {
		const given = rowFollowedTextOf(input, graph, render.repeatId, render.rowChunkId).filter((text) =>
			text.branchSiteIds.includes(branchSiteId),
		);
		const repeat = given.length > 0 && input.payloadArena.view.keyedRepeats.find(({ id }) => id === render.repeatId);
		return repeat && liveRowComponentMint(input, repeat, render) ? given.flatMap(({ reads }) => reads) : [];
	});
}

// State cells declared in an arm body, or in a branch nested in it, written back to their starting value each time that arm opens.
function branchArmSeedsField(input: ProtocolViewPayloadInput, branchSiteId: string) {
	const armSeeds = (input.semanticGraph?.graphBindings ?? []).flatMap((binding) => {
		if (binding.kind !== 'state' || !binding.armScope || binding.initialValueKnown !== true) return [];
		const owner = [binding.armScope, ...(binding.enclosingArms ?? [])].find(
			(scope) => scope.branchSiteId === branchSiteId,
		);
		return owner ? [{ arm: owner.arm, graphNodeId: binding.id, value: binding.initialValue }] : [];
	});
	return armSeeds.length > 0 ? { armSeeds } : {};
}

// Per arm, the instance segments of the components it holds that own a value to stop: their computeds stop when the arm leaves.
function branchArmComponentsField(input: ProtocolViewPayloadInput, branchSiteId: string) {
	// A site in a row takes its own arm per row, but its record is one for the page: it cannot say which rows show an arm.
	if (input.semanticGraph?.branchSites.find((site) => site.id === branchSiteId)?.keyedRepeatId)
		return {};
	const edges = input.semanticGraph?.componentEdges ?? [];
	const armComponents: string[][] = [];
	for (const edge of edges) {
		const held = edge.branchArms?.find((arm) => arm.branchSiteId === branchSiteId);
		if (held && treeOwnsComputed(input, edge, new Set()))
			(armComponents[held.arm] ??= []).push(componentEdgeInstanceSegment(edge, edges));
	}
	return armComponents.length > 0 ? { armComponents: Array.from(armComponents, (arm) => arm ?? []) } : {};
}

// A computed in the component's tree, or for an imported one a derive over its props or an async value in its module; unknown counts.
function treeOwnsComputed(input: ProtocolViewPayloadInput, edge: SemanticComponentEdge, seen: Set<string>): boolean {
	if (edge.importSource !== undefined) {
		const moduleInterface = input.source?.importedModuleInterfaces?.[edge.importSource];
		const component = moduleInterface?.render.components.find(
			(candidate) =>
				candidate.componentName === edge.childComponentName ||
				(edge.importedName !== undefined && candidate.exportName === edge.importedName),
		);
		return !component || !!component.derivedProps?.length || !!component.derivedRestWithout || !!moduleInterface?.asyncPlanes;
	}
	if (seen.has(edge.childComponentName)) return false;
	seen.add(edge.childComponentName);
	const graph = input.semanticGraph!;
	return (
		graph.graphBindings.some(
			(binding) => binding.kind === 'computed' && binding.componentName === edge.childComponentName,
		) ||
		graph.componentEdges.some(
			(child) => child.parentComponentName === edge.childComponentName && treeOwnsComputed(input, child, seen),
		)
	);
}

// Row event symbols already exist on the row host nodes; the record maps
// row-relative host paths to them so resume can dispatch per row instance
// with keys derived from the serialized collection by row index.
function resumableKeyedRepeats(input: ProtocolViewPayloadInput) {
	return withoutServedPositionLists(input, keyedRepeatRecords(input));
}

type KeyedRepeatRecord = ReturnType<typeof keyedRepeatRecords>[number];

// Nested lists keyed by position that nothing in the browser can change or click stay as the server rendered them.
function withoutServedPositionLists(
	input: ProtocolViewPayloadInput,
	records: ReadonlyArray<KeyedRepeatRecord>,
): KeyedRepeatRecord[] {
	const graph = input.semanticGraph;
	if (!graph) return [...records];
	const byId = new Map(records.map((record) => [record.id, record]));
	const rootOf = (record: KeyedRepeatRecord): KeyedRepeatRecord => {
		const enclosing = record.enclosingRow && byId.get(record.enclosingRow.repeatId);
		return enclosing ? rootOf(enclosing) : record;
	};
	const groups = new Map<string, KeyedRepeatRecord[]>();
	for (const record of records) {
		const root = rootOf(record).id;
		groups.set(root, [...(groups.get(root) ?? []), record]);
	}
	const served = new Set<string>();
	for (const group of groups.values()) {
		if (group.length < 2 || !group.some((record) => record.indexKey)) continue;
		if (group.every((record) => servedAsRendered(graph, record))) {
			for (const record of group) served.add(record.id);
		}
	}
	return records.filter((record) => !served.has(record.id));
}

function servedAsRendered(
	graph: NonNullable<ProtocolViewPayloadInput['semanticGraph']>,
	record: KeyedRepeatRecord,
): boolean {
	if (record.rowEvents.length > 0 || record.rowElementHandles || record.rowBehaviors || 'rowComponent' in record)
		return false;
	const template = 'rowTemplate' in record ? record.rowTemplate : undefined;
	if (template?.branchSlots?.length || template?.componentName) return false;
	const slots = [...(template?.textSlots ?? []), ...(template?.attributeSlots ?? [])];
	if (slots.some((slot) => !('itemPath' in slot))) return false;
	const reads = [record.collectionGraphNodeId, ...(record.enclosingRow?.collection?.reads ?? []).map((read) => read.graphNodeId)];
	return reads.every((graphNodeId) => !!graphNodeId && unchangedInBrowser(graph, graphNodeId));
}

// A state no write in its component reaches, or a value derived only from such values and props.
function unchangedInBrowser(
	graph: NonNullable<ProtocolViewPayloadInput['semanticGraph']>,
	graphNodeId: string,
): boolean {
	const binding = graph.graphBindings.find((candidate) => candidate.id === graphNodeId);
	if (!binding || binding.sharedDefinitionId !== undefined || binding.storage) return false;
	if (binding.kind !== 'state')
		return !!binding.componentName && invariantInBrowser(graph, binding.componentName, graphNodeId);
	if (binding.armScope || !binding.componentName) return false;
	const component = binding.componentName;
	const bindings = graphBindingMap(graph, null, component);
	const aliases = semanticAliasMap(graph, null, component);
	const writes = (source: string) => resolveGraphPath(source, bindings, aliases)?.binding.id === graphNodeId;
	return !graph.stateWrites.some((write) => {
		if ((write.componentName && write.componentName !== component) || write.sharedDefinitionId)
			return false;
		if (write.rowRepeatId) {
			let repeat = graph.keyedRepeats.find((candidate) => candidate.id === write.rowRepeatId);
			while (repeat && !repeat.collectionGraphNodeId && repeat.enclosingRepeatId)
				repeat = graph.keyedRepeats.find((candidate) => candidate.id === repeat!.enclosingRepeatId);
			return !repeat || repeat.collectionGraphNodeId === graphNodeId;
		}
		const through = write.through;
		if (through?.kind === 'local' || through?.kind === 'untracked') return false;
		return writes(
			through?.kind === 'path' ? through.target : through?.kind === 'element' ? through.collection : write.target,
		);
	});
}

function keyedRepeatRecords(input: ProtocolViewPayloadInput) {
	const boundEventSymbols = boundEventSymbolIds(input);
	const renderEntries = new Map(
		renderDataOf(input).repeats.map((entry) => [entry.repeatId, entry]),
	);
	// An empty key path is `key row`: the item IS the identity. Only a position
	// key leaves a row with no data identity to resume against.
	const indexKeyed = new Set(
		(input.semanticGraph?.keyedRepeats ?? []).flatMap((repeat) =>
			repeat.indexKey === true ? [repeat.id] : [],
		),
	);
	const emitted = new Set<string>();
	return (input.payloadArena.view.keyedRepeats ?? []).flatMap((repeat) => {
		const render = renderEntries.get(repeat.id);
		const enclosingRow = repeat.enclosingRepeatId
			? enclosingRowField(input, repeat, renderEntries.get(repeat.enclosingRepeatId), emitted)
			: undefined;
		// A row whose only child is a component owns NO element host of its own -
		// the component's elements belong to the component's chunk - so
		// rowElementCount is 0 and this gate used to drop the record entirely.
		// The record is what carries row-order reconciliation, not just row-
		// relative event and handle coordinates, so dropping it left a widget-
		// rooting list wired for events and unable to follow its own collection.
		// The row still renders one root element per item, which is all the
		// reconcile needs.
		// An unknown row start means the parent's prefix holds a sibling whose
		// element count is only known at render time; the rows are then placed
		// from the parent's end, and only when both sides are unknown does the
		// repeat stay unresumed instead of resumed wrong.
		// A position key resumes only where nothing reads a row's key off its item.
		const positionKeyed = indexKeyed.has(repeat.id);
		if (
			!render ||
			(positionKeyed && liveRowComponentMint(input, repeat, render) !== null) ||
			rowsUnplaced(render) ||
			!(render.rowRange || rowRootsOneElement(input, render)) ||
			enclosingRow === null
		)
			return [];
		emitted.add(repeat.id);
		// A ranged row's addresses start at the first node inside its comments, not at a row element.
		const rowHostPaths = hostPathsForChunk(input, render.rowChunkId, !render.rowRange);
		// Row-owned handles ride the repeat, in row-relative coordinates, for the
		// same reason row events do: the resumed set is whatever the parent's live
		// children are right now, so a read walks rows rather than trusting a
		// registration list that a reorder or a removal would have gone stale.
		const rowElementHandles = (repeat.rowElementHandles ?? []).flatMap((handle) => {
			const hostPath = rowHostPaths.get(handle.hostNodeId);
			return hostPath
				? [
						{
							hostPath,
							handleId: handle.handleId,
							name: handle.name,
							...(handle.plural ? { plural: true as const } : {}),
						},
					]
				: [];
		});
		const mint = liveRowComponentMint(input, repeat, render);
		const served = mint ? {} : servedRowTemplate(input, repeat, render);
		const template = mintableRowTemplate(input, render, mint);
		const built = fixedRows(input, repeat, render)
			? { fixed: true as const }
			: {
					...mintableEmptyArm(input, render),
					...served,
					...template,
					...(mint ? rowPropSlots(input, repeat.id, render.rowChunkId, mint.componentName, template.rowTemplate) : {}),
					...mintableRowComponent(template.rowComponent ?? mint),
				};
		const rowEvent = (
			event: ProtocolViewPayloadInput['payloadArena']['view']['events'][number],
			hostPath: ReadonlyArray<number>,
		) => ({
			hostPath,
			eventName: event.eventName,
			symbolIds: eventSymbolsForHost(input, event.hostNodeId, event.eventName).map(
				(symbolId) => boundEventSymbols.get(symbolId) ?? symbolId,
			),
			// Cloned rows dispatch through the row record, not the template
			// host's, so dropping the policy here left every row past the
			// first with no synchronous preventDefault.
			...(event.syncPolicy ? { syncPolicy: event.syncPolicy } : {}),
			...submitEventFacts(input, event),
		});
		const events = oneRecordPerEvent(input.payloadArena.view.events);
		const indexName = input.semanticGraph?.keyedRepeats.find(
			(candidate) => candidate.id === repeat.id,
		)?.indexName;
		const redrawnFor =
			'rowComponent' in built && built.rowComponent
				? componentRowRedrawnFor(input, render, built.rowComponent)
				: new Set<string>();
		const branchSlots = 'rowTemplate' in built ? (built.rowTemplate?.branchSlots ?? []) : [];
		const armEvents = branchSlots.flatMap((branch, slot) => {
			const site = renderDataOf(input).branches.find(
				(candidate) => candidate.branchSiteId === branch.branchId,
			);
			return (site?.armChunkIds ?? []).flatMap((chunkId, arm) => {
				const hosts = branchArmHostPaths(input, chunkId);
				// A component in an arm the browser rendered brings its own events with it.
				const own = 'rowComponent' in built && built.rowComponent?.rowChunkId ? hostIdsOfChunk(input, chunkId) : undefined;
				return events.flatMap((event) => {
					const path = own?.has(event.hostNodeId) === false ? undefined : hosts.get(event.hostNodeId)?.path;
					return path ? [{ ...rowEvent(event, path), arm: { slot, arm } }] : [];
				});
			});
		});
		const rowEvents = [
			...events
				.filter((event) => rowHostPaths.has(event.hostNodeId))
				.map((event) => rowEvent(event, rowHostPaths.get(event.hostNodeId)!)),
			...armEvents,
		];
		// Row behaviors address their host as row events do: row-root relative, or arm-relative in a row's @if.
		const armHosts = branchSlots.flatMap((branch, slot) =>
			(renderDataOf(input).branches.find((candidate) => candidate.branchSiteId === branch.branchId)?.armChunkIds ?? []).map(
				(chunkId, arm) => ({ slot, arm, hosts: branchArmHostPaths(input, chunkId) }),
			),
		);
		const rowBehaviors = withBehaviorSymbols(input, repeat.rowBehaviors ?? []).flatMap((behavior) => {
			const rowPath = rowHostPaths.get(behavior.hostNodeId);
			const inArm = rowPath ? undefined : armHosts.find((each) => each.hosts.has(behavior.hostNodeId));
			const hostPath = rowPath ?? inArm?.hosts.get(behavior.hostNodeId)?.path;
			if (!hostPath || !behavior.symbolId) return [];
			return [
				{
					hostPath,
					...(inArm ? { arm: { slot: inArm.slot, arm: inArm.arm } } : {}),
					symbolId: behavior.symbolId,
					...(behavior.usesGraph ? { usesGraph: true as const } : {}),
					inputPaths: behavior.inputPaths,
					...(behavior.inputValues ? { inputValues: behavior.inputValues } : {}),
					...(behavior.inputGraphReads
						? {
								inputGraphReads: behavior.inputGraphReads.map((read) => ({
									inputIndex: read.inputIndex,
									graphNodeId: read.graphNodeId,
									path: read.path,
								})),
							}
						: {}),
				},
			];
		});
		return [
			{
				id: repeat.id,
				// Row handles walk the parent's rows, and a nested repeat's rows have no one parent.
				...(rowElementHandles.length > 0 && !enclosingRow ? { rowElementHandles } : {}),
				parentHostNodeId: outermostParentHostNodeId(input, repeat),
				...(repeat.ownerHostNodeId ? { ownerHostNodeId: repeat.ownerHostNodeId } : {}),
				...(enclosingRow ? { enclosingRow } : {}),
				collectionGraphNodeId: repeat.collectionGraphNodeId,
				collectionPath: repeat.collectionPath,
				keyPath: repeat.keyPath,
				...(repeat.keyParts ? { keyParts: repeat.keyParts } : {}),
				...(positionKeyed ? { indexKey: true as const } : {}),
				...branchArmField(input, repeat),
				...asyncArmField(input, repeat),
				itemName: render.itemName,
				rowElementCount: render.rowElementCount,
				// Pay-per-use: rows that already start the parent say nothing.
				...(typeof render.rowStartOffset === 'number' && render.rowStartOffset > 0
					? { rowStartOffset: render.rowStartOffset }
					: {}),
				...(render.rowEndOffset !== undefined ? { rowEndOffset: render.rowEndOffset } : {}),
				...(render.textBeside ? { textBeside: render.textBeside } : {}),
				...(render.rowStartMark !== undefined ? { rowStartMark: render.rowStartMark } : {}),
				...(render.rowRange ? { rowRange: true as const } : {}),
				...built,
				...(indexName &&
				(rowEvents.some((event) => handlersRead(input, event.symbolIds, indexName)) || redrawnFor.has(indexName))
					? { indexName }
					: {}),
				...([...redrawnFor].some((name) => name !== indexName) ? { readsOuterRow: true as const } : {}),
				// Row code wires what an @if arm holds, so such a row cannot leave it unloaded.
				...('rowTemplate' in served && ![...rowEvents, ...rowBehaviors].some((each) => 'arm' in each)
					? { lazy: true as const }
					: {}),
				rowEvents,
				...(rowBehaviors.length > 0 ? { rowBehaviors } : {}),
				...rowSuffixField(input, repeat.id, render, enclosingRow, rowEvents),
			},
		];
	});
}

function rowsUnplaced(render: RenderDataArtifact['repeats'][number]): boolean {
	return (
		render.rowStartOffset === 'unknown' &&
		render.rowEndOffset === undefined &&
		render.rowStartMark === undefined
	);
}

// A served page marks every row host whose event carries a policy or undoes a refilled choice, which needs the rows' end as well as their start.
function rowSuffixField(
	input: ProtocolViewPayloadInput,
	repeatId: string,
	render: { readonly rowStartOffset?: number | 'unknown'; readonly rowEndOffset?: number },
	enclosingRow: unknown,
	rowEvents: ReadonlyArray<{ readonly eventName: string; readonly syncPolicy?: unknown; readonly relayedProp?: string; readonly refill?: boolean }>,
): { readonly rowEndOffset?: number } {
	const chunks = input.semanticGraph?.markup.chunks;
	if (
		!chunks ||
		enclosingRow ||
		render.rowEndOffset !== undefined ||
		render.rowStartOffset === 'unknown' ||
		!rowEvents.some((event) => event.syncPolicy || event.relayedProp || undoesRefill(event))
	)
		return {};
	const after = repeatRowSiblingElements(chunks, { id: repeatId }, 'after');
	return after === 'unknown' ? {} : { rowEndOffset: after };
}

function handlersRead(
	input: ProtocolViewPayloadInput,
	symbolIds: ReadonlyArray<string>,
	name: string | undefined,
): boolean {
	if (!name) return false;
	return input.symbolResolver.symbols.some(
		(symbol) =>
			symbol.kind === 'event-handler' &&
			symbolIds.some(
				(id) =>
					id === symbol.id || id.startsWith(`bound:${encodeURIComponent(symbol.id)}:`),
			) &&
			mentionsName(symbol.source ?? '', name),
	);
}

type ArmOfRows = Pick<NonNullable<ProtocolViewPayload['keyedRepeats']>[number], 'branchArm'>;

function besideRows(chunk: RenderDataArtifact['chunks'][number]): { readonly beside?: true } {
	const onlyTheRows =
		chunk.slots.length === 1 &&
		chunk.statics.every((text) => text.replace(/<!--markless-slot:\d+-->/g, '').trim() === '');
	return onlyTheRows ? {} : { beside: true };
}

// Rows written straight into a branch arm stand between its anchors only while that arm is shown.
function branchArmField(
	input: ProtocolViewPayloadInput,
	repeat: PayloadKeyedRepeat,
): ArmOfRows {
	if (repeat.enclosingRepeatId) return {};
	const flips = supportedBranchIds(input);
	const chunks = renderDataOf(input).chunks;
	for (const branch of renderDataOf(input).branches) {
		if (!flips.has(branch.branchSiteId)) continue;
		const hasSymbol = input.symbolResolver.symbols.some(
			(symbol) =>
				symbol.kind === 'branch-update' && symbol.branchSiteId === branch.branchSiteId,
		);
		for (const [arm, chunkId] of branch.armChunkIds.entries()) {
			const chunk = chunks.find((candidate) => candidate.id === chunkId);
			const holdsRepeat = chunk?.slots.some(
				(slot) => slot.kind === 'repeat' && slot.repeatId === repeat.id,
			);
			if (!chunk || !holdsRepeat) continue;
			if (chunk.hosts.some((host) => host.hostNodeId === repeat.parentHostNodeId)) return {};
			return hasSymbol
				? { branchArm: { branchId: branch.branchSiteId, arm, ...besideRows(chunk) } }
				: {};
		}
	}
	return {};
}

// Rows written straight into an async boundary arm follow it the way branch-arm rows follow theirs.
function asyncArmField(
	input: ProtocolViewPayloadInput,
	repeat: PayloadKeyedRepeat,
): ArmOfRows {
	if (repeat.enclosingRepeatId) return {};
	const chunks = renderDataOf(input).chunks;
	for (const boundary of renderDataOf(input).boundaries) {
		for (const name of Object.keys(ASYNC_BOUNDARY_ARM) as Array<
			keyof typeof ASYNC_BOUNDARY_ARM
		>) {
			const chunk = chunks.find((candidate) => candidate.id === boundary.armChunkIds[name]);
			const holdsRepeat = chunk?.slots.some(
				(slot) => slot.kind === 'repeat' && slot.repeatId === repeat.id,
			);
			if (!chunk || !holdsRepeat) continue;
			if (chunk.hosts.some((host) => host.hostNodeId === repeat.parentHostNodeId)) return {};
			return {
				branchArm: { branchId: boundary.boundaryId, arm: ASYNC_BOUNDARY_ARM[name], ...besideRows(chunk) },
			};
		}
	}
	return {};
}

// Rows the browser cannot build (a row holding two components, or an @if over page state around one), and text written straight into the arm, re-render the arm on refresh.
function rerendersOnRefreshField(
	input: ProtocolViewPayloadInput,
	boundaryId: string,
	keyedRepeats: ReturnType<typeof resumableKeyedRepeats>,
): { readonly rerendersOnRefresh?: true } {
	const data = renderDataOf(input);
	const tryChunkId = data.boundaries.find((boundary) => boundary.boundaryId === boundaryId)
		?.armChunkIds.try;
	const chunk = data.chunks.find((candidate) => candidate.id === tryChunkId);
	const stale = chunk?.slots.some((slot) => {
		if (slot.kind !== 'repeat') return false;
		const record = keyedRepeats.find((candidate) => candidate.id === slot.repeatId);
		return !(record && (('rowTemplate' in record && record.rowTemplate) || ('rowComponent' in record && record.rowComponent)));
	});
	const armText = input.semanticGraph?.templateReads.some(
		(read) => read.armScopeBoundaryId === boundaryId,
	);
	return stale || armText ? { rerendersOnRefresh: true } : {};
}

// A row holding a @try has no row template, so the arm's own text is re-rendered when what it reads is written.
function rowArmRerenderReadsField(
	input: ProtocolViewPayloadInput,
	boundaryId: string,
	asyncReads: ReadonlyArray<{ readonly graphNodeId: string }>,
): {
	readonly rerenderReads?: ReadonlyArray<{ readonly graphNodeId: string; readonly path: ReadonlyArray<string> }>;
	readonly rerendersOnRefresh?: true;
} {
	const data = renderDataOf(input);
	const tryChunkId = data.boundaries.find((boundary) => boundary.boundaryId === boundaryId)
		?.armChunkIds.try;
	const graph = input.semanticGraph;
	const enclosing = tryChunkId
		? data.repeats.filter((repeat) => chunkIdsForChunkTree(input, repeat.rowChunkId).includes(tryChunkId))
		: [];
	if (!tryChunkId || !graph || enclosing.length === 0) return {};
	const rowNames = new Set(
		enclosing.flatMap((repeat) =>
			rowBoundNames(graph.keyedRepeats.find((candidate) => candidate.id === repeat.repeatId)),
		),
	);
	const settledBy = new Set(asyncReads.map((read) => read.graphNodeId));
	const reads = new Map<string, { readonly graphNodeId: string; readonly path: ReadonlyArray<string> }>();
	let readsSettled = false;
	const add = (read: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> }) => {
		if (settledBy.has(read.graphNodeId)) readsSettled = true;
		else reads.set(`${read.graphNodeId}:${read.path.join('.')}`, read);
	};
	let readsRow = false;
	for (const chunkId of chunkIdsForChunkTree(input, tryChunkId, new Set(), false)) {
		const chunk = data.chunks.find((candidate) => candidate.id === chunkId);
		const slotValue = (slot: SemanticMarkupSlot) =>
			mintableSlotValue(slot) ??
			(chunk?.componentName ? expressionSlotValue(slot, graph, chunk.componentName, rowNames) : null);
		for (const slot of chunk?.slots ?? []) {
			const branch =
				slot.kind === 'branch'
					? data.branches.find((candidate) => candidate.branchSiteId === slot.branchSiteId)
					: undefined;
			if (slot.kind === 'branch' && !branch) continue;
			const shown = branch ? branchTestSlot(branch, slot.coordinate) : slot;
			const value = branch ? branchTestValue(input, branch, shown, slotValue) : slotValue(slot);
			if (value && 'graphNodeId' in value) add({ graphNodeId: value.graphNodeId, path: value.graphPath });
			else if (value && 'reads' in value) for (const read of value.reads ?? []) add(read);
			readsRow ||= slotReadsRow(shown, rowNames);
		}
	}
	// An item written under its key keeps its row, so an arm reading it is redrawn from the list's write.
	const asyncNodes = asyncComputedGraphNodeIds(graph);
	for (const repeat of readsRow ? enclosing : [])
		if (repeat.collectionGraphNodeId && !asyncNodes.has(repeat.collectionGraphNodeId))
			add({ graphNodeId: repeat.collectionGraphNodeId, path: repeat.collectionPath });
	return {
		...(reads.size > 0 && { rerenderReads: [...reads.values()] }),
		// A row's text has no record to update in place, so a refresh redraws the arm.
		...((readsRow || readsSettled) && { rerendersOnRefresh: true as const }),
	};
}

// A nested record's own parent renders once per enclosing row, so it names the outermost
// enclosing repeat's parent instead: every host-keyed record filter then moves it with its rows.
function outermostParentHostNodeId(
	input: ProtocolViewPayloadInput,
	repeat: PayloadKeyedRepeat,
): string {
	const enclosing = input.payloadArena.view.keyedRepeats.find(
		(candidate) => candidate.id === repeat.enclosingRepeatId,
	);
	return enclosing ? outermostParentHostNodeId(input, enclosing) : repeat.parentHostNodeId;
}

// `null` drops the record: an enclosing repeat that ships none has no rows to wire this in.
function enclosingRowField(
	input: ProtocolViewPayloadInput,
	repeat: PayloadKeyedRepeat,
	enclosing: RenderDataArtifact['repeats'][number] | undefined,
	emitted: ReadonlySet<string>,
): NonNullable<NonNullable<ProtocolViewPayload['keyedRepeats']>[number]['enclosingRow']> | null {
	if (!enclosing || !emitted.has(enclosing.repeatId)) return null;
	const parentHostPath =
		enclosing.rowRange && repeat.parentHostNodeId === enclosing.parentHostNodeId
			? []
			: hostPathsForChunk(input, enclosing.rowChunkId, !enclosing.rowRange).get(
					repeat.parentHostNodeId,
				);
	const inArm = parentHostPath ? undefined : rowArmParent(input, enclosing, repeat.parentHostNodeId);
	if (!parentHostPath && !inArm) return null;
	return {
		repeatId: enclosing.repeatId,
		parentHostPath: parentHostPath ?? inArm!.path,
		...(repeat.enclosingItemPath ? { itemPath: repeat.enclosingItemPath } : {}),
		...(repeat.enclosingRowCollection
			? {
					collection: {
						componentName: repeat.enclosingRowCollection.componentName,
						source: repeat.enclosingRowCollection.source,
						...(repeat.enclosingRowCollection.reads.length > 0
							? { reads: repeat.enclosingRowCollection.reads }
							: {}),
					},
				}
			: {}),
		...(inArm ? { arm: { slot: inArm.slot, arm: inArm.arm } } : {}),
	};
}

// A parent in an arm of a branch the enclosing row template flips, addressed as that arm's row events are.
function rowArmParent(
	input: ProtocolViewPayloadInput,
	enclosing: RenderDataArtifact['repeats'][number],
	hostNodeId: string,
): { readonly slot: number; readonly arm: number; readonly path: ReadonlyArray<number> } | undefined {
	const template =
		mintableRowTemplate(input, enclosing, null).rowTemplate ??
		rowChunkPlan(input, enclosing)?.rowTemplate;
	for (const [slot, branch] of (template?.branchSlots ?? []).entries()) {
		const site = renderDataOf(input).branches.find(
			(candidate) => candidate.branchSiteId === branch.branchId,
		);
		for (const [arm, chunkId] of (site?.armChunkIds ?? []).entries()) {
			const path = branchArmHostPaths(input, chunkId).get(hostNodeId)?.path;
			if (path) return { slot, arm, path };
		}
	}
	return undefined;
}

/**
 * The `@empty` arm's markup, carried only when resume can defend minting it.
 *
 * The arm was never served on a page whose list had matches at boot, so the only
 * way it can ever speak is for the client to build it - and the client has no
 * renderer, only the payload. This ships the arm chunk's markup, slot markers
 * kept, with each text or attribute slot that reads a graph node the page holds:
 * the mint fills those when it raises the arm and writes them again while it
 * shows. Any other slot (a nested construct, a child component, a value only the
 * render produces) is a part the mint cannot fill, and a half-built arm is worse
 * than none.
 *
 * A host inside the arm that an event, behavior or element handle names is
 * refused for the same reason: the mint registers nothing, so an arm carrying an
 * event would paint a dead button. Both refusals leave the served behaviour
 * exactly as it is today.
 *
 * Pay-per-use: a repeat with no `@empty` arm emits no field at all, and a static
 * arm carries its html alone.
 */
function mintableEmptyArm(
	input: ProtocolViewPayloadInput,
	render: RenderDataArtifact['repeats'][number],
): { readonly emptyArm?: MintableEmptyArm } {
	if (!render.emptyChunkId) return {};
	const chunk = renderDataOf(input).chunks.find(
		(candidate) => candidate.id === render.emptyChunkId,
	);
	if (!chunk) return {};
	const textSlots: Array<NonNullable<MintableEmptyArm['textSlots']>[number]> = [];
	const attributeSlots: Array<NonNullable<MintableEmptyArm['attributeSlots']>[number]> = [];
	for (const slot of slotsInWriteOrder(chunk)) {
		const value = mintableSlotValue(slot);
		if (!value || !('graphNodeId' in value)) return {};
		if (slot.kind === 'text') textSlots.push({ path: slot.coordinate.path, ...value });
		else if (slot.kind === 'attribute')
			attributeSlots.push({ path: slot.coordinate.path, name: slot.name, ...value });
	}
	const armHosts = new Set(chunk.hosts.map((host) => host.hostNodeId));
	const wired = [
		...input.payloadArena.view.events,
		...input.payloadArena.view.behaviors,
		...input.payloadArena.view.elementHandles,
	].some((record) => armHosts.has(record.hostNodeId));
	if (wired) return {};
	const html = chunk.statics.join('');
	return html
		? {
				emptyArm: {
					html,
					...(render.emptyAfterText ? { afterText: true as const } : {}),
					...(textSlots.length > 0 ? { textSlots } : {}),
					...(attributeSlots.length > 0 ? { attributeSlots } : {}),
				},
			}
		: {};
}

type MintableEmptyArm = NonNullable<
	NonNullable<ProtocolViewPayload['keyedRepeats']>[number]['emptyArm']
>;

/**
 * One row's markup, carried only when the mint can finish the row alone.
 *
 * A row appended to the collection after resume was never served, so the only
 * way it can exist is for the client to build it - and the client has no
 * renderer, only the payload. This ships the row chunk's finished markup, which
 * is honest for exactly two shapes: a row with NO slots, and a row whose every
 * slot - text or attribute - reads off the repeated item, off a graph node the
 * page holds, or through an expression the owning component's reader answers
 * (props and enclosing rows' items included). Anything else is a part the mint
 * cannot fill - a style object, an element handle's id, a nested construct, a
 * child component - and half a row is worse than none.
 *
 * The template is also how a row stays current: a row host carries no
 * per-instance locator, so the repeat ships no `domUpdates` for it, and a write
 * to a graph node a slot reads rebuilds each row whose slot values moved. A row
 * this refuses keeps the values it was served with.
 *
 * A third shape joins them once a row element WRAPS a child component: the
 * wrapper is this markup, and the child is named by identity in `rowComponent`,
 * which also carries the path of the marker its nodes replace. The mint that
 * builds such a row runs both halves.
 *
 * The slot markers stay in the html on purpose: they are the positions the row's
 * text occupies, and `textSlots` addresses them by the same fragment-relative
 * path the chunk records, so the mint walks to each one instead of re-parsing.
 * An attribute has no marker - its statics join around the missing value - so
 * `attributeSlots` addresses the element and names the attribute to write.
 * These are FRAGMENT-relative coordinates - `[0]` is the row root - not the
 * ROW-ROOT-relative ones `rowEvents[].hostPath` carries.
 *
 * Pay-per-use: a row this refuses emits no field at all, so its record is
 * byte-identical to what it was before this existed.
 */
type MintableRowTemplate = NonNullable<
	NonNullable<ProtocolViewPayload['keyedRepeats']>[number]['rowTemplate']
>;
type RowTemplateTextSlot = NonNullable<MintableRowTemplate['textSlots']>[number];
type RowTemplateAttributeSlot = NonNullable<MintableRowTemplate['attributeSlots']>[number];

function mintableRowTemplate(
	input: ProtocolViewPayloadInput,
	render: RenderDataArtifact['repeats'][number],
	mint: RowComponentMint | null,
): { readonly rowTemplate?: MintableRowTemplate; readonly rowComponent?: RowComponentMint } {
	const chunk = renderDataOf(input).chunks.find(
		(candidate) => candidate.id === render.rowChunkId,
	);
	if (!chunk) return {};
	// A row rendered whole from its chunk carries markup only to keep its live values current.
	if (mint?.rowChunkId) {
		const rowTemplate = rowChunkPlan(input, render)?.rowTemplate;
		return rowTemplate ? { rowTemplate } : {};
	}
	// A child component has a graph, not a template - one instance per rendered
	// row - so markup could never finish it. It is named by identity instead, in
	// `rowComponent`; markup carries only the row element that wraps it, and a row
	// that IS the component has no wrapper to carry.
	const wrappedComponentSlot = mint?.slotPath ? componentSlotAt(chunk, mint.slotPath) : undefined;
	if (
		chunk.slots.some((slot) => slot.kind === 'child-component' && slot !== wrappedComponentSlot)
	)
		return {};
	const textSlots: Array<RowTemplateTextSlot> = [];
	const attributeSlots: Array<RowTemplateAttributeSlot> = [];
	// An expression slot is answered by the owning component's reader, the wrapper of a component row's included.
	const semanticRepeat = input.semanticGraph?.keyedRepeats.find(
		(candidate) => candidate.id === render.repeatId,
	);
	const expressionScope =
		(!mint || mint.slotPath) && chunk.componentName && input.semanticGraph && semanticRepeat
			? {
					graph: input.semanticGraph,
					componentName: chunk.componentName,
					rowNames: new Set(rowBoundNames(semanticRepeat)),
				}
			: undefined;
	const slotValue = (slot: SemanticMarkupSlot) =>
		mintableSlotValue(slot) ??
		(expressionScope
			? expressionSlotValue(
					slot,
					expressionScope.graph,
					expressionScope.componentName,
					expressionScope.rowNames,
				)
			: null);
	const branchSlots: Array<RowTemplateBranchSlot> = [];
	const servedOnlyRows = (slot: SemanticMarkupSlot): boolean =>
		slot.kind === 'repeat' &&
		!nestedRepeatMints(input, render, slot.repeatId) &&
		servedOnlyNestedRepeat(input, chunk, semanticRepeat, slot.repeatId);
	// A patch writes a whole run of text. A component row is only ever patched, and a row with a field must be.
	const patchesText =
		wrappedComponentSlot !== undefined ||
		(!!input.semanticGraph &&
			rowHoldsUserState(input.semanticGraph, render.rowChunkId) &&
			!chunk.slots.some(servedOnlyRows));
	const textRuns = new Map<SemanticTextRun, ProtocolRowTemplateSlotValue>();
	const reach = rowReachInput(input);
	const wholeTextOf = (slot: SemanticMarkupSlot): SemanticTextRun | undefined => {
		if (!patchesText || !expressionScope || !semanticRepeat || slot.kind !== 'text')
			return undefined;
		const graph = expressionScope.graph;
		const run = textRunOf(graph, chunk, slot);
		if (!run || (run.nodes < 2 && !run.beside) || !textRunIsPlaced(reach, run, !mint)) return undefined;
		if (textRuns.has(run)) return run;
		const value =
			run.nodes === 1 ? slotValue(slot) : textRunValue(graph, chunk, semanticRepeat, run);
		if (!value || rowValueDecidedBy(graph, semanticRepeat, value)?.length === 0) return undefined;
		textRuns.set(run, value);
		return run;
	};
	let holdsServedOnlyRows = false;
	for (const slot of slotsInWriteOrder(chunk)) {
		if (slot === wrappedComponentSlot) continue;
		if (slot.kind === 'repeat' && nestedRepeatMints(input, render, slot.repeatId)) continue;
		if (servedOnlyRows(slot)) {
			holdsServedOnlyRows = true;
			continue;
		}
		if (slot.kind === 'branch' && !mint) {
			const branch = rowBranchSlot(input, render, chunk, slot, slotValue);
			if (!branch) return {};
			branchSlots.push(branch);
			continue;
		}
		// Every slot that is neither text nor an attribute is wiring the mint does
		// not do, and a value only the render can produce has no channel at all.
		if (slot.kind !== 'text' && slot.kind !== 'attribute') return {};
		const value = slotValue(slot);
		if (!value) return {};
		const fromEnd = stepsAfterNestedRows(chunk, slot.coordinate.path, slot.kind === 'text');
		if (!fromEnd) return {};
		const known = textRuns.size;
		const run = wholeTextOf(slot);
		if (run) {
			const steps = run.beside ? [...fromEnd, run.path.length] : fromEnd;
			if (textRuns.size > known)
				textSlots.push({
					path: [...run.path, run.beside?.index ?? 0],
					...(steps.length > 0 ? { fromEnd: steps } : {}),
					...textRuns.get(run)!,
				});
			continue;
		}
		const at = { path: slot.coordinate.path, ...(fromEnd.length > 0 ? { fromEnd } : {}) };
		if (slot.kind === 'text') textSlots.push({ ...at, ...value });
		else attributeSlots.push({ ...at, name: slot.name, ...value });
	}
	// Only a patch keeps rows the server alone rendered, and only attribute writes and item text never fall back to a rebuild.
	if (
		holdsServedOnlyRows &&
		(branchSlots.length > 0 || textSlots.some((slot) => !('itemPath' in slot)))
	)
		return {};
	const html = markupWithTextRuns(chunk, [...textRuns.keys()]);
	if (!html) return {};
	const readsExpressions = [
		...textSlots,
		...attributeSlots,
		...branchSlots,
		...branchSlots.flatMap((branch) =>
			branch.arms.flatMap((arm) => [...(arm.textSlots ?? []), ...(arm.attributeSlots ?? [])]),
		),
	].some((slot) => 'source' in slot);
	const placed = <S extends { readonly path: ReadonlyArray<number> }>(slots: ReadonlyArray<S>): S[] =>
		slots.map((slot) => ({ ...slot, path: pathWithTextRuns(slot.path, [...textRuns.keys()]) }));
	const parts = rowTemplateParts(input, render, textSlots);
	return {
		...(mint?.slotPath && textRuns.size > 0
			? { rowComponent: { ...mint, slotPath: pathWithTextRuns(mint.slotPath, [...textRuns.keys()]) } }
			: {}),
		rowTemplate: {
			html,
			...(readsExpressions ? { componentName: chunk.componentName! } : {}),
			...(textSlots.length > 0 ? { textSlots: placed(textSlots) } : {}),
			...(attributeSlots.length > 0 ? { attributeSlots: placed(attributeSlots) } : {}),
			...(branchSlots.length > 0 ? { branchSlots: placed(branchSlots) } : {}),
			...(parts && textSlots.length + attributeSlots.length > 0 ? { parts } : {}),
		},
	};
}

// Elements whose text the row record writes: a page update for one would overwrite it in the last served row.
function wholeTextHostIds(
	input: ProtocolViewPayloadInput,
	keyedRepeats: ReturnType<typeof resumableKeyedRepeats>,
): ReadonlySet<string> {
	const runs = input.semanticGraph?.markup.rowTextRuns ?? {};
	return new Set(
		keyedRepeats.flatMap((repeat) => {
			const chunkId = `repeat:${repeat.id}:row`;
			const slots = 'rowTemplate' in repeat ? (repeat.rowTemplate?.textSlots ?? []) : [];
			const sources = new Set(slots.flatMap((slot) => ('source' in slot ? [slot.source] : [])));
			const gaps = slots.some(isTextBesideNodes);
			const paths = (runs[chunkId] ?? []).flatMap((run) =>
				(run.beside ? gaps : run.nodes > 1 && sources.has(run.source)) ? [run.path.join()] : [],
			);
			if (paths.length === 0) return [];
			const chunk = renderDataOf(input).chunks.find((candidate) => candidate.id === chunkId);
			return (chunk?.hosts ?? []).flatMap((host) =>
				paths.includes(host.coordinate.path.join()) ? [host.hostNodeId] : [],
			);
		}),
	);
}

type RowTemplateBranchSlot = NonNullable<MintableRowTemplate['branchSlots']>[number];
type RowTemplateArm = RowTemplateBranchSlot['arms'][number];

// An arm holding more than elements, text, attributes and events is wiring a row cannot redo on a flip, so it refuses.
function rowBranchSlot(
	input: ProtocolViewPayloadInput,
	render: RenderDataArtifact['repeats'][number],
	rowChunk: SemanticMarkupChunk,
	slot: Extract<SemanticMarkupSlot, { readonly kind: 'branch' }>,
	slotValue: (slot: SemanticMarkupSlot) => ProtocolRowTemplateSlotValue | null,
): RowTemplateBranchSlot | null {
	const branch = renderDataOf(input).branches.find(
		(candidate) => candidate.branchSiteId === slot.branchSiteId,
	);
	if (!branch || branch.update !== 'range' || branch.asyncBoundaryId) return null;
	if (branch.kind === 'switch' && !branch.armTests) return null;
	const test = branchTestValue(input, branch, branchTestSlot(branch, slot.coordinate), slotValue);
	if (!test) return null;
	const root = rowBranchIsRow(rowChunk, slot);
	const unwired = new Set([
		...input.payloadArena.view.behaviors.map((record) => record.hostNodeId),
		...input.payloadArena.view.elementHandles.map((record) => record.hostNodeId),
	]);
	const arms: RowTemplateArm[] = [];
	for (const chunkId of slot.armTemplateIds) {
		const chunk = renderDataOf(input).chunks.find((candidate) => candidate.id === chunkId);
		if (!chunk) return null;
		if (root && !armRootsOneElement(input, chunk)) return null;
		if (chunk.hosts.some((host) => unwired.has(host.hostNodeId))) return null;
		const textSlots: Array<RowTemplateTextSlot> = [];
		const attributeSlots: Array<RowTemplateAttributeSlot> = [];
		for (const armSlot of slotsInWriteOrder(chunk)) {
			if (armSlot.kind === 'repeat' && nestedRepeatMints(input, render, armSlot.repeatId, chunkId))
				continue;
			if (armSlot.kind !== 'text' && armSlot.kind !== 'attribute') return null;
			const value = slotValue(armSlot);
			if (!value) return null;
			const { path } = armSlot.coordinate,
				fromEnd = stepsAfterNestedRows(chunk, path, armSlot.kind === 'text'),
				at = { path, ...(fromEnd?.length ? { fromEnd } : {}) };
			if (armSlot.kind === 'text') textSlots.push({ ...at, ...value });
			else attributeSlots.push({ ...at, name: armSlot.name, ...value });
		}
		arms.push({
			html: chunk.statics.join(''),
			...(textSlots.length > 0 ? { textSlots } : {}),
			...(attributeSlots.length > 0 ? { attributeSlots } : {}),
		});
	}
	return {
		path: slot.coordinate.path,
		branchId: slot.branchSiteId,
		...(branch.armTests ? { armTests: branch.armTests } : {}),
		arms,
		...test,
	};
}

// What a branch's test reads, answered like a row slot when the test reads the row's item.
function branchTestValue(
	input: ProtocolViewPayloadInput,
	branch: RenderDataArtifact['branches'][number],
	test: SemanticMarkupSlot,
	slotValue: (slot: SemanticMarkupSlot) => ProtocolRowTemplateSlotValue | null,
): ProtocolRowTemplateSlotValue | null {
	return branch.testReads.length === 1
		? {
				graphNodeId: branch.testReads[0]!.graphNodeId,
				graphPath: browserTestReads(input, branch.testReads)[0]!.path,
			}
		: slotValue(test);
}

// A branch's test, read as a text slot at the branch's place.
function branchTestSlot(
	branch: RenderDataArtifact['branches'][number],
	coordinate: SemanticMarkupSlot['coordinate'],
): SemanticMarkupSlot {
	return {
		kind: 'text',
		residue: { kind: 'authored-expression', source: branch.armIndexSource ?? branch.testSource },
		coordinate,
	} as SemanticMarkupSlot;
}

// The branch is everything the row renders, so the arm it shows is the row itself.
function rowBranchIsRow(chunk: SemanticMarkupChunk, slot: SemanticMarkupSlot): boolean {
	return (
		chunk.slots.length === 1 &&
		chunk.slots[0] === slot &&
		chunk.statics.every((text) => text.replace(/<!--markless-slot:\d+-->/g, '').trim() === '')
	);
}

// An arm that is a whole row renders exactly one element, with nothing but blank text beside it.
function armRootsOneElement(input: ProtocolViewPayloadInput, chunk: SemanticMarkupChunk): boolean {
	const roots = chunk.hosts.filter((host) => host.coordinate.path.length === 1);
	const root = roots[0]?.coordinate.path[0];
	const first = input.semanticGraph?.markup.topLevelNodes?.[chunk.id]?.[0];
	const afterBlankText = root === 1 && typeof first === 'object' && first.text.trim() === '';
	return (
		roots.length === 1 &&
		(root === 0 || afterBlankText) &&
		chunk.hosts.every((host) => host.coordinate.path[0] === root) &&
		chunk.slots.every((slot) => slot.coordinate.path[0] === root)
	);
}

// What a live row of several parts is patched by: an element by its place in the markup, and text showing a value by its pieces, a number naming the text slot.
function rowTemplateParts(
	input: ProtocolViewPayloadInput,
	render: RenderDataArtifact['repeats'][number],
	textSlots: ReadonlyArray<RowTemplateTextSlot>,
): NonNullable<MintableRowTemplate['parts']> | undefined {
	const nodes = input.semanticGraph?.markup.topLevelNodes?.[render.rowChunkId];
	if (!render.rowRange || !nodes || nodes.includes('other')) return undefined;
	// Building the row again loses nothing of the reader's.
	if (!rowHoldsUserState(input.semanticGraph!, render.rowChunkId)) return undefined;
	const parts: Array<number | Array<string | number>> = [];
	let text: Array<string | number> = [];
	const endText = () => {
		if (text.some((piece) => typeof piece === 'number')) parts.push(text);
		text = [];
	};
	for (const [index, node] of nodes.entries()) {
		if (node === 'element') {
			endText();
			parts.push(index);
		} else if (typeof node === 'object') text.push(node.text);
		else text.push(textSlots.findIndex(({ path }) => path.length === 1 && path[0] === index));
	}
	endText();
	return parts;
}

// A nested repeat in a minted row builds its own rows once the row is wired, so the row
// needs only the repeat's marker - when the nested record ships and can mint every row.
function nestedRepeatMints(
	input: ProtocolViewPayloadInput,
	enclosing: RenderDataArtifact['repeats'][number],
	repeatId: string,
	armChunkId?: string,
): boolean {
	const nested = input.payloadArena.view.keyedRepeats.find(
		(candidate) =>
			candidate.id === repeatId && candidate.enclosingRepeatId === enclosing.repeatId,
	);
	const render = renderDataOf(input).repeats.find((candidate) => candidate.repeatId === repeatId);
	if (
		!nested ||
		!render ||
		rowsUnplaced(render) ||
		!rowRootsOneElement(input, render)
	)
		return false;
	const parents = armChunkId
		? branchArmHostPaths(input, armChunkId)
		: hostPathsForChunk(input, enclosing.rowChunkId, true);
	if (!parents.has(nested.parentHostNodeId)) return false;
	if (render.emptyChunkId && !mintableEmptyArm(input, render).emptyArm) return false;
	if (rowComponentMint(input, render)) return true;
	const template = mintableRowTemplate(input, render, null).rowTemplate;
	return template !== undefined;
}

// A list the browser never adds rows to only patches them, so rows inside them that only the server renders stay as served.
function servedOnlyNestedRepeat(
	input: ProtocolViewPayloadInput,
	chunk: SemanticMarkupChunk,
	enclosing: SemanticKeyedRepeat | undefined,
	repeatId: string,
): boolean {
	const graph = input.semanticGraph;
	const nested = graph?.keyedRepeats.find((candidate) => candidate.id === repeatId);
	if (
		!graph ||
		!chunk.componentName ||
		!enclosing?.collectionGraphNodeId ||
		!nested ||
		nested.collectionGraphNodeId ||
		nested.enclosingItemPath ||
		input.payloadArena.view.keyedRepeats.some((candidate) => candidate.id === repeatId)
	)
		return false;
	return constantInBrowser(graph, chunk.componentName, enclosing.collectionGraphNodeId);
}

/**
 * Rows the browser can never add, remove, reorder or rewrite: the collection and
 * every value a row shows depend only on computeds over a page root's props,
 * which the router renders once and never changes in place. Such a repeat ships
 * no row markup, so a page whose lists are all like this loads no row-building
 * code. Anything else a row reads, or a row that only a render can build, keeps
 * the general record.
 */
function fixedRows(
	input: ProtocolViewPayloadInput,
	repeat: PayloadKeyedRepeat,
	render: RenderDataArtifact['repeats'][number],
): boolean {
	const graph = input.semanticGraph;
	const root = renderDataOf(input).root?.componentName;
	// Ranged rows hold a list only when nothing can change either.
	if (render.rowRange && graph?.keyedRepeats.some((each) => each.enclosingRepeatId === repeat.id)) return true;
	if (input.source?.routeRoot !== true || !graph || graph.pageQueryInPlace || !root || repeat.enclosingRepeatId)
		return false;
	const semantic = graph.keyedRepeats.find((candidate) => candidate.id === repeat.id);
	const chunk = renderDataOf(input).chunks.find(
		(candidate) => candidate.id === render.rowChunkId,
	);
	if (!semantic || chunk?.componentName !== root || semantic.indexKey) return false;
	if (rowComponentMint(input, render) || branchArmField(input, repeat).branchArm) return false;
	const template = mintableRowTemplate(input, render, null).rowTemplate;
	if (!template || template.componentName || template.branchSlots) return false;
	const slots = [...(template.textSlots ?? []), ...(template.attributeSlots ?? [])];
	if (slots.some((slot) => !('itemPath' in slot))) return false;
	return invariantInBrowser(graph, root, repeat.collectionGraphNodeId);
}

function invariantInBrowser(
	graph: NonNullable<ProtocolViewPayloadInput['semanticGraph']>,
	root: string,
	graphNodeId: string,
	seen = new Set<string>(),
): boolean {
	if (seen.has(graphNodeId)) return true;
	seen.add(graphNodeId);
	const binding = graph.graphBindings.find(
		(candidate) => candidate.id === graphNodeId && (candidate.componentName ?? root) === root,
	);
	if (!binding || binding.sharedDefinitionId !== undefined) return false;
	if (binding.kind === 'prop') return graph.pageQueryInPlace !== true;
	if (binding.kind !== 'computed' || binding.storage) return false;
	// An async value is asked again in the browser (a return re-ask, a reset), so its rows can change.
	if (binding.async || binding.asyncCapable) return false;
	return (binding.dependencies ?? []).every((dependency) =>
		invariantInBrowser(graph, root, dependency.graphNodeId, seen),
	);
}

// A collection no graph node holds never changes after load, so its rows are never built again.
function liveRowComponentMint(
	input: ProtocolViewPayloadInput,
	repeat: PayloadKeyedRepeat,
	render: RenderDataArtifact['repeats'][number],
): RowComponentMint | null {
	return repeat.collectionGraphNodeId ? rowComponentMint(input, render) : null;
}

// A refusal emits no field at all, so the record stays byte-identical.
function mintableRowComponent(rowComponent: RowComponentMint | null): {
	readonly rowComponent?: RowComponentMint;
} {
	return rowComponent ? { rowComponent } : {};
}

// The values a row hands its components that page state changes too; one whose reads cannot be named is left out, and refused.
function rowPropSlots(
	input: ProtocolViewPayloadInput,
	repeatId: string,
	rowChunkId: string,
	componentName: string,
	rowTemplate: MintableRowTemplate | undefined,
): { readonly rowTemplate?: MintableRowTemplate } {
	const graph = input.semanticGraph;
	if (!graph) return {};
	const slots = new Map(
		[
			...rowFollowedProps(graph, repeatId).map(({ prop: { source }, reads }) => ({ source, reads })),
			...rowFollowedTextOf(input, graph, repeatId, rowChunkId),
		].flatMap(({ source, reads }) => (reads ? [[source, { source, reads }] as const] : [])),
	);
	return slots.size > 0
		? { rowTemplate: { html: '', ...rowTemplate, componentName, propSlots: [...slots.values()] } }
		: {};
}

function rowFollowedTextOf(input: ProtocolViewPayloadInput, graph: SemanticGraphArtifact, repeatId: string, rowChunkId: string) {
	return rowFollowedText(
		{ chunks: renderDataOf(input).chunks, ...payloadRecordHosts(input.payloadArena.view) },
		graph,
		repeatId,
		rowChunkId,
	);
}

function rowReachInput(input: ProtocolViewPayloadInput) {
	return {
		chunks: renderDataOf(input).chunks,
		componentEdges: input.semanticGraph?.componentEdges ?? [],
		...(input.source?.importedModuleInterfaces
			? { importedModuleInterfaces: input.source.importedModuleInterfaces }
			: {}),
	};
}

// The row template and the row component are two halves of one decision, so both
// read the same answer rather than each deciding what the row is.
function rowComponentMint(
	input: ProtocolViewPayloadInput,
	render: RenderDataArtifact['repeats'][number],
): RowComponentMint | null {
	const rowMintInput = {
		...payloadRecordHosts(input.payloadArena.view),
		...(input.semanticGraph ? { semanticGraph: input.semanticGraph } : {}),
		...rowReachInput(input),
		componentNames: (input.semanticGraph?.components ?? []).map((component) => component.name),
		rowChunkId: render.rowChunkId,
		rowElementCount: render.rowElementCount,
	};
	const semanticRepeat = input.semanticGraph?.keyedRepeats.find(
		(candidate) => candidate.id === render.repeatId,
	);
	const componentRow = resolveRowComponentMint({
		...rowMintInput,
		itemName: render.itemName,
		...(semanticRepeat?.indexName ? { indexName: semanticRepeat.indexName } : {}),
	});
	const swapsContent = (owner: string) =>
		semanticRepeat?.rowHolds &&
		(rowFollowedProps(input.semanticGraph!, semanticRepeat.id).length > 0 ||
			rowsCanChange(semanticRepeat, owner, input.semanticGraph!, input.source?.changingProps))
			? { swapsContent: true as const }
			: {};
	if (componentRow) return { ...componentRow, ...swapsContent(componentRow.componentName) };
	// A rebuilt row loses its elements, so a row a template can patch in place never takes the chunk mint.
	if (mintableRowTemplate(input, render, null).rowTemplate) return null;
	const plan = rowChunkPlan(input, render);
	return (
		plan && {
			componentName: plan.componentName,
			rowChunkId: plan.rowChunkId,
			...swapsContent(plan.componentName),
		}
	);
}

// The row names a component row shows where no patch reaches: a wrapper's own text and attributes are patched, a whole-chunk row's as its plan says.
function componentRowRedrawnFor(
	input: ProtocolViewPayloadInput,
	render: RenderDataArtifact['repeats'][number],
	rowComponent: RowComponentMint,
): ReadonlySet<string> {
	if (rowComponent.rowChunkId) return rowChunkPlan(input, render)?.redrawnFor ?? new Set();
	const graph = input.semanticGraph;
	const chunks = renderDataOf(input).chunks;
	const chunk = chunks.find((candidate) => candidate.id === render.rowChunkId);
	if (!graph || !chunk) return new Set();
	return rowReadsBesidePatches(
		{ chunks, semanticGraph: graph },
		chunk.id,
		changingPlaceNames(graph, render.repeatId),
		new Set(chunk.slots.filter((slot) => slot.kind === 'text' || slot.kind === 'attribute')),
	);
}

function changingPlaceNames(graph: SemanticGraphArtifact, repeatId: string): ReadonlySet<string> {
	const repeat = graph.keyedRepeats.find((candidate) => candidate.id === repeatId);
	if (!repeat || rowsDecidedBy(repeat, graph)?.length === 0) return new Set();
	const { indexName, outer } = rowPlaceNames(graph, repeat);
	return new Set([...(indexName ? [indexName] : []), ...outer]);
}

// Nothing adds a row to a constant list, but its rows may still show values the page changes.
function servedRowTemplate(
	input: ProtocolViewPayloadInput,
	repeat: PayloadKeyedRepeat,
	render: RenderDataArtifact['repeats'][number],
): { readonly rowTemplate?: MintableRowTemplate } {
	const graph = input.semanticGraph;
	const semantic = graph?.keyedRepeats.find((candidate) => candidate.id === render.repeatId);
	if (!graph || !semantic || !repeat.collectionGraphNodeId) return {};
	if (rowsDecidedBy(semantic, graph)?.length !== 0) return {};
	const rowTemplate = rowChunkPlan(input, render, true)?.rowTemplate;
	return rowTemplate ? { rowTemplate } : {};
}

function rowChunkPlan(
	input: ProtocolViewPayloadInput,
	render: RenderDataArtifact['repeats'][number],
	servedRowsOnly?: true,
): RowChunkPlan | null {
	const graph = input.semanticGraph;
	const semanticRepeat = graph?.keyedRepeats.find((candidate) => candidate.id === render.repeatId);
	const chunk = renderDataOf(input).chunks.find((candidate) => candidate.id === render.rowChunkId);
	const branches = renderDataOf(input).branches;
	if (!graph || !chunk?.componentName) return null;
	const rowNames = semanticRepeat ? rowBoundNames(semanticRepeat) : [render.itemName];
	const slotValue = (slot: SemanticMarkupSlot) =>
		mintableSlotValue(slot) ??
		expressionSlotValue(slot, graph, chunk.componentName, new Set(rowNames));
	const rowsDeciding = semanticRepeat ? rowsDecidedBy(semanticRepeat, graph) : null;
	const plan = planRowChunk({
		...payloadRecordHosts(input.payloadArena.view),
		itemPicks: (slot) => {
			const site = graph.branchSites.find((candidate) => candidate.id === slot.branchSiteId);
			return (
				!!site &&
				!!semanticRepeat &&
				rowsDeciding?.length !== 0 &&
				readsChangingItem(site.armIndexSource ?? site.testSource, semanticRepeat)
			);
		},
		propsDecideRows: rowsDeciding !== null,
		placeNames: changingPlaceNames(graph, render.repeatId),
		semanticGraph: graph,
		chunks: renderDataOf(input).chunks,
		branches,
		componentEdges: graph.componentEdges,
		componentNames: graph.components.map((component) => component.name),
		...(input.source?.importedModuleInterfaces
			? { importedModuleInterfaces: input.source.importedModuleInterfaces }
			: {}),
		...(input.source?.routeRoot === true && renderDataOf(input).root
			? { pageComponentName: renderDataOf(input).root!.componentName }
			: {}),
		rowChunkId: render.rowChunkId,
		rowNames,
		...(servedRowsOnly ? { servedRowsOnly } : {}),
		nestedListMints: (repeatId, armChunkId) =>
			nestedRepeatMints(input, render, repeatId, armChunkId),
		plainBranch: (slot) => rowBranchSlot(input, render, chunk, slot, slotValue),
		branchTest: (slot) => {
			const branch = branches.find((candidate) => candidate.branchSiteId === slot.branchSiteId);
			return branch
				? branchTestValue(input, branch, branchTestSlot(branch, slot.coordinate), slotValue)
				: null;
		},
	});
	// Nothing ever adds a row to a constant list, so only an arm its rows draw again needs the plan.
	return rowsDeciding?.length === 0 &&
		!servedRowsOnly &&
		!drawsRowArms(plan ?? {}) &&
		rowFollowedProps(graph, render.repeatId).length === 0 &&
		rowFollowedTextOf(input, graph, render.repeatId, render.rowChunkId).length === 0
		? null
		: plan;
}

function hostIdsOfChunk(input: ProtocolViewPayloadInput, chunkId: string): ReadonlySet<string> {
	return new Set(
		renderDataOf(input)
			.chunks.find((candidate) => candidate.id === chunkId)
			?.hosts.map((host) => host.hostNodeId),
	);
}

function componentSlotAt(
	chunk: SemanticMarkupChunk,
	slotPath: ReadonlyArray<number>,
): SemanticMarkupSlot | undefined {
	return chunk.slots.find(
		(slot) =>
			slot.kind === 'child-component' &&
			slot.coordinate.path.length === slotPath.length &&
			slot.coordinate.path.every((step, at) => step === slotPath[at]),
	);
}

function boundaryUpdateSymbols(input: ProtocolViewPayloadInput): ReadonlyMap<string, string> {
	// Parts-based (tier 3) and component-executing (tier 4) update modules
	// share the async-boundary-update wiring: either one settles the range.
	return new Map(
		input.symbolResolver.symbols.flatMap((symbol) =>
			symbol.kind === 'async-boundary-update'
				? [[symbol.boundaryId, symbol.id] as const]
				: [],
		),
	);
}

// Hosts inside a boundary's arms: their records nest under the
// boundary in arm-relative coordinates instead of riding the flat streams.
function boundaryArmHostIds(input: ProtocolViewPayloadInput): ReadonlySet<string> {
	return new Set(
		input.payloadArena.view.asyncBoundaries.flatMap((boundary) =>
			boundary.armRecords.flatMap((set) => set.locators.map((locator) => locator.hostNodeId)),
		),
	);
}

// Attaches lazy symbol IDs to a planned arm record set (the flat-stream
// wiring, applied inside the boundary's coordinate space). Hosts owned by an
// arm-scoped flip site leave the boundary's sets — their records nest under
// the flip record and re-register on every flip (D1 tier 3 inside arms).
function wiredArmRecordSet(
	input: ProtocolViewPayloadInput,
	set: ProtocolViewPayloadInput['payloadArena']['view']['asyncBoundaries'][number]['armRecords'][number],
	boundaryId: string,
	arm: number,
	keyedRepeats: ReturnType<typeof resumableKeyedRepeats>,
): ProtocolViewArmRecordSet {
	// A host in a row a keyed repeat record wires is the row's to register, with its row's locals.
	const flipHostIds = new Set([
		...armScopedBranchHostIds(input, boundaryId),
		...renderDataOf(input).repeats.flatMap((repeat) =>
			keyedRepeats.some((record) => record.id === repeat.repeatId)
				? hostIdsForChunkTree(input, repeat.rowChunkId)
				: [],
		),
	]);
	const boundEventSymbols = boundEventSymbolIds(input);
	const eventSymbols = new Map<string, string[]>();
	for (const symbol of input.symbolResolver.symbols) {
		if (symbol.kind !== 'event-handler') continue;
		const key = `${symbol.hostNodeId}:${symbol.eventName}`;
		const symbols = eventSymbols.get(key) ?? [];
		symbols[symbol.order] = boundEventSymbols.get(symbol.id) ?? symbol.id;
		eventSymbols.set(key, symbols);
	}
	const branches = bindArmBranchEventSymbols(
		input,
		armScopedBranchRecords(input, boundaryId, arm),
	);
	return {
		locators: set.locators.filter((locator) => !flipHostIds.has(locator.hostNodeId)),
		events: oneRecordPerEvent(set.events)
			.filter((event) => !flipHostIds.has(event.hostNodeId))
			.map((event) => ({
				hostNodeId: event.hostNodeId,
				eventName: event.eventName,
				syncPolicy: event.syncPolicy,
				symbolIds: eventSymbols.get(`${event.hostNodeId}:${event.eventName}`) ?? [],
				...submitEventFacts(input, event),
			})),
		behaviors: withBehaviorSymbols(
			input,
			set.behaviors.filter((behavior) => !flipHostIds.has(behavior.hostNodeId)),
		),
		elementHandles: set.elementHandles.filter((handle) => !flipHostIds.has(handle.hostNodeId)),
		...(branches ? { branches } : {}),
	};
}

// An arm that holds a component renders whole, so its page records stay in the flat streams that render emits.
function armHostIds(input: ProtocolViewPayloadInput): ReadonlySet<string> {
	const escalatingIds = escalatingBranchIds(input);
	return new Set(
		renderDataOf(input).branches.flatMap((branch) =>
			escalatingIds.has(branch.branchSiteId) || branch.update === 'boundary'
				? []
				: branch.armChunkIds.flatMap((chunkId) => [
						...branchArmHostPaths(input, chunkId).keys(),
					]),
		),
	);
}

// Arm records address the child components a flip rebuilds too: their hosts
// exist only while the arm is taken, so no page-absolute locator can name them.
function branchArmHostPaths(
	input: ProtocolViewPayloadInput,
	chunkId: string,
): ReadonlyMap<string, ArmHostPlacement & { readonly path: ReadonlyArray<number> }> {
	return addressedOnly(
		armHostPaths(
			renderDataOf(input),
			input.semanticGraph,
			chunkId,
			input.source?.importedModuleInterfaces,
		),
	);
}

// A host no address can name carries no record; the build refuses it with its own diagnostic.
function addressedOnly<Placement extends { readonly path: ReadonlyArray<number> | null }>(
	placements: ReadonlyMap<string, Placement>,
): ReadonlyMap<string, Placement & { readonly path: ReadonlyArray<number> }> {
	return new Map(
		[...placements].filter(
			(entry): entry is [string, Placement & { readonly path: ReadonlyArray<number> }] =>
				entry[1].path !== null,
		),
	);
}

// Does one item of this repeat render one root element? Either the row chunk
// owns element hosts, or the row's root IS a child component, whose own chunk
// owns them. A row that renders neither (text only) is left out: the reconcile
// addresses rows as the parent's child ELEMENTS, so a row with no element of
// its own has nothing to move.
function rowRootsOneElement(
	input: ProtocolViewPayloadInput,
	render: { readonly rowElementCount: number; readonly rowChunkId: string },
): boolean {
	const chunk = renderDataOf(input).chunks.find(
		(candidate) => candidate.id === render.rowChunkId,
	);
	if (render.rowElementCount > 0) return chunk !== undefined && armRootsOneElement(input, chunk);
	if ((chunk?.slots ?? []).some((slot) => slot.kind === 'child-component')) return true;
	// A row that is one @if or @switch is the one element its shown arm renders.
	const slot = chunk?.slots[0];
	const branch = renderDataOf(input).branches.find(
		(candidate) => slot?.kind === 'branch' && candidate.branchSiteId === slot.branchSiteId,
	);
	const alwaysShowsAnArm =
		branch?.kind === 'switch'
			? branch.armTests?.includes(null) === true
			: (branch?.armChunkIds.length ?? 0) >= 2;
	return (
		slot?.kind === 'branch' &&
		alwaysShowsAnArm &&
		rowBranchIsRow(chunk!, slot) &&
		slot.armTemplateIds.every((chunkId) => {
			const arm = renderDataOf(input).chunks.find((candidate) => candidate.id === chunkId);
			return arm !== undefined && armRootsOneElement(input, arm);
		})
	);
}

function hostPathsForChunk(
	input: ProtocolViewPayloadInput,
	chunkId: string,
	relativeToRoot = false,
): ReadonlyMap<string, ReadonlyArray<number>> {
	const chunk = renderDataOf(input).chunks.find((candidate) => candidate.id === chunkId);
	if (!chunk) return new Map();
	// Render data folds unaddressed elements into counts, so siblings are counted from the full markup.
	const chunks = input.semanticGraph?.markup.chunks ?? [];
	const branchSites = input.semanticGraph?.branchSites ?? [];
	return new Map(
		chunk.hosts.flatMap((host) => {
			const address = elementAddress({
				chunks,
				branchSites,
				...(input.semanticGraph && input.source?.importedModuleInterfaces
					? {
							componentEdges: input.semanticGraph.componentEdges,
							importedModuleInterfaces: input.source.importedModuleInterfaces,
						}
					: {}),
				chunkId,
				path: host.coordinate.path,
			});
			if (!address) return [];
			return [
				[
					host.hostNodeId,
					relativeToRoot && address[0] === 0 ? address.slice(1) : address,
				] as const,
			];
		}),
	);
}

function eventSymbolsForHost(
	input: ProtocolViewPayloadInput,
	hostNodeId: string,
	eventName: string,
): ReadonlyArray<string> {
	return input.symbolResolver.symbols
		.filter(
			(symbol): symbol is Extract<PlannedSymbol, { kind: 'event-handler' }> =>
				symbol.kind === 'event-handler' &&
				symbol.hostNodeId === hostNodeId &&
				symbol.eventName === eventName,
		)
		.sort((left, right) => left.order - right.order)
		.map((symbol) => symbol.id);
}

function armScopedBranchHostIds(
	input: ProtocolViewPayloadInput,
	boundaryId: string,
): ReadonlySet<string> {
	// A branch holding a component carries no records of its own; what its arm shows is the boundary's, even nested in a flip site.
	const branches = renderDataOf(input).branches.filter(
		(branch) => branch.asyncBoundaryId === boundaryId,
	);
	const escalating = new Set(
		branches.filter((branch) => branch.update === 'boundary').map((branch) => branch.branchSiteId),
	);
	return new Set(
		branches
			.filter((branch) => branch.update === 'range')
			.flatMap((branch) =>
				branch.armChunkIds.flatMap((chunkId) => hostIdsForChunkTree(input, chunkId, escalating)),
			),
	);
}

function hostIdsForChunkTree(
	input: ProtocolViewPayloadInput,
	chunkId: string,
	skippedBranchIds?: ReadonlySet<string>,
): ReadonlyArray<string> {
	const chunks = renderDataOf(input).chunks;
	return chunkIdsForChunkTree(input, chunkId, new Set(), true, skippedBranchIds).flatMap(
		(id) => chunks.find((candidate) => candidate.id === id)?.hosts.map((host) => host.hostNodeId) ?? [],
	);
}

// `nested` false stops at the lists and @try blocks inside, which keep their own records.
function chunkIdsForChunkTree(
	input: ProtocolViewPayloadInput,
	chunkId: string,
	seen = new Set<string>(),
	nested = true,
	skippedBranchIds?: ReadonlySet<string>,
): ReadonlyArray<string> {
	if (seen.has(chunkId)) return [];
	seen.add(chunkId);
	const chunk = renderDataOf(input).chunks.find((candidate) => candidate.id === chunkId);
	if (!chunk) return [];
	const childChunkIds = chunk.slots.flatMap((slot) => {
		if (slot.kind === 'branch')
			return skippedBranchIds?.has(slot.branchSiteId) ? [] : slot.armTemplateIds;
		if (slot.kind === 'dynamic-host') return [slot.childChunkId];
		if (!nested) return [];
		if (slot.kind === 'repeat')
			return [slot.rowTemplateId, ...(slot.emptyTemplateId ? [slot.emptyTemplateId] : [])];
		if (slot.kind === 'async')
			return [
				slot.armTemplateIds.try,
				...(slot.armTemplateIds.pending ? [slot.armTemplateIds.pending] : []),
				...(slot.armTemplateIds.catch ? [slot.armTemplateIds.catch] : []),
			];
		return [];
	});
	return [
		chunkId,
		...childChunkIds.flatMap((id) =>
			chunkIdsForChunkTree(input, id, seen, nested, skippedBranchIds),
		),
	];
}

function armScopedBranchRecords(
	input: ProtocolViewPayloadInput,
	boundaryId: string,
	arm: number,
): ReadonlyArray<NonNullable<ProtocolViewArmRecordSet['branches']>[number]> | undefined {
	const branches = renderDataOf(input).branches.filter(
		(branch) =>
			branch.asyncBoundaryId === boundaryId && branch.asyncBoundaryArm === arm && branch.update !== 'row-arm',
	);
	if (branches.length === 0) return undefined;
	const branchSymbols = new Map(
		input.symbolResolver.symbols.flatMap((symbol) =>
			symbol.kind === 'branch-update' ? [[symbol.branchSiteId, symbol] as const] : [],
		),
	);
	const escalating = escalatingBranchIds(input);
	return branches.map((branch, rank) =>
		branch.update === 'boundary'
			? {
					id: branch.branchSiteId,
					testReads: browserTestReads(input, branchSymbols.get(branch.branchSiteId)?.testReads),
					// A component in the arm runs, so the flip renders its own range from the page.
					...(escalating.has(branch.branchSiteId) && {
						symbolId: branchSymbols.get(branch.branchSiteId)?.id,
						startAnchor: { strategy: 'arm-branch-comment' as const, index: rank * 2 },
						endAnchor: { strategy: 'arm-branch-comment' as const, index: rank * 2 + 1 },
						...(branch.armTests && { armTests: branch.armTests }),
						...branchArmComponentsField(input, branch.branchSiteId),
					}),
				}
			: {
					id: branch.branchSiteId,
					symbolId: branchSymbols.get(branch.branchSiteId)?.id,
					testReads: browserTestReads(input, branchSymbols.get(branch.branchSiteId)?.testReads),
					startAnchor: { strategy: 'arm-branch-comment', index: rank * 2 },
					endAnchor: { strategy: 'arm-branch-comment', index: rank * 2 + 1 },
					...branchContentReadsField(input, branch.branchSiteId),
					...branchArmSeedsField(input, branch.branchSiteId),
					...branchArmComponentsField(input, branch.branchSiteId),
					armRecords: branchArmRecords(input, branch.branchSiteId),
					...(branch.armTests ? { armTests: branch.armTests } : {}),
					...(branch.declaredEmptyArms
						? { declaredEmptyArms: branch.declaredEmptyArms }
						: {}),
				},
	);
}

// Per-arm records for gate-supported branch sites: everything the resume
// runtime must rewire when an arm flips in, addressed by arm-relative host
// paths (the keyed-repeat rowEvents convention).
// The page's lists whose parent element this arm renders, addressed from the arm.
function armRepeatParents(
	input: ProtocolViewPayloadInput,
	chunkId: string,
	hostIds: ReturnType<typeof branchArmHostPaths>,
	pageRepeats: ReturnType<typeof resumableKeyedRepeats>,
) {
	const chunk = renderDataOf(input).chunks.find((candidate) => candidate.id === chunkId);
	return (chunk?.slots ?? []).flatMap((slot) => {
		if (slot.kind !== 'repeat') return [];
		const record = pageRepeats.find((candidate) => candidate.id === slot.repeatId);
		const parent = record && !record.enclosingRow ? hostIds.get(record.parentHostNodeId) : undefined;
		return parent ? [{ repeatId: slot.repeatId, parentHostPath: parent.path }] : [];
	});
}

function branchArmRecords(input: ProtocolViewPayloadInput, branchSiteId: string) {
	const branch = renderDataOf(input).branches.find(
		(entry) => entry.branchSiteId === branchSiteId,
	);
	if (!branch) return undefined;
	const eventSymbols = new Map<string, string[]>();
	const boundEventSymbols = boundEventSymbolIds(input);
	const placedSymbolId = placedBoundSymbolIds(input.captureAnalysis);
	const domUpdateSymbols = new Map<string, string>();
	for (const symbol of input.symbolResolver.symbols) {
		if (symbol.kind === 'event-handler') {
			const key = `${symbol.hostNodeId}:${symbol.eventName}`;
			const symbols = eventSymbols.get(key) ?? [];
			symbols[symbol.order] = symbol.id;
			eventSymbols.set(key, symbols);
		}
		if (symbol.kind === 'dom-update') {
			domUpdateSymbols.set(
				`${symbol.hostNodeId}:${domUpdateTargetKey(symbol.target)}:${symbol.graphNodeId}:${symbol.source}`,
				symbol.id,
			);
		}
	}
	const pageRepeats = resumableKeyedRepeats(input);
	return branch.armChunkIds.map((chunkId) => {
		const hostIds = branchArmHostPaths(input, chunkId);
		const repeatParents = armRepeatParents(input, chunkId, hostIds, pageRepeats);
		const eventSymbolIdOn = (hostNodeId: string, symbolId: string) =>
			placedSymbolId(symbolId, hostIds.get(hostNodeId)!.componentEdgePath) ??
			boundEventSymbols.get(symbolId) ??
			symbolId;
		return {
			...(repeatParents.length > 0 ? { repeatParents } : {}),
			events: oneRecordPerEvent(input.payloadArena.view.events)
				.filter((event) => hostIds.has(event.hostNodeId))
				.map((event) => ({
					hostPath: hostIds.get(event.hostNodeId)!.path,
					eventName: event.eventName,
					syncPolicy: armChildSyncPolicy(hostIds.get(event.hostNodeId)!, event.syncPolicy),
					symbolIds: (eventSymbols.get(`${event.hostNodeId}:${event.eventName}`) ?? []).map(
						(symbolId) => eventSymbolIdOn(event.hostNodeId, symbolId),
					),
					...submitEventFacts(input, event),
				})),
			domUpdates: input.payloadArena.view.domUpdates
				.filter((domUpdate) => hostIds.has(domUpdate.hostNodeId))
				.map((domUpdate) => {
					const placement = hostIds.get(domUpdate.hostNodeId)!;
					const live = armChildRead(
						placement.props,
						domUpdate.graphNodeId,
						domUpdate.path ?? [],
					);
					const symbolId = domUpdateSymbols.get(
						`${domUpdate.hostNodeId}:${domUpdateTargetKey(domUpdate.target)}:${domUpdate.graphNodeId}:${domUpdate.source}`,
					);
					return {
						...domUpdate,
						...(live ? live : {}),
						hostPath: placement.path,
						symbolId,
					};
				}),
			behaviors: withBehaviorSymbols(
				input,
				input.payloadArena.view.behaviors.filter((behavior) =>
					hostIds.has(behavior.hostNodeId),
				),
			).map((behavior) => {
				const placement = hostIds.get(behavior.hostNodeId)!;
				return { ...armChildBehaviorInputs(placement.props, behavior), hostPath: placement.path };
			}),
			elementHandles: input.payloadArena.view.elementHandles
				.filter((handle) => hostIds.has(handle.hostNodeId))
				.map((handle) => ({
					...handle,
					hostPath: hostIds.get(handle.hostNodeId)!.path,
				})),
		};
	});
}

/**
 * One record per element and event name, whatever the plurality of handlers.
 *
 * `onClick={[a, b]}` collects two semantic events on one host, and the runtime
 * files exactly one record per element and event name - a second record would
 * replace the first and only the last handler would ever run. The symbols of
 * every entry already ride the first record's `symbolIds`, in authored order.
 */
function oneRecordPerEvent<T extends { readonly hostNodeId: string; readonly eventName: string }>(
	events: ReadonlyArray<T>,
): ReadonlyArray<T> {
	const seen = new Set<string>();
	return events.filter((event) => {
		const key = `${event.hostNodeId}:${event.eventName}`;
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}

/**
 * A spread-carried handler MERGES with the part's own rather than replacing it,
 * which is the platform's own semantics for two listeners on one element (and
 * Qwik's); React's last-writer-wins is the deliberate divergence.
 *
 * The part's own symbols stay first: a part writes its handler expecting to act,
 * and a consumer passing one through `{...rest}` is adding to that, not taking
 * it over. A forwarded event on a host with no record of its own becomes one.
 */
function mergeForwardedEvents<
	T extends {
		readonly hostNodeId: string;
		readonly eventName: string;
		readonly symbolIds: ReadonlyArray<string>;
		readonly fieldReads?: FieldReads['fieldReads'];
		readonly refill?: boolean;
	},
	F extends {
		readonly hostNodeId: string;
		readonly eventName: string;
		readonly symbolIds: ReadonlyArray<string>;
		readonly fieldReads?: FieldReads['fieldReads'];
		readonly refill?: boolean;
	},
>(own: ReadonlyArray<T>, forwarded: ReadonlyArray<F>): ReadonlyArray<T | F> {
	if (forwarded.length === 0) return own;
	const merged: Array<T | F> = [...own];
	const appended: F[] = [];
	for (const event of forwarded) {
		const at = merged.findIndex(
			(candidate) =>
				candidate.hostNodeId === event.hostNodeId &&
				candidate.eventName === event.eventName,
		);
		if (at < 0) {
			appended.push(event);
			continue;
		}
		const own = merged[at]!;
		merged[at] = {
			...own,
			refill: undefined,
			symbolIds: [...own.symbolIds, ...event.symbolIds],
			...protocolFieldReads([own.fieldReads, event.fieldReads]),
			...protocolRefill([own, event]),
		};
	}
	return [...merged, ...appended];
}

function boundEventSymbolIds(input: ProtocolViewPayloadInput): ReadonlyMap<string, string> {
	const baseSymbolIds = new Set(
		input.symbolResolver.symbols.flatMap((symbol) =>
			symbol.kind === 'event-handler' ? [symbol.id] : [],
		),
	);
	const rows = new Map<string, string[]>();
	for (const row of input.captureAnalysis?.boundResolverRows ?? [])
		if (baseSymbolIds.has(row.baseSymbolId))
			rows.set(row.baseSymbolId, [...(rows.get(row.baseSymbolId) ?? []), row.id]);
	// A symbol bound once per instance keeps its own id: each instance's composition binds it to that instance's row.
	// So does one of an exported component, whose other instances are in other files.
	const elsewhere = exportedEventSymbolIds(input);
	return new Map(
		[...rows].flatMap(([baseSymbolId, ids]) =>
			ids.length === 1 && !elsewhere.has(baseSymbolId) ? [[baseSymbolId, ids[0]!] as const] : [],
		),
	);
}

/** The handlers of components other files can use. */
function exportedEventSymbolIds(input: ProtocolViewPayloadInput): ReadonlySet<string> {
	const { components = [], events = [] } = input.semanticGraph ?? {};
	const exported = new Set(components.flatMap(({ name, exportName }) => (exportName ? [name] : [])));
	const hosts = new Set(
		events.flatMap((event) =>
			event.componentName && exported.has(event.componentName) ? [`${event.hostNodeId}:${event.eventName}`] : [],
		),
	);
	return new Set(
		input.symbolResolver.symbols.flatMap((symbol) =>
			symbol.kind === 'event-handler' && hosts.has(`${symbol.hostNodeId}:${symbol.eventName}`) ? [symbol.id] : [],
		),
	);
}

function bindArmBranchEventSymbols(
	input: ProtocolViewPayloadInput,
	branches: NonNullable<ProtocolViewArmRecordSet['branches']> | undefined,
): NonNullable<ProtocolViewArmRecordSet['branches']> | undefined {
	if (!branches) return undefined;
	const boundEventSymbols = boundEventSymbolIds(input);
	return branches.map((branch) => ({
		...branch,
		...(branch.armRecords
			? {
					armRecords: branch.armRecords.map((arm) => ({
						...arm,
						events: arm.events.map((event) => ({
							...event,
							symbolIds: event.symbolIds.map(
								(symbolId) => boundEventSymbols.get(symbolId) ?? symbolId,
							),
						})),
					})),
				}
			: {}),
	}));
}

function behaviorSymbolFields(
	input: ProtocolViewPayloadInput,
	symbolId: string | undefined,
): { readonly symbolId: string | undefined; readonly usesGraph?: true } {
	const usesGraph = input.symbolResolver.symbols.some(
		(symbol) => symbol.id === symbolId && symbol.kind === 'behavior' && symbol.graphAccess,
	);
	return usesGraph ? { symbolId, usesGraph: true } : { symbolId };
}

// Symbols are listed in module order and a host keeps its behaviors in authored order, so the nth on a host names its nth symbol.
function withBehaviorSymbols<Behavior extends { readonly hostNodeId: string }>(
	input: ProtocolViewPayloadInput,
	behaviors: ReadonlyArray<Behavior>,
): Array<Behavior & ReturnType<typeof behaviorSymbolFields>> {
	const symbolsByHost = new Map<string, string[]>();
	for (const symbol of input.symbolResolver.symbols)
		if (symbol.kind === 'behavior')
			symbolsByHost.set(symbol.hostNodeId, [
				...(symbolsByHost.get(symbol.hostNodeId) ?? []),
				symbol.id,
			]);
	const taken = new Map<string, number>();
	return behaviors.map((behavior) => {
		const rank = taken.get(behavior.hostNodeId) ?? 0;
		taken.set(behavior.hostNodeId, rank + 1);
		const fields = behaviorSymbolFields(input, symbolsByHost.get(behavior.hostNodeId)?.[rank]);
		// An input that reads state is followed through the graph, on every renderer.
		const followsState =
			((behavior as { readonly inputGraphReads?: ReadonlyArray<unknown> }).inputGraphReads?.length ?? 0) > 0;
		return { ...behavior, ...fields, ...(followsState ? { usesGraph: true as const } : {}) };
	});
}

// Every handler of the record has to allow it.
function protocolRefill(events: ReadonlyArray<{ readonly refill?: boolean }> = []): { readonly refill?: boolean } {
	if (events.some(({ refill }) => refill === false)) return { refill: false };
	return events.length && events.every(({ refill }) => refill) ? { refill: true } : {};
}

function protocolFieldReads(
	lists: ReadonlyArray<FieldReads['fieldReads']> = [],
): FieldReads {
	const fieldReads = [...new Set(lists.flatMap((list) => list ?? []))].sort();
	return fieldReads.length ? { fieldReads } : {};
}

// The analyzer's submit facts for this event's host, carried on its record so the runtime reads no DOM to learn them.
// `relayedProp`: the handler is the component's own prop handed over as is, so composition gives the record the cancel its parent passed in that prop.
function submitEventFacts(
	input: Pick<ProtocolViewPayloadInput, 'semanticGraph'>,
	event: { readonly hostNodeId: string; readonly eventName: string },
): ProtocolSubmitEventFacts & FieldReads & { readonly refill?: boolean; readonly relayedProp?: string } {
	const same = input.semanticGraph?.events.filter(
		(candidate) =>
			candidate.hostNodeId === event.hostNodeId && candidate.eventName === event.eventName,
	);
	const inPlace = same?.find((candidate) => candidate.inPlaceSubmit)?.inPlaceSubmit;
	const relayedProp = same?.find((candidate) => candidate.relayedPropName)?.relayedPropName;
	return {
		...(relayedProp && { relayedProp }),
		...(same?.some((candidate) => candidate.authoredSubmitAriaDisabled) && {
			authoredSubmitAriaDisabled: true,
		}),
		...(inPlace && { inPlaceSubmit: inPlace }),
		...protocolFieldReads(same?.map((candidate) => candidate.fieldReads)),
		...protocolRefill(same),
	};
}
