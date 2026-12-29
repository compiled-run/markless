import { ASYNC_BOUNDARY_ARM } from '@markless/serializer/protocol';
import type {
	RenderDataArtifact,
	RenderDataBranch,
	RenderDataInitialValue,
	RenderDataRepeat,
	PayloadArenaArtifact,
	SemanticMarkupSlot,
	SemanticGraphArtifact,
	SymbolResolverPlan,
} from '../../artifacts.ts';
import { resolveBoundaryRunners } from '../public-render/boundary-runner.ts';
import { rowRangeRefusal } from '../row-range.ts';
import { behaviorsOfRows, rowInputPaths } from '../row-behavior-inputs.ts';
import { rowsDecidedBy } from '../../artifact-helpers/prop-deciders.ts';
import { innerRowStartSteps, repeatRowSiblingElements } from './row-position.ts';

// The link-stage half of this pass: what an emitted render-data module carries
// once it exists as a module a consuming app can link.
export {
	RENDER_DATA_MODULE_PASS_ID,
	planRenderDataModule,
	renderDataClaimManifest,
	renderDataContentHash,
} from './manifest.ts';

export function createRenderData(input: {
	readonly semanticGraph: SemanticGraphArtifact;
	readonly symbolResolver: SymbolResolverPlan;
	readonly payloadArena?: PayloadArenaArtifact;
}): RenderDataArtifact {
	const { semanticGraph, symbolResolver } = input;
	const slots = semanticGraph.markup.chunks.flatMap((chunk) => chunk.slots);
	const boundaryRunners = resolveBoundaryRunners(semanticGraph);
	// An event ARRAY pushes one semantic record per entry, and every record already
	// carries the whole host+event handler list below - so keeping them all makes
	// direct CSR attach one listener per entry and run each handler once per entry.
	const seenInteractionKeys = new Set<string>();
	const interactionEvents = semanticGraph.events.filter((event) => {
		const key = `${event.hostNodeId}:${event.eventName}`;
		if (seenInteractionKeys.has(key)) return false;
		seenInteractionKeys.add(key);
		return true;
	});

	return {
		passId: 'render-data',
		filename: semanticGraph.moduleId,
		root: semanticGraph.markup.root,
		chunks: semanticGraph.markup.chunks,
		// What the build alone asks of an element stays out of the page.
		hosts: semanticGraph.hostNodes.map(({ inputType: _inputType, inputReadonly: _inputReadonly, ...host }) => ({ ...host, hostNodeId: host.id })),
		initialValues: semanticGraph.graphBindings.flatMap((binding) =>
			initialValue(binding, symbolResolver),
		),
		branches: semanticGraph.branchSites.map((site) =>
			branchRecord(site, slots, semanticGraph.markup.chunks, symbolResolver),
		),
		repeats: semanticGraph.keyedRepeats.map((repeat) =>
			repeatRecord(repeat, slots, semanticGraph.markup.chunks, semanticGraph, symbolResolver, input.payloadArena),
		),
		boundaries: semanticGraph.asyncBoundaries.map((boundary) => {
			const slot = slots.find(
				(candidate): candidate is Extract<SemanticMarkupSlot, { readonly kind: 'async' }> =>
					candidate.kind === 'async' && candidate.boundaryId === boundary.id,
			);
			const runner = boundaryRunners.get(boundary.id);
			return {
				boundaryId: boundary.id,
				anchorOrder: boundary.anchorOrder,
				runnerGraphNodeId: runner?.runnerGraphNodeId ?? null,
				initiallyServedArm: runner?.waitsOnNothing ? ASYNC_BOUNDARY_ARM.try : ASYNC_BOUNDARY_ARM.pending,
				reads: runner?.reads ?? [],
				unresolvedSources: runner?.unresolvedSources ?? [],
				armChunkIds: slot?.armTemplateIds ?? {
					try: `async:${boundary.id}:arm:try`,
				},
				...(boundary.errorGraphNodeId ? { errorGraphNodeId: boundary.errorGraphNodeId } : {}),
			};
		}),
		interactions: interactionEvents.map((event) => ({
			eventId: event.id,
			hostNodeId: event.hostNodeId,
			eventName: event.eventName,
			symbolIds: symbolResolver.symbols
				.filter(
					(
						symbol,
					): symbol is Extract<
						SymbolResolverPlan['symbols'][number],
						{ readonly kind: 'event-handler' }
					> =>
						symbol.kind === 'event-handler' &&
						symbol.hostNodeId === event.hostNodeId &&
						symbol.eventName === event.eventName,
				)
				.sort((left, right) => left.order - right.order)
				.map((symbol) => symbol.id),
		})),
	};
}

