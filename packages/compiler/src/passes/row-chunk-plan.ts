import type { ProtocolRowTemplateSlotValue, ProtocolViewPayload } from '@markless/serializer';
import type { DrawnRowArms } from '@markless/web/fns/row-arm-mint';
import type {
	RenderDataArtifact,
	SemanticGraphArtifact,
	SemanticMarkupChunk,
	SemanticMarkupSlot,
} from '../artifacts.ts';
import { propsDeciding } from '../artifact-helpers/prop-deciders.ts';
import { childConstructReach, type ConstructReachInput } from './construct-reach.ts';
import {
	childPartMints,
	constantInBrowser,
	expressionSlotValue,
	mintableSlotValue,
	rowArmIsMintable,
	rowOnlyContentIsMintable,
	rowReadsBesidePatches,
	sourceReads,
	type RowMintInput,
} from './row-mint.ts';
import { childRootIsOneElement } from './row-range.ts';
import { elementAddress } from './semantic-graph/projection-placement.ts';

type RowTemplate = NonNullable<
	NonNullable<ProtocolViewPayload['keyedRepeats']>[number]['rowTemplate']
>;
type BranchSlot = NonNullable<RowTemplate['branchSlots']>[number] & DrawnRowArms;
type RowBranch = Extract<SemanticMarkupSlot, { readonly kind: 'branch' }>;

/** What building a row from its whole chunk takes: the chunk to render, and what keeps a live row current. */
export type RowChunkPlan = {
	readonly componentName: string;
	readonly rowChunkId: string;
	/** Absent when nothing outside the row item changes what the row's own markup shows. */
	readonly rowTemplate?: RowTemplate;
	/** The `placeNames` the row shows where no patch reaches, so a row they change for is drawn again. */
	readonly redrawnFor: ReadonlySet<string>;
};

export type RowChunkPlanInput = RowMintInput & {
	/** The row's index and the enclosing rows' names, which change under a live row whose own item stays. */
	readonly placeNames: ReadonlySet<string>;
	readonly semanticGraph: SemanticGraphArtifact;
	readonly branches: RenderDataArtifact['branches'];
	readonly rowChunkId: string;
	readonly rowNames: ReadonlyArray<string>;
	/** Whether a new item under the same key can pick another arm. */
	readonly itemPicks: (slot: RowBranch) => boolean;
	/** Whether nothing but a caller's props can change the list. */
	readonly propsDecideRows: boolean;
	/** Whether a nested list builds its own rows inside a row the browser built. */
	readonly nestedListMints: (repeatId: string, armChunkId?: string) => boolean;
	/** A branch every arm of which the row template rebuilds by itself. */
	readonly plainBranch: (slot: RowBranch) => BranchSlot | null;
	readonly branchTest: (slot: RowBranch) => ProtocolRowTemplateSlotValue | null;
	/** The list never gains a row, so only what changes in a served row has to be reached. */
	readonly servedRowsOnly?: true;
};

/** Whether an @if or @switch stands in a row's markup below its own ones: inside one of them, or inside a component the row renders. */
export function holdsInnerBranch(input: ConstructReachInput, rowChunkId: string): boolean {
	const chunkOf = (id: string | undefined) => input.chunks.find((candidate) => candidate.id === id);
	const seen = new Set<string>();
	const holds = (id: string | undefined, top: boolean): boolean => {
		if (!id || seen.has(id)) return false;
		seen.add(id);
		return (chunkOf(id)?.slots ?? []).some((slot) => {
			if (slot.kind === 'branch') return !top || slot.armTemplateIds.some((arm) => holds(arm, false));
			if (slot.kind !== 'child-component') return false;
			const edge = input.componentEdges.find((candidate) => candidate.id === slot.componentEdgeId);
			return (
				holds(slot.projectionChunkId, false) ||
				(edge?.importSource
					? childConstructReach(input, edge, slot.childTemplateId, new Set()) === 'branches'
					: holds(slot.childTemplateId, false))
			);
		});
	};
	return holds(rowChunkId, true);
}

/** Whether the browser changes an @if in the row while the rest of the row stays. */
export const drawsRowArms = (row: {
	readonly rowTemplate?: RowTemplate;
	readonly rowComponent?: { readonly swapsContent?: true };
}): boolean =>
	row.rowComponent?.swapsContent === true ||
	row.rowTemplate?.branchSlots?.some((branch: BranchSlot) => branch.drawnArms) === true;

