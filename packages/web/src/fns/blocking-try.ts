// Attached from outside, through the hook every @try's wiring calls, so the shared settle carries nothing for it.
import type { RuntimeGraph } from '@markless/runtime';
import { ASYNC_BOUNDARY_ARM } from '@markless/serializer/async-boundary-arm';
import { asyncPlanes } from '../reconcile-plane-slot.ts';
import type { settleAsyncBoundaryRange } from '../resume-async-wiring.ts';
import type { ArmCommitUpdate } from '../resume-commit-arm.ts';
import { composedArmRecordQualifier } from '../resume-handle-qualifier.ts';
import type { ResumeArmRecordSet, ResumeAsyncBoundaryRecord, ResumeDomComment, ResumeSymbolContext } from '../resume-types.ts';

type Settling = Parameters<typeof settleAsyncBoundaryRange>[0] & {
	readonly asyncBoundariesById?: ReadonlyMap<string, ResumeAsyncBoundaryRecord>;
};
type Rendered = Omit<ArmCommitUpdate, 'arm' | 'after'> & { readonly moduleRootPath?: string };
type Writable<T> = { -readonly [K in keyof T]: T[K] };
// Resume types only the part of a comment it reads; on a page it is the browser's own.
type PageComment = ResumeDomComment & Node;

const WAITING = 'async-boundary-waits';
const watched = new WeakSet<object>();
const waits = new WeakMap<ResumeAsyncBoundaryRecord, () => void>();
const noRecords = (): ResumeArmRecordSet => ({ locators: [], events: [], behaviors: [], elementHandles: [] });

function watchSettles(input: Settling): void {
	if (watched.has(input)) return;
	watched.add(input);
	const { renderAsyncBoundary, loadSymbol } = input;
	Object.assign(input as Writable<Settling>, {
		renderAsyncBoundary:
			renderAsyncBoundary &&
			(async (id: string, status: 'fulfilled' | 'rejected', graph: RuntimeGraph) => {
				const rendered = await renderAsyncBoundary(id, status, graph);
				const boundary = input.asyncBoundariesById?.get(id);
				if (boundary) await waitInside(input, boundary, status, rendered as Rendered);
				return rendered;
			}),
		loadSymbol: async (symbolId: string) => {
			const symbol = await loadSymbol(symbolId);
			return async (context: ResumeSymbolContext) => {
				const update = await symbol(context);
				const { asyncBoundary, status } = context as {
					readonly asyncBoundary?: ResumeAsyncBoundaryRecord;
					readonly status?: unknown;
				};
				if (asyncBoundary && update) await waitInside(input, asyncBoundary, status, update as Rendered);
				return update;
			};
		},
	});
}

/**
 * A @try without `@pending` has nothing to show while it loads, so the one around it keeps what it shows until that
 * answer is in, as on the server. The settle that asked for this render then gives up, and one more runs with the answers in.
 */
