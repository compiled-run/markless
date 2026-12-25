import type { RuntimeGraph } from '@markless/runtime';
import type {
	ResumeArmRegistration,
	ResumeDomElement,
	ResumeKeyedRepeatRecord,
	ResumeRenderDataThunk,
} from '../resume-types.ts';
import { marklessThen } from '../ssr-data/awaitable.ts';
import { armRange, flatCount, replaceArm } from './row-branch-mint.ts';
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
	startRowTryWiring,
	type RowComponentMintApi,
	type RowComponentMintHost,
} from './row-component-mint.ts';

type Row = ResumeDomElement & { readonly __marklessRowLocals?: () => Record<string, unknown> };
/** On a row's branch when page state picks an arm that renders a component. */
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

const NOTHING = {
	html: '',
	state: { cells: [], computed: [] },
	view: { events: [], domUpdates: [], behaviors: [], elementHandles: [], asyncBoundaries: [] },
} as unknown as ReturnType<typeof armContent>['rendered'];

/** The component-row mint, on a page where page state picks an arm of a row's @if that renders a component: that arm alone is drawn, and the rest of the row stays. */
export function marklessRowArmMint(
	renderData: ResumeRenderDataThunk | undefined,
	graph?: RuntimeGraph,
	host?: RowComponentMintHost,
): RowComponentMintApi & ArmPatch {
	const mint = marklessRowComponentMint(renderData, graph, host);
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
		startRowTryWiring(host!, (content?.rendered ?? NOTHING).view);
		replaceArm(row, range, nodes);
		rewire?.();
		const committed = commitMintedRow(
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
		);
		// The arm is clickable before its events are registered; the container's listener waits on this entry.
		const root = host!.runtimeInput.root,
			registering = root && (root.__marklessArmRegistering ??= new Set());
		const held: ResumeArmRegistration = {
			settled: committed.then(
				() => true,
				() => false,
			),
			holds: (node) =>
				nodes.some((own) => own === node || (own as ResumeDomElement).contains?.(node as ResumeDomElement)),
		};
		registering?.add(held);
		void held.settled.then(() => registering?.delete(held));
		return committed;
	};

	const patchArms: RowComponentMintApi['patchRow'] = (row: Row, repeat, before, after, rewire) => {
		const flat = flatCount(repeat.rowTemplate!),
			seen = [...before],
			running = drawing.get(row) ?? new Map<string, object>(),
			flips: Array<readonly [Branch, number]> = [];
		drawing.set(row, running);
		const branches: ReadonlyArray<Branch> = repeat.rowTemplate!.branchSlots ?? [];
		for (const [at, branch] of branches.entries()) {
			const was = before[flat + at] as ReadonlyArray<unknown> | undefined,
				now = after[flat + at] as ReadonlyArray<unknown>;
			if (!branch.drawnArms || (was?.[0] === now[0] && !running.has(branch.branchId))) continue;
			seen[flat + at] = now;
			flips.push([branch, now[0] as number]);
		}
		if (!mint.patchRow(row, repeat, seen, after, rewire)) return false;
		for (const [branch, arm] of flips) {
			const own = {};
			running.set(branch.branchId, own);
			const landed = marklessThen(draw(row, repeat, branch, arm), (content) => {
				if (running.get(branch.branchId) !== own) return;
				running.delete(branch.branchId);
				return place(row, repeat, branch, content, rewire);
			});
			void Promise.resolve(landed).catch((error: unknown) => {
				if (running.get(branch.branchId) === own) running.delete(branch.branchId);
				reportError(error);
			});
		}
		return true;
	};
	return { ...mint, patchRow: patchArms, patchArms };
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