/** The row chunk without its nested lists, whose own records build their rows once the row is wired. */
const LISTLESS = ':own';

/** A row the browser renders whole, refused when something wired or live in it has no place a live row can be counted to. */
export function planRowChunk(input: RowChunkPlanInput): RowChunkPlan | null {
	const chunk = input.chunks.find((candidate) => candidate.id === input.rowChunkId);
	if (!chunk?.componentName) return null;
	if (
		!chunk.slots.some(
			(slot) =>
				slot.kind === 'branch' || slot.kind === 'async' || slot.kind === 'child-component',
		)
	)
		return null;
	const patched = new Set<SemanticMarkupSlot>();
	const handed = handedBranches(input, chunk, patched);
	// One row element holds everything, so the row's root is that element whichever arm renders.
	const whole = handed.length > 0 && isOnePart(input, chunk);
	if (!whole && chunk.hosts.filter((host) => host.coordinate.path.length === 1).length !== 1) return null;
	if (
		!whole &&
		!chunk.slots.every(
			(slot) =>
				slot.coordinate.path[0] === 0 &&
				(slot.kind === 'attribute' || slot.coordinate.path.length > 1),
		)
	)
		return null;
	const row = liveContent({ ...input, drawnBranchIds: new Set(handed.map((branch) => branch.branchId)) }, chunk, patched);
	if (!row) return null;
	const branchSlots: BranchSlot[] = [];
	let live = row.live;
	let flips = handed.length > 0;
	for (const slot of chunk.slots) {
		if (slot.kind !== 'branch') continue;
		const parent = addressOf(input, chunk.id, slot.coordinate.path);
		const place = { path: row.markup.at(slot.coordinate.path) };
		const branch = rowBranch(input, chunk, slot, place, parent?.every((step) => step >= 0) === true, patched);
		if (!branch) return null;
		flips ||= branch.live;
		branchSlots.push(branch.slot);
	}
	branchSlots.push(...handed);
	live ||= flips;
	const counted = !input.servedRowsOnly || flips || followsPart(chunk, row);
	return {
		componentName: chunk.componentName,
		rowChunkId: holdsList(input.chunks, chunk) ? chunk.id + LISTLESS : chunk.id,
		redrawnFor: rowReadsBesidePatches(input, chunk.id, input.placeNames, patched),
		...(live
			? {
					rowTemplate: {
						html: row.markup.html,
						...(readsExpressions(row.slots, counted ? branchSlots : [])
							? { componentName: chunk.componentName }
							: {}),
						...row.slots,
						// Present even when empty: a part that opens with an @if takes one step however many elements it shows.
						...(counted ? { branchSlots } : {}),
					},
				}
			: {}),
	};
}

// A row that is one component showing one element.
function isOnePart(input: RowChunkPlanInput, chunk: SemanticMarkupChunk): boolean {
	const [part, ...beside] = chunk.slots;
	if (part?.kind !== 'child-component' || beside.length > 0 || chunk.hosts.length > 0) return false;
	const edge = input.componentEdges.find((candidate) => candidate.id === part.componentEdgeId);
	return !!edge && childRootIsOneElement(input, edge, part.childTemplateId);
}

// The @ifs among what the row hands its components as children, each found again by its own markers wherever the component puts it.
function handedBranches(
	input: RowChunkPlanInput,
	chunk: SemanticMarkupChunk,
	patched: Set<SemanticMarkupSlot>,
): BranchSlot[] {
	return chunk.slots.flatMap((part) => {
		const children =
			part.kind === 'child-component' && part.projectionChunkId !== undefined
				? input.chunks.find((candidate) => candidate.id === part.projectionChunkId)
				: undefined;
		if (!children?.componentName) return [];
		return [
			...children.slots.flatMap((slot) => {
				if (slot.kind !== 'branch') return [];
				const branch = rowBranch(input, children, slot, { path: [] }, true, patched);
				return branch?.live ? [branch.slot] : [];
			}),
			...handedBranches(input, children, patched),
		];
	});
}