async function waitInside(
	input: Settling,
	boundary: ResumeAsyncBoundaryRecord,
	status: unknown,
	rendered: Rendered,
): Promise<void> {
	waits.get(boundary)?.();
	if (status !== 'fulfilled' || input.root.__marklessShownAsyncArm?.(boundary.id) === ASYNC_BOUNDARY_ARM.try) return;
	const planned = Array.isArray(boundary.armRecords) ? boundary.armRecords[ASYNC_BOUNDARY_ARM.try] : undefined;
	const own = { ...rendered, armRecords: rendered.armRecords ?? planned };
	if (!own.armRecords) return;
	const { armRecords, computed, sharedSeeds, cells }: Rendered =
		composedArmRecordQualifier()?.boundaryUpdate?.(boundary, own, input.graph) ?? own;
	const inside = armRecords.asyncBoundaries?.filter((nested) => nested.initiallyServedArm === ASYNC_BOUNDARY_ARM.pending);
	if (!inside?.length) return;
	const drawn = await commentsDrawn(input, boundary, rendered);
	const reads = inside
		.filter((nested) => drawn[nested.endAnchor.index]?.previousSibling === (drawn[nested.startAnchor.index] ?? null))
		.map((nested) => nested.asyncReads.filter((read) => read.runnerSymbolId));
	if (reads.length === 0) return;
	const runners = new Map(reads.flat().map((read) => [read.graphNodeId, read.runnerSymbolId!]));
	await defineState(input, boundary.id, { computed, sharedSeeds, cells });
	await defineRunners(input, runners, computed);
	const { settleAsyncBoundaryRange } = await import('../resume-async-wiring.ts');
	const waiting = () =>
		reads
			.map((ids) => ids.map((read) => input.graph.read(read.graphNodeId, ['status'])))
			.some((statuses) => !statuses.includes('rejected') && statuses.some((each) => each !== 'fulfilled'));
	if (!waiting()) return;
	waits.get(boundary)?.();
	const releases = [...runners.keys()].map((id) =>
		input.graph.subscribe({
			id: `async-boundary-waits:${boundary.id}:${id}`,
			graphNodeId: id,
			path: [],
			run() {
				if (waits.get(boundary) !== release || waiting()) return;
				release();
				// A removed range has one of its own nodes at the top, not a document or a fragment.
				if (![9, 11].includes((boundary.startAnchor as PageComment).getRootNode().nodeType)) return;
				return async () => void (await settleAsyncBoundaryRange(input, boundary, { status: 'fulfilled' }));
			},
		}),
	);
	// The settle gives up when its runner reads as pending, and it looks before the next task.
	const settling = boundary as Writable<ResumeAsyncBoundaryRecord>;
	const runner = boundary.runnerGraphNodeId;
	const restore = () => void (settling.runnerGraphNodeId = runner);
	input.graph.write({ graphNodeId: WAITING, value: { status: 'pending' } });
	settling.runnerGraphNodeId = WAITING;
	setTimeout(restore);
	const release = () => {
		restore();
		waits.delete(boundary);
		for (const done of releases) done();
	};
	waits.set(boundary, release);
}

// A block without `@pending` draws nothing between its two comments while it loads.
async function commentsDrawn(
	input: Settling,
	boundary: ResumeAsyncBoundaryRecord,
	{ nodes, html }: Rendered,
): Promise<ReadonlyArray<Node>> {
	const { pageCommentCensus } = await import('../resume-anchor-census.ts');
	const { parentNode } = boundary.startAnchor as PageComment;
	const childNodes = nodes ?? input.renderBranchHtml?.(html ?? '', parentNode as never) ?? [];
	return pageCommentCensus({ childNodes } as never) as PageComment[];
}

// The components the arm created get their state from a commit without content, off screen; the real one finds it there.
async function defineState(
	input: Settling,
	id: string,
	update: Pick<ArmCommitUpdate, 'computed' | 'sharedSeeds' | 'cells'>,
): Promise<void> {
	if (!update.cells?.length && !update.computed?.length && !update.sharedSeeds?.length) return;
	const place = document.createDocumentFragment();
	const comment = (): ResumeDomComment =>
		place.appendChild(document.createComment('')) as Comment & ResumeDomComment;
	const range = { id: `${id}:waits`, startAnchor: comment(), endAnchor: comment() } as ResumeAsyncBoundaryRecord;
	await (await input.prepareArmCommit?.(range, { ...update, nodes: [], armRecords: noRecords() }))?.();
}

async function defineRunners(
	input: Settling,
	runners: ReadonlyMap<string, string>,
	computed: ArmCommitUpdate['computed'],
): Promise<void> {
	const planes = (await import('../payload-graph-construct.ts')).asyncPlaneFactories();
	const { graph, root, loadSymbol } = input;
	for (const record of computed ?? []) {
		const runnerSymbolId = runners.get(record.graphNodeId);
		if (record.async !== true || !runnerSymbolId) continue;
		graph.defineAsyncComputed?.(
			await planes.fromRecord(record, runnerSymbolId, { root, loadSymbol }, () => graph, undefined, computed),
			planes.async,
			planes.held,
		);
	}
}

export function installMarklessBlockingTry(): void {
	if (watched.has(asyncPlanes)) return;
	watched.add(asyncPlanes);
	// Another page module may install its own hook later; both run.
	let chain = asyncPlanes.chain;
	Object.defineProperty(asyncPlanes, 'chain', {
		get: (): typeof chain => (input, boundary, releases) => {
			watchSettles(input as Settling);
			releases.push(() => waits.get(boundary)?.());
			chain?.(input, boundary, releases);
		},
		set: (installed: typeof chain) => void (chain = installed),
	});
}