function initialValue(
	binding: SemanticGraphArtifact['graphBindings'][number],
	symbolResolver: SymbolResolverPlan,
): RenderDataInitialValue[] {
	if (binding.kind === 'computed' && binding.async !== true) {
		const derive = symbolResolver.symbols.find(
			(symbol) => symbol.kind === 'sync-computed-derive' && symbol.graphNodeId === binding.id,
		);
		return derive
			? [
					{
						graphNodeId: binding.id,
						value: { kind: 'symbol-function', symbolId: derive.id },
					},
				]
			: [];
	}
	if (binding.kind !== 'state') return [];
	if (!binding.drawnSource && (binding.initialValueKnown === true || !binding.initializerSource)) {
		return binding.initialValueKnown === true || 'initialValue' in binding
			? [{ graphNodeId: binding.id, value: { kind: 'constant', value: binding.initialValue } }]
			: [];
	}
	// A seed whose properties do not all fold publishes BOTH where a per-instance
	// write will merge onto it: the folded subset as the constant that write starts
	// from, and the authored expression beside it for the rest. A shape nobody
	// writes needs no base, and a constant answering for it would stand in for the
	// live value every reader of the shape is owed.
	const folded: RenderDataInitialValue[] =
		'initialValue' in binding &&
		symbolResolver.symbols.some(
			(symbol) => symbol.kind === 'shared-seed' && symbol.graphNodeId === binding.id,
		)
			? [{ graphNodeId: binding.id, value: { kind: 'constant', value: binding.initialValue } }]
			: [];

	return [
		...folded,
		...symbolResolver.symbols.flatMap((symbol) =>
			symbol.kind === 'state-initializer' && symbol.graphNodeId === binding.id
				? [
						{
							graphNodeId: binding.id,
							value: { kind: 'symbol-function' as const, symbolId: symbol.id },
						},
					]
				: [],
		),
	];
}

function branchRecord(
	site: SemanticGraphArtifact['branchSites'][number],
	slots: ReadonlyArray<SemanticMarkupSlot>,
	chunks: SemanticGraphArtifact['markup']['chunks'],
	symbolResolver: SymbolResolverPlan,
): RenderDataBranch {
	const slot = slots.find(
		(candidate): candidate is Extract<SemanticMarkupSlot, { readonly kind: 'branch' }> =>
			candidate.kind === 'branch' && candidate.branchSiteId === site.id,
	);
	const symbol = symbolResolver.symbols.find(
		(candidate) => candidate.kind === 'branch-update' && candidate.branchSiteId === site.id,
	);
	const armChunkIds =
		slot?.armTemplateIds ??
		Array.from({ length: site.armCount }, (_, index) => `branch:${site.id}:arm:${index}`);
	const declaredEmptyArms = armChunkIds.flatMap((chunkId, index) => {
		const chunk = chunks.find((candidate) => candidate.id === chunkId);
		return chunk && chunk.statics.every((text) => text === '') && chunk.slots.length === 0
			? [index]
			: [];
	});
	// Arm -1 shows nothing: an @switch without a @default when no case matches, a chain whose outer arm is off.
	if (site.insideArm || (site.kind === 'switch' && !site.armTests?.includes(null))) declaredEmptyArms.push(-1);
	return {
		branchSiteId: site.id,
		kind: site.kind,
		testSource: site.testSource,
		...(site.testComputedGraphNodeId
			? { testComputedGraphNodeId: site.testComputedGraphNodeId }
			: {}),
		...(site.armIndexSource ? { armIndexSource: site.armIndexSource } : {}),
		testReads:
			symbol?.kind === 'branch-update'
				? symbol.testReads.map((read) => ({
						graphNodeId: read.graphNodeId,
						path: read.path,
					}))
				: [],
		armChunkIds,
		anchorOrder: site.anchorOrder,
		...(site.asyncBoundaryId ? { asyncBoundaryId: site.asyncBoundaryId } : {}),
		...(site.asyncBoundaryArm !== undefined ? { asyncBoundaryArm: site.asyncBoundaryArm } : {}),
		...(site.armTests ? { armTests: site.armTests } : {}),
		...(declaredEmptyArms.length > 0 ? { declaredEmptyArms } : {}),
		update: branchUpdate(site, slot, chunks),
	};
}

function branchUpdate(
	site: SemanticGraphArtifact['branchSites'][number],
	slot: Extract<SemanticMarkupSlot, { readonly kind: 'branch' }> | undefined,
	chunks: SemanticGraphArtifact['markup']['chunks'],
): RenderDataBranch['update'] {
	if (!site.asyncBoundaryId) return 'range';
	if (site.keyedRepeatId && site.asyncBoundaryArm === 0) return 'row-arm';
	const holdsComponent = (slot?.armTemplateIds ?? []).some((chunkId) =>
		chunks
			.find((chunk) => chunk.id === chunkId)
			?.slots.some((candidate) => candidate.kind === 'child-component'),
	);
	return holdsComponent ? 'boundary' : 'range';
}

