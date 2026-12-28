import type { RuntimeGraph } from '@markless/runtime';
import type {
	ResumeArmRegistration,
	ResumeDomElement,
	ResumeDomNode,
	ResumeKeyedRepeatRecord,
	ResumeRenderDataThunk,
	ResumeRowRoot,
} from '../resume-types.ts';
import type { PrerenderDataSurface } from '../prerender/evaluator.ts';
import { marklessOwningSurface } from '../prerender/owning-surface.ts';
import { projectionsAround } from '../prerender/projections-around.ts';
import { marklessThen, type Awaitable } from '../ssr-data/awaitable.ts';
import { armRange, branchValues, flatCount, replaceArm } from './row-branch-mint.ts';
import { marklessRowSlotReader, type RowSlotReader } from './row-slot-mint.ts';
import {
	assertRowWidgetsResolved,
	commitMintedRow,
	enclosingWidgetsFor,
	marklessRowComponentMint,
	parseRowNodes,
	renderComponentRow,
	resolveRowBranches,
	resolveRowHosts,
	rowComments,
	rowKeyOf,
	settledSymbol,
	type MintedRecords,
	type RowComponentMintApi,
	type RowComponentMintHost,
	type RowWithoutArms,
} from './row-component-mint.ts';
import { keptRowWrites } from './row-kept-writes.ts';
import { withoutPlainContent, type SwappedContent } from './row-plain-content.ts';

type Render = Awaited<ReturnType<typeof renderComponentRow>>;
type Row = ResumeDomElement & { readonly __marklessRowLocals?: () => Record<string, unknown> };
/** On a row's branch whose arm is drawn by itself when page state or the row's item picks another. */
export type DrawnRowArms = {
	/** The arms' markup chunks, in arm order. */
	readonly drawnArms?: ReadonlyArray<string>;
};
/** The patch that draws arms, under its own name so a part that takes over `patchRow` still reaches it. */
export type ArmPatch = { readonly patchArms?: RowComponentMintApi['patchRow'] };
type Branch = NonNullable<
	NonNullable<ResumeKeyedRepeatRecord['rowTemplate']>['branchSlots']
>[number] &
	DrawnRowArms;

const NOTHING: MintedRecords = {
	html: '',
	state: { cells: [], computed: [] },
	view: { events: [], domUpdates: [], behaviors: [], elementHandles: [], asyncBoundaries: [] },
};