// Whether a live value stands after something whose element count the row's branch code works out.
function followsPart(
	chunk: SemanticMarkupChunk,
	row: { readonly markup: CountedMarkup; readonly slots: LiveSlots },
): boolean {
	const parts = chunk.slots
		.filter((slot) => slot.kind !== 'text' && slot.kind !== 'attribute')
		.map((slot) => row.markup.at(slot.coordinate.path));
	return [...(row.slots.textSlots ?? []), ...(row.slots.attributeSlots ?? [])].some(({ path }) =>
		parts.some(
			(part) =>
				part.slice(0, -1).every((step, depth) => step === path[depth]) &&
				part.at(-1)! < (path[part.length - 1] ?? -1),
		),
	);
}

function rowBranch(
	input: RowChunkPlanInput,
	rowChunk: SemanticMarkupChunk,
	slot: RowBranch,
	place: Pick<BranchSlot, 'path'>,
	addressed: boolean,
	patched: Set<SemanticMarkupSlot>,
): { readonly slot: BranchSlot; readonly live: boolean } | null {
	const plain = input.plainBranch(slot);
	const armIsWired = slot.armTemplateIds.some((id) =>
		input.chunks
			.find((candidate) => candidate.id === id)
			?.hosts.some((host) => input.wiredHostIds?.has(host.hostNodeId)),
	);
	const plainFollowsPage =
		plain && (readsPage(input, rowChunk, plain) || armIsWired || armHoldsLive(input, rowChunk, plain));
	const itemPicks = addressed && input.itemPicks(slot);
	const drawn = () => drawnBranch(input, rowChunk, slot, place, { addressed, itemPicks }, patched);
	const byItem = itemPicks ? drawn() : null;
	if (byItem) return byItem;
	if (plain && (plainFollowsPage || (addressed && readsPlace(input, plain, plain.arms)))) {
		if (!addressed) return null;
		patched.add(slot);
		for (const id of slot.armTemplateIds)
			for (const held of input.chunks.find((candidate) => candidate.id === id)?.slots ?? []) patched.add(held);
		return { slot: { ...plain, ...place }, live: true };
	}
	return drawn();
}

// An arm drawn with its row, and again by itself when page state or the row's item picks another.
function drawnBranch(
	input: RowChunkPlanInput,
	rowChunk: SemanticMarkupChunk,
	slot: RowBranch,
	place: Pick<BranchSlot, 'path'>,
	{ addressed, itemPicks }: { readonly addressed: boolean; readonly itemPicks: boolean },
	patched: Set<SemanticMarkupSlot>,
): { readonly slot: BranchSlot; readonly live: boolean } | null {
	const site = input.branches.find((candidate) => candidate.branchSiteId === slot.branchSiteId);
	const test = input.branchTest(slot);
	if (!site || site.asyncBoundaryId || !test) return null;
	const pagePicks = readsPage(input, rowChunk, test);
	// Refused, so the build checks every caller, and callers that pass fixed props ship no drawing code.
	if (
		pagePicks &&
		input.propsDecideRows &&
		pageReads(test).every((read) => propsDeciding(read.graphNodeId, read.path, input.semanticGraph))
	)
		return null;
	const armChunks = slot.armTemplateIds.map((id) => input.chunks.find((candidate) => candidate.id === id));
	const armsHoldPart = armChunks.some((arm) =>
		arm?.slots.some((held) => held.kind === 'repeat' || held.kind === 'async'),
	);
	if (pagePicks && armsHoldPart) return null;
	const flips = pagePicks || (addressed && !armsHoldPart && (itemPicks || readsPlace(input, test)));
	const armInput = addressed ? input : { ...input, placeNames: new Set<string>() };
	const arms: Array<BranchSlot['arms'][number]> = [];
	let live = flips;
	for (const [at, arm] of armChunks.entries()) {
		if (!arm || arm.hosts.some((host) => input.unregistrableHostIds?.has(host.hostNodeId)))
			return null;
		// An arm drawn by itself is drawn from its chunk, which reads every name at that moment.
		const content = liveContent(armInput, arm, flips ? undefined : patched, slot.armTemplateIds[at]);
		if (!content) return null;
		live ||= content.live;
		arms.push({ html: content.markup.html, ...content.slots });
	}
	if (live && !addressed) return null;
	if (flips) patched.add(slot);
	return {
		slot: {
			...place,
			branchId: slot.branchSiteId,
			...(site.armTests ? { armTests: site.armTests } : {}),
			arms,
			...(flips ? { drawnArms: slot.armTemplateIds } : {}),
			...test,
		},
		live,
	};
}