/**
 * How many element children of the parent stand before this repeat's rows.
 *
 * The resume reconcile addresses rows by position among the parent's child
 * ELEMENTS, so a static sibling in front of them shifts every key. Nothing in
 * the served DOM says where the rows begin - a repeat leaves no anchor comment -
 * so the count is stated here, from the one place that knows the parent's
 * children: the chunk that emitted them.
 *
 * Every sibling is classified, never guessed. An element is a host record at
 * that exact child index (collect-elements mints a host id for every host
 * element, so an element without one cannot exist). Static text and a `{text}`
 * slot occupy an index and produce no element. Anything whose element count is
 * decided at render time - a branch arm, another repeat, an async boundary, a
 * child component - answers 'unknown'; the rows are then counted from the
 * parent's end, and a repeat unknown on both sides is dropped rather than
 * paired against a position it cannot defend.
 */
function repeatRowStartOffset(
	chunks: SemanticGraphArtifact['markup']['chunks'],
	repeat: SemanticGraphArtifact['keyedRepeats'][number],
): number | 'unknown' {
	return repeatRowSiblingElements(chunks, repeat, 'before');
}

// The same count for the siblings after the rows, so a list whose prefix is unknown can be placed from the parent's end.
function repeatRowEndOffset(
	chunks: SemanticGraphArtifact['markup']['chunks'],
	repeat: SemanticGraphArtifact['keyedRepeats'][number],
): number | 'unknown' {
	return repeatRowSiblingElements(chunks, repeat, 'after');
}