/** The component-row mint, on a page where a row's own @if can change its arm: that arm alone is drawn, and the rest of the row stays. */
export function marklessRowArmMint(
	renderData: ResumeRenderDataThunk | undefined,
	graph?: RuntimeGraph,
	host?: RowComponentMintHost,
): RowComponentMintApi & ArmPatch {
	// The arms each row's comparison left out, until they are drawn.
	const due = new WeakMap<ResumeRowRoot, Map<Branch, number>>();
	// A comparison that waits here would miss a second write in the same handler.
	const readers = new WeakMap<ResumeKeyedRepeatRecord, RowSlotReader>();
	// What each kept row still has to swap once its new item lands.
	const swaps = new WeakMap<ResumeRowRoot, NonNullable<ReturnType<typeof withoutPlainContent>>['swap']>();
	const withoutArms: RowWithoutArms = (input, from, live, before, after) => {
		swaps.delete(live);
		return marklessThen(withoutDrawnArms(input, from, live), (bare) => {
			const { graph: rowGraph, parent, repeat } = input,
				swapsContent = repeat.rowComponent?.swapsContent;
			if (!bare && !swapsContent) return undefined;
			const [was, now, shown] = bare ?? [before, after, []],
				writes = keptRowWrites(rowGraph, parent, repeat, was, now, live, shown);
			// Most changes need no content swapped, so the row is taken apart only when the plain writes do not do.
			const plain = !writes && swapsContent && withoutPlainContent(parent, repeat, [was, now], live);
			if (!plain) return [now, writes];
			assertRowWidgetsResolved(repeat, after.rendered.state, input.enclosing);
			swaps.set(live, plain.swap);
			return [plain.renders[1], keptRowWrites(rowGraph, parent, repeat, ...plain.renders, live, [...shown, ...plain.shown])];
		});
	};
	const withoutDrawnArms = (
		input: Parameters<RowWithoutArms>[0],
		from: Parameters<RowWithoutArms>[1],
		live: ResumeRowRoot,
	): Awaitable<readonly [before: Render, after: Render, shown: ReadonlyArray<ResumeDomNode>] | undefined> => {
		const { repeat } = input;
		due.delete(live);
		if (live.nodeType !== 1 || !repeat.rowTemplate?.branchSlots) return undefined;
		return marklessThen(readers.get(repeat) ?? marklessRowSlotReader(renderData, repeat, graph!), (read) => {
			const branches: ReadonlyArray<Branch> = repeat.rowTemplate!.branchSlots!,
				old = branchValues(repeat, from[0], from[1], graph, read),
				next = branchValues(repeat, input.item, input.rowIndex, graph, read),
				moved = branches.filter((branch, at) => branch.drawnArms && old[at]![0] !== next[at]![0]);
			if (moved.length === 0) return undefined;
			due.set(live, new Map(moved.map((branch) => [branch, next[branches.indexOf(branch)]![0] as number])));
			const arms = new Set(moved.flatMap((branch) => branch.drawnArms!));
			const bare = {
				...input,
				renders: (owner: typeof input.surface) => ({
					...owner,
					renderData: {
						...owner.renderData,
						chunks: owner.renderData.chunks.map((chunk) =>
							arms.has(chunk.id) ? { ...chunk, statics: [''], slots: [], hosts: [] } : chunk,
						),
					},
				}),
			};
			return marklessThen(
				renderComponentRow({ ...bare, item: from[0], rowIndex: from[1], outer: from[2] }),
				(before) =>
					marklessThen(renderComponentRow(bare), (after) => [
						before,
						after,
						moved.flatMap((branch) => armRange(live as Row, repeat, branch)?.childNodes ?? []),
					]),
			);
		});
	};
	const mint = marklessRowComponentMint(renderData, graph, host, withoutArms);
	// The newest draw per row and branch; an older one that finishes later places nothing.
	const drawing = new WeakMap<Row, Map<string, object>>();

	const draw = (row: Row, repeat: ResumeKeyedRepeatRecord, branch: Branch, arm: number) => {
		const parent = row.parentElement!,
			chunkId = branch.drawnArms![arm],
			item = row.__marklessRowLocals?.()[repeat.itemName],
			rowKey = rowKeyOf(item, repeat);
		if (!chunkId || !branch.arms[arm]!.html) return undefined;
		return marklessThen(renderData!(), (surface) =>
			marklessThen(
				enclosingWidgetsFor(graph!, repeat, parent, host!.elementsByHostId, surface),
				(enclosing) =>
					marklessThen(
						renderComponentRow({
							surface,
							parent,
							repeat: { ...repeat, rowComponent: { ...repeat.rowComponent!, rowChunkId: chunkId } },
							item,
							rowKey,
							rowIndex: Number(row.__marklessRowLocals?.()[repeat.indexName ?? ''] ?? 0),
							graph: graph!,
							enclosing,
							writtenInto: writtenInto(surface, repeat, chunkId),
							loadSymbol: settledSymbol(host!.runtimeInput.loadSymbol),
							registration: host!,
						}),
						(render) => {
							assertRowWidgetsResolved(repeat, render.rendered.state, enclosing);
							return armContent(parent, repeat, render);
						},
					),
			),
		);
	};

	const place = (
		row: Row,
		repeat: ResumeKeyedRepeatRecord,
		branch: Branch,
		content: ReturnType<typeof armContent> | undefined,
		rewire: (() => void) | undefined,
	): Promise<void> | undefined => {
		const range = armRange(row, repeat, branch);
		if (!range?.end || !row.parentElement || host!.disposed?.()) return;
		const nodes = content?.nodes ?? [];
		replaceArm(row, range, nodes);
		rewire?.();
		return held(
			nodes,
			commitMintedRow(
				host!,
				content?.rendered ?? NOTHING,
				content?.elementsByHostId ?? new Map(),
				repeat,
				{
					branches: content?.branches ?? [],
					comments: content?.comments ?? [],
					rowKey: `${String(rowKeyOf(row.__marklessRowLocals?.()[repeat.itemName], repeat))}:${branch.branchId}`,
					rowSegment: content?.rowSegment ?? '',
					outgoing: range.childNodes,
				},
			),
		);
	};

	const held = (nodes: ReadonlyArray<ResumeDomNode>, committed: Promise<void>): Promise<void> => {
		// The arm is clickable before its events are registered; the container's listener waits on this entry.
		const root = host!.runtimeInput.root,
			registering = root && (root.__marklessArmRegistering ??= new Set());
		const entry: ResumeArmRegistration = {
			settled: committed.then(
				() => true,
				() => false,
			),
			holds: (node) =>
				nodes.some((own) => own === node || (own as ResumeDomElement).contains?.(node as ResumeDomElement)),
		};
		registering?.add(entry);
		void entry.settled.then(() => registering?.delete(entry));
		return committed;
	};

	// A row's swapped content is registered in turn, so one that already left never takes the place of a newer one.
	const registered = new WeakMap<ResumeRowRoot, Promise<void>>();
	const register = (row: ResumeRowRoot, rowKey: unknown, repeat: ResumeKeyedRepeatRecord) => (content: SwappedContent): void => {
		const committed = (registered.get(row) ?? Promise.resolve()).then(() =>
			commitMintedRow(host!, content, content.elementsByHostId, repeat, {
				branches: content.branches,
				comments: content.comments,
				rowKey: `${String(rowKey)}:${content.id}`,
				rowSegment: content.rowSegment,
				outgoing: content.outgoing,
			}),
		);
		registered.set(row, held(content.nodes, committed).catch(reportError));
	};

	const flip = (
		row: Row,
		repeat: ResumeKeyedRepeatRecord,
		branch: Branch,
		arm: number,
		rewire: (() => void) | undefined,
	): void => {
		const own = {},
			running = drawing.get(row) ?? new Map<string, object>();
		drawing.set(row, running.set(branch.branchId, own));
		due.get(row)?.delete(branch);
		const landed = marklessThen(draw(row, repeat, branch, arm), (content) => {
			if (running.get(branch.branchId) !== own) return;
			running.delete(branch.branchId);
			return place(row, repeat, branch, content, rewire);
		});
		void Promise.resolve(landed).catch((error: unknown) => {
			if (running.get(branch.branchId) === own) running.delete(branch.branchId);
			reportError(error);
		});
	};

	const patchArms: RowComponentMintApi['patchRow'] = (row: Row, repeat, before, after, rewire) => {
		const flat = flatCount(repeat.rowTemplate!),
			seen = [...before],
			running = drawing.get(row),
			flips: Array<readonly [Branch, number]> = [];
		const branches: ReadonlyArray<Branch> = repeat.rowTemplate!.branchSlots ?? [];
		for (const [at, branch] of branches.entries()) {
			const was = before[flat + at] as ReadonlyArray<unknown> | undefined,
				now = after[flat + at] as ReadonlyArray<unknown>;
			if (!branch.drawnArms || (was?.[0] === now[0] && !running?.has(branch.branchId))) continue;
			seen[flat + at] = now;
			flips.push([branch, now[0] as number]);
		}
		if (!mint.patchRow(row, repeat, seen, after, rewire)) return false;
		for (const [branch, arm] of flips) flip(row, repeat, branch, arm, rewire);
		return true;
	};

	// Page state and an item can move together and leave the same arm picked, which no patch then draws.
	const rows: RowComponentMintApi['rows'] = (repeat, parent, live, served, registerRow) =>
		marklessThen(mint.rows(repeat, parent, live, served, registerRow), (commit) => async () => {
			await commit();
			for (const [rowKey, row] of live) {
				swaps.get(row)?.(graph!, register(row, rowKey, repeat));
				swaps.delete(row);
				for (const [branch, arm] of due.get(row) ?? [])
					flip(row as Row, repeat, branch, arm, () => registerRow?.(row, rowKey, true));
				due.delete(row);
			}
		});
	const slotReader: RowComponentMintApi['slotReader'] = (repeat, rowGraph) =>
		marklessThen(mint.slotReader(repeat, rowGraph), (read) => {
			if (read) readers.set(repeat, read);
			return read;
		});
	return { ...mint, slotReader, rows, patchRow: patchArms, patchArms };
}

function writtenInto(surface: PrerenderDataSurface, repeat: ResumeKeyedRepeatRecord, chunkId: string): string | undefined {
	const { componentName } = repeat.rowComponent!,
		owner = marklessOwningSurface(surface, componentName, repeat.ownerHostNodeId ?? repeat.parentHostNodeId)?.surface ?? surface;
	return projectionsAround(owner, owner.components[componentName]!, chunkId)[0]?.symbolPrefix;
}

function armContent(
	parent: ResumeDomElement,
	repeat: ResumeKeyedRepeatRecord,
	{ rendered, rowSegment }: Awaited<ReturnType<typeof renderComponentRow>>,
) {
	const nodes = parseRowNodes(parent, repeat, rendered.html),
		comments = rowComments(nodes);
	return {
		nodes,
		comments,
		rendered,
		rowSegment,
		elementsByHostId: resolveRowHosts(repeat, nodes, rendered.view),
		branches: resolveRowBranches(repeat, comments, rendered.view),
	};
}