type LiveSlots = Pick<RowTemplate, 'textSlots' | 'attributeSlots'>;
type CountedMarkup = {
	readonly html: string;
	/** Where a node path of the chunk stands in `html`. */
	readonly at: (path: ReadonlyArray<number>) => ReadonlyArray<number>;
};

// The chunk's own markup with what the page can change in it, or null when something in it could not follow the page.
function liveContent(
	input: RowChunkPlanInput,
	chunk: SemanticMarkupChunk,
	patched?: Set<SemanticMarkupSlot>,
	armChunkId?: string,
): { readonly markup: CountedMarkup; readonly slots: LiveSlots; readonly live: boolean } | null {
	const wired = chunk.hosts.filter((host) => input.wiredHostIds?.has(host.hostNodeId) ?? true);
	if (!input.servedRowsOnly && wired.some((host) => !addressOf(input, chunk.id, host.coordinate.path))) return null;
	const markup = countedMarkup(input, chunk, armChunkId !== undefined);
	const textSlots: Array<NonNullable<LiveSlots['textSlots']>[number]> = [];
	const attributeSlots: Array<NonNullable<LiveSlots['attributeSlots']>[number]> = [];
	let holdsNestedList = false;
	for (const slot of chunk.slots) {
		if (slot.kind === 'text' || slot.kind === 'attribute') {
			if (slot.kind === 'attribute' && slot.selectedOption) continue;
			const value =
				mintableSlotValue(slot) ??
				expressionSlotValue(
					slot,
					input.semanticGraph,
					chunk.componentName,
					new Set(input.rowNames),
				);
			if (!value) return null;
			const followsPage = readsPage(input, chunk, value);
			if (!followsPage && !readsPlace(input, value)) continue;
			if (unplacedCause(input, chunk, slot)) {
				if (followsPage) return null;
				continue;
			}
			patched?.add(slot);
			const path = markup.at(slot.coordinate.path);
			if (slot.kind === 'text') textSlots.push({ path, ...value });
			else attributeSlots.push({ path, name: slot.name, ...value });
			continue;
		}
		// Served content that keeps itself current and is never drawn again.
		if (input.servedRowsOnly && !armChunkId && slot.kind !== 'branch') continue;
		if (slot.kind === 'repeat') {
			// A list redrawn with its row starts empty, so an @empty arm in it would be taken for one already on screen.
			if (slot.emptyTemplateId || !input.nestedListMints(slot.repeatId, armChunkId))
				return null;
			holdsNestedList = true;
			continue;
		}
		if (slot.kind === 'branch') {
			// The row's own branches are planned by the caller; one inside an arm is drawn with that arm.
			if (
				armChunkId &&
				!rowOnlyContentIsMintable(input, slot, chunk.componentName, input.rowNames)
			)
				return null;
			continue;
		}
		if (slot.kind === 'async') {
			if (
				!Object.values(slot.armTemplateIds).every(
					(id) => !id || rowArmIsMintable(input, id, new Set(), input.rowNames),
				)
			)
				return null;
			continue;
		}
		if (slot.kind !== 'child-component') return null;
		if (!childPartMints(input, chunk, slot, input.rowNames)) return null;
	}
	return {
		markup,
		slots: {
			...(textSlots.length > 0 ? { textSlots } : {}),
			...(attributeSlots.length > 0 ? { attributeSlots } : {}),
		},
		live:
			textSlots.length > 0 ||
			attributeSlots.length > 0 ||
			// The row's own events count from its root; an arm's need the arm the row shows.
			(armChunkId !== undefined && (wired.length > 0 || holdsNestedList)),
	};
}

// Whether a value, or one an arm of its branch shows, reads a name that changes under a row whose own item stays.
function readsPlace(
	input: RowChunkPlanInput,
	value: ProtocolRowTemplateSlotValue,
	arms: BranchSlot['arms'] = [],
): boolean {
	return [
		value,
		...arms.flatMap((arm) => [...(arm.textSlots ?? []), ...(arm.attributeSlots ?? [])]),
	].some((read) => 'source' in read && sourceReads(read.source, input.placeNames));
}