function repeatRecord(
	repeat: SemanticGraphArtifact['keyedRepeats'][number],
	slots: ReadonlyArray<SemanticMarkupSlot>,
	chunks: SemanticGraphArtifact['markup']['chunks'],
	semanticGraph: SemanticGraphArtifact,
	symbolResolver: SymbolResolverPlan,
	payloadArena?: PayloadArenaArtifact,
): RenderDataRepeat {
	const slot = slots.find(
		(candidate): candidate is Extract<SemanticMarkupSlot, { readonly kind: 'repeat' }> =>
			candidate.kind === 'repeat' && candidate.repeatId === repeat.id,
	);
	const rowChunkId = slot?.rowTemplateId ?? `repeat:${repeat.id}:row`;
	const rowChunk = chunks.find((chunk) => chunk.id === rowChunkId);
	const rootChunk = chunks.find((chunk) => chunk.id === semanticGraph.markup.root?.templateId);
	const parent = rootChunk?.hosts.find((host) => host.hostNodeId === repeat.parentHostNodeId);
	const relativePath = (path: ReadonlyArray<number>) => path[0] === 0 ? path.slice(1) : path;
	const classWrites = (rowChunk?.slots ?? []).flatMap((rowSlot) =>
		rowSlot.kind === 'attribute' && rowSlot.directClassMatch
			? [{
				source: rowSlot.residue.kind === 'authored-expression' ? rowSlot.residue.source : '',
				hostPath: relativePath(rowSlot.coordinate.path),
				...rowSlot.directClassMatch,
			}]
			: [],
	);
	const rowHostPaths = new Map(
		(rowChunk?.hosts ?? []).map((host) => [host.hostNodeId, relativePath(host.coordinate.path)]),
	);
	// Same shape as `interactions` above: an event ARRAY pushes one semantic record
	// per entry and each entry already fans out to the whole host+event handler
	// list, so keeping them all squares a row's controls (two entries, four records).
	const seenRowEventKeys = new Set<string>();
	const eventControls = semanticGraph.events.flatMap((event) => {
		const hostPath = rowHostPaths.get(event.hostNodeId);
		if (!hostPath) return [];
		const key = `${event.hostNodeId}:${event.eventName}`;
		if (seenRowEventKeys.has(key)) return [];
		seenRowEventKeys.add(key);
		return symbolResolver.symbols.flatMap((symbol) =>
			symbol.kind === 'event-handler' &&
			symbol.hostNodeId === event.hostNodeId &&
			symbol.eventName === event.eventName
				? [{
					eventName: event.eventName,
					hostPath,
					handlerSource: symbol.source,
					symbolId: symbol.id,
					itemContext: {
						kind: 'keyed-repeat-item' as const,
						repeatId: repeat.id,
						itemName: repeat.itemName,
						keyPath: repeat.keyPath,
					},
				}]
				: [],
		);
	});
	const rowStartOffset = repeatRowStartOffset(chunks, repeat);
	const rowEndOffset =
		rowStartOffset === 'unknown' ? repeatRowEndOffset(chunks, repeat) : undefined;
	const rowStartSteps =
		repeat.enclosingRepeatId &&
		rowStartOffset === 'unknown' &&
		rowEndOffset === 'unknown' &&
		!slot?.emptyTemplateId &&
		rowsDecidedBy(repeat, semanticGraph)?.length !== 0
			? innerRowStartSteps(chunks, repeat.id)
			: undefined;
	const rowRange =
		repeat.rowRange &&
		repeat.collectionGraphNodeId !== undefined &&
		rowRangeRefusal(semanticGraph, repeat.id) === null;
	const payloadRepeat = payloadArena?.view.keyedRepeats.find((item) => item.id === repeat.id);
	const rowElementHandles = payloadRepeat?.rowElementHandles?.flatMap((handle) => {
		const hostPath = rowHostPaths.get(handle.hostNodeId);
		return hostPath
			? [{
				hostPath,
				handleId: handle.handleId,
				name: handle.name,
				...(handle.plural ? { plural: true as const } : {}),
			}]
			: [];
	});
	// A host keeps its behaviors in authored order and symbols are listed in module order, so the nth on a host names its nth symbol.
	const taken = new Map<string, number>();
	// A repeat the payload does not carry (a collection the client never reads) still runs its row behaviors on the direct renderer.
	const rowBehaviorRecords = payloadRepeat?.rowBehaviors ?? behaviorsOfRows(semanticGraph.behaviors, repeat.id).map((behavior) => {
		const inputPaths = rowInputPaths(behavior);
		const constants = behavior.constantInputs ?? [];
		return {
			hostNodeId: behavior.hostNodeId,
			inputPaths,
			...(constants.length > 0
				? { inputValues: inputPaths.map((path, index) => (path ? null : (constants.find((each) => each.inputIndex === index)?.value ?? null))) }
				: {}),
			inputGraphReads: undefined,
		};
	});
	const rowBehaviors = rowBehaviorRecords.flatMap((behavior) => {
		const rank = taken.get(behavior.hostNodeId) ?? 0;
		taken.set(behavior.hostNodeId, rank + 1);
		const hostPath = rowHostPaths.get(behavior.hostNodeId);
		const symbol = symbolResolver.symbols.filter(
			(candidate) => candidate.kind === 'behavior' && candidate.hostNodeId === behavior.hostNodeId,
		)[rank];
		if (!hostPath || !symbol) return [];
		return [{
			hostPath,
			symbolId: symbol.id,
			inputPaths: behavior.inputPaths,
			...(behavior.inputValues ? { inputValues: behavior.inputValues } : {}),
			...(behavior.inputGraphReads ? { inputGraphReads: behavior.inputGraphReads } : {}),
		}];
	});
	return {
		repeatId: repeat.id,
		parentHostNodeId: repeat.parentHostNodeId,
		...(repeat.ownerHostNodeId ? { ownerHostNodeId: repeat.ownerHostNodeId } : {}),
		...(repeat.rowHostNodeId ? { rowHostNodeId: repeat.rowHostNodeId } : {}),
		itemName: repeat.itemName,
		...(repeat.collectionGraphNodeId
			? { collectionGraphNodeId: repeat.collectionGraphNodeId }
			: { collectionSource: repeat.collectionSource }),
		collectionPath: repeat.collectionPath,
		keyPath: repeat.keyPath,
		...(repeat.keyParts ? { keyParts: repeat.keyParts } : {}),
		// Pay-per-use: only `key row` needs the marker, a position key reads as unkeyed here.
		...(!repeat.indexKey && !repeat.keyParts && repeat.keyPath.length === 0
			? { itemKey: true as const }
			: {}),
		rowChunkId,
		...(slot?.emptyTemplateId ? { emptyChunkId: slot.emptyTemplateId } : {}),
		rowElementCount: chunks.find((chunk) => chunk.id === rowChunkId)?.hosts.length ?? 0,
		...(rowRange ? { rowRange: true as const } : {}),
		...(rowStartOffset === 0 ? {} : { rowStartOffset }),
		...(typeof rowEndOffset === 'number' ? { rowEndOffset } : {}),
		...(slot?.textBeside ? { textBeside: slot.textBeside } : {}),
		...(typeof rowStartSteps === 'number' ? { rowStartSteps } : {}),
		...(slot?.emptyAfterText ? { emptyAfterText: true as const } : {}),
		...(parent ? { parentPath: relativePath(parent.coordinate.path) } : {}),
		...(classWrites.length > 0 ? { classWrites } : {}),
		...(eventControls.length > 0 ? { eventControls } : {}),
		...(rowElementHandles && rowElementHandles.length > 0 ? { rowElementHandles } : {}),
		...(rowBehaviors.length > 0 ? { rowBehaviors } : {}),
		directSupported:
			!rowRange && repeat.indexName === undefined && repeat.collectionGraphNodeId !== undefined,
	};
}