/** The chunk's markup with an inert element for each step a part takes, so elements count as they do in a live row. */
function countedMarkup(
	input: RowChunkPlanInput,
	chunk: SemanticMarkupChunk,
	arm: boolean,
): CountedMarkup {
	const steps = chunk.slots.flatMap((slot) => {
		// The runtime counts the row's own branches itself.
		if (
			slot.kind === 'branch' ? !arm : slot.kind !== 'child-component' && slot.kind !== 'async'
		)
			return [];
		const path = slot.coordinate.path;
		const before = addressOf(input, chunk.id, path)?.at(-1);
		const after = addressOf(input, chunk.id, [...path.slice(0, -1), path.at(-1)! + 1])?.at(-1);
		if (before === undefined || after === undefined || before < 0 || after < 0) return [];
		return [{ slot, path, count: after - before }];
	});
	return {
		html: chunk.statics
			.map(
				(text, staticIndex) =>
					text +
					// Inert, and the one element every parent keeps where it was written, a table row included.
					'<template></template>'.repeat(
						steps.find((step) => step.slot.staticIndex === staticIndex)?.count ?? 0,
					),
			)
			.join(''),
		at: (path) =>
			path.map((step, depth) =>
				steps.reduce(
					(at, { path: part, count }) =>
						part.length === depth + 1 &&
						part[depth]! < step &&
						part.slice(0, depth).every((own, level) => own === path[level])
							? at + count
							: at,
					step,
				),
			),
	};
}

type AddressInput = Pick<
	RowChunkPlanInput,
	'chunks' | 'semanticGraph' | 'componentEdges' | 'importedModuleInterfaces'
>;

function addressOf(
	input: AddressInput,
	chunkId: string,
	path: ReadonlyArray<number>,
): ReadonlyArray<number> | null {
	return elementAddress({
		chunks: input.semanticGraph.markup.chunks,
		branchSites: input.semanticGraph.branchSites,
		...(input.importedModuleInterfaces
			? {
					componentEdges: input.componentEdges,
					importedModuleInterfaces: input.importedModuleInterfaces,
				}
			: {}),
		chunkId,
		path,
	});
}

// Why the browser could not find this value's element again in a live row, or null when it can.
function unplacedCause(
	input: AddressInput,
	chunk: SemanticMarkupChunk,
	slot: SemanticMarkupSlot,
): 'beside-text' | 'uncounted' | null {
	const text = slot.kind === 'text';
	const element = text ? slot.coordinate.path.slice(0, -1) : slot.coordinate.path;
	if (!addressOf(input, chunk.id, element)?.every((step) => step >= 0)) return 'uncounted';
	return text && !isLoneText(input, chunk, slot.coordinate.path) ? 'beside-text' : null;
}

/** The first page value in a row's markup, or in an arm of its branches, that no live row could keep current. */
export function unplacedRowValue(
	input: AddressInput & { readonly rowNames: ReadonlySet<string> },
	chunkId: string,
): {
	readonly read: string;
	readonly attributeName?: string;
	readonly cause: 'beside-text' | 'uncounted';
} | null {
	const chunk = input.chunks.find((candidate) => candidate.id === chunkId);
	for (const slot of chunk?.slots ?? []) {
		if (slot.kind === 'branch') {
			for (const armChunkId of slot.armTemplateIds) {
				const found = unplacedRowValue(input, armChunkId);
				if (found) return found;
			}
			continue;
		}
		if (slot.kind !== 'text' && slot.kind !== 'attribute') continue;
		const graph = input.semanticGraph;
		const value =
			mintableSlotValue(slot) ??
			expressionSlotValue(slot, graph, chunk!.componentName, input.rowNames);
		if (!value || !readsPage(input, chunk!, value)) continue;
		const cause = unplacedCause(input, chunk!, slot);
		if (!cause) continue;
		return {
			read:
				'source' in value
					? value.source
					: 'graphNodeId' in value
						? [
								graph.graphBindings.find(
									(binding) => binding.id === value.graphNodeId,
								)?.name ?? value.graphNodeId,
								...value.graphPath,
							].join('.')
						: '',
			...(slot.kind === 'attribute' ? { attributeName: slot.name } : {}),
			cause,
		};
	}
	return null;
}

function readsPage(
	input: AddressInput,
	chunk: SemanticMarkupChunk,
	value: ProtocolRowTemplateSlotValue,
): boolean {
	return pageReads(value).some(
		(read) => !constantInBrowser(input.semanticGraph, chunk.componentName, read.graphNodeId),
	);
}

function pageReads(value: ProtocolRowTemplateSlotValue) {
	if ('graphNodeId' in value) return [{ graphNodeId: value.graphNodeId, path: value.graphPath }];
	return 'reads' in value ? (value.reads ?? []) : [];
}

function armHoldsLive(
	input: RowChunkPlanInput,
	chunk: SemanticMarkupChunk,
	branch: BranchSlot,
): boolean {
	return branch.arms.some((arm) =>
		[...(arm.textSlots ?? []), ...(arm.attributeSlots ?? [])].some((slot) =>
			readsPage(input, chunk, slot),
		),
	);
}

function readsExpressions(row: LiveSlots, branches: ReadonlyArray<BranchSlot>): boolean {
	return [row, ...branches.flatMap((branch) => branch.arms)]
		.flatMap((owner) => [...(owner.textSlots ?? []), ...(owner.attributeSlots ?? [])])
		.concat(branches as never)
		.some((slot) => 'source' in slot);
}

// A write replaces the whole text of its element, so the value must be all the text there is.
function isLoneText(
	input: AddressInput,
	chunk: SemanticMarkupChunk,
	path: ReadonlyArray<number>,
): boolean {
	return (input.semanticGraph.markup.loneTextPaths?.[chunk.id] ?? []).some(
		(lone) => lone.length === path.length && lone.every((step, at) => step === path[at]),
	);
}

function holdsList(
	chunks: ReadonlyArray<SemanticMarkupChunk>,
	chunk: SemanticMarkupChunk,
): boolean {
	return chunk.slots.some(
		(slot) =>
			slot.kind === 'repeat' ||
			(slot.kind === 'branch' &&
				slot.armTemplateIds.some((id) => {
					const arm = chunks.find((candidate) => candidate.id === id);
					return arm !== undefined && holdsList(chunks, arm);
				})),
	);
}

/** Render data with the listless copy of every row chunk a record names, for the browser's row render. */
export function withListlessRowChunks(
	renderData: RenderDataArtifact,
	protocolView: ProtocolViewPayload,
): RenderDataArtifact {
	const copies: SemanticMarkupChunk[] = [];
	const copy = (chunkId: string): string => {
		const chunk = renderData.chunks.find((candidate) => candidate.id === chunkId);
		if (!chunk || !holdsList(renderData.chunks, chunk)) return chunkId;
		const id = chunkId + LISTLESS;
		if (!copies.some((made) => made.id === id))
			copies.push({
				...chunk,
				id,
				slots: chunk.slots.flatMap((slot): SemanticMarkupSlot[] =>
					slot.kind === 'repeat'
						? []
						: slot.kind === 'branch'
							? [{ ...slot, armTemplateIds: slot.armTemplateIds.map(copy) }]
							: [slot],
				),
			});
		return id;
	};
	for (const repeat of protocolView.keyedRepeats ?? []) {
		const named = repeat.rowComponent?.rowChunkId;
		if (named?.endsWith(LISTLESS)) copy(named.slice(0, -LISTLESS.length));
	}
	return copies.length > 0
		? { ...renderData, chunks: [...renderData.chunks, ...copies] }
		: renderData;
}

/** The branches of every row the browser draws whole, arms included. */
export function rowDrawnBranchIds(
	chunks: ReadonlyArray<SemanticMarkupChunk>,
	protocolView: ProtocolViewPayload,
): ReadonlySet<string> {
	const drawn = new Set<string>();
	const visit = (chunkId: string): void => {
		for (const slot of chunks.find((candidate) => candidate.id === chunkId)?.slots ?? []) {
			if (slot.kind === 'child-component' && slot.projectionChunkId) visit(slot.projectionChunkId);
			if (slot.kind !== 'branch') continue;
			drawn.add(slot.branchSiteId);
			slot.armTemplateIds.forEach(visit);
		}
	};
	for (const repeat of protocolView.keyedRepeats ?? [])
		if (repeat.rowComponent?.rowChunkId) visit(repeat.rowComponent.rowChunkId);
	return drawn;
}

/** The chunks a browser-rendered row chunk may be drawn from: itself and its listless copy. */
export const rowRenderChunkIds = (chunkId: string): ReadonlyArray<string> => [
	chunkId,
	chunkId + LISTLESS,
];
