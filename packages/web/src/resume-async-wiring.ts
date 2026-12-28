import type { DomJournalEntry, DomJournalResult, RuntimeGraphCommit } from '@markless/runtime';
import { ASYNC_BOUNDARY_ARM } from '@markless/serializer/async-boundary-arm';
import { boundaryArmRecordSet, composedArmRecordQualifier } from './resume-arm-records.ts';
import type { ArmCommitUpdate } from './resume-commit-arm.ts';
import { asyncPlanes } from './reconcile-plane-slot.ts';
import { setBoundaryBusy } from './resume-refresh-busy.ts';
import { reaskOnReturn, registerWriteRefresh } from './resume-return-reask.ts';
import type {
	ResumeArmRecordSet,
	ResumeAsyncBoundaryRecord,
	ResumeDomElement,
	ShownAsyncArm,
	ResumeSymbolContext,
	ResumePreparedCore,
	ResumeRuntimeInput,
	PaintSnapshot,
} from './resume-types.ts';

declare const __MARKLESS_DEV_ENABLED__: boolean;

// Spec D8 (12-arm-rendering): first appearances render @pending structurally,
// navigations hold the outgoing page, and RE-settles keep the prior settled
// content busy until the new content commits, however long that takes. This
// tracker is the settle path's synchronous bookkeeping core:
// - which boundaries currently render SETTLED content, so a re-run of their
//   async computed keeps the prior snapshot instead of flashing @pending
// - a promise that resolves once every tracked boundary settled (the router
//   races it against the navigation deadline before committing a swap)
// - a commit floor: once a deadline swap made pending UI visible, settle
//   commits wait out the minimum-visibility window.
export type AsyncBoundarySettleTracker = {
	readonly hasSettledContent: (boundaryId: string) => boolean;
	readonly markSettled: (boundaryId: string) => void;
	readonly track: (boundary: ResumeAsyncBoundaryRecord) => void;
	readonly forget: (boundaryId: string) => void;
	readonly whenAllSettled: () => Promise<void>;
	readonly holdSettleCommitsFor: (minVisibleMs: number) => void;
	// Waits out the active commit floor; resolves true iff it actually waited
	// (callers then re-check for a superseding newer run before committing).
	readonly waitOutCommitHold: () => Promise<boolean>;
};

// Injectable so the D8 hold/min-duration semantics are property-tested under
// a fake clock; production defaults to Date.now/setTimeout.
export type SettleTrackerClock = {
	readonly now?: () => number;
	readonly wait?: (durationMs: number) => Promise<void>;
};

// An async snapshot only commits once its runner settled either way.
function isSettledStatus(status: unknown): status is 'fulfilled' | 'rejected' {
	return status === 'fulfilled' || status === 'rejected';
}

export function createAsyncBoundarySettleTracker(input: {
	readonly boundaries: Iterable<ResumeAsyncBoundaryRecord>;
	readonly clock?: SettleTrackerClock;
}): AsyncBoundarySettleTracker {
	const now = input.clock?.now ?? Date.now;
	const settledById = new Map<string, boolean>();
	const track = (boundary: ResumeAsyncBoundaryRecord) =>
		void settledById.set(
			boundary.id,
			boundary.initiallyServedArm === ASYNC_BOUNDARY_ARM.try ||
				boundary.initiallyServedArm === ASYNC_BOUNDARY_ARM.catch,
		);
	for (const boundary of input.boundaries) track(boundary);
	let commitFloor = 0;
	let allSettled: Promise<void> | undefined;
	let resolveAllSettled = () => {};
	const isAllSettled = () => [...settledById.values()].every(Boolean);
	const announceIfAllSettled = () => {
		if (!isAllSettled()) return;
		resolveAllSettled();
		allSettled = undefined;
	};
	return {
		hasSettledContent: (boundaryId) => settledById.get(boundaryId) === true,
		markSettled(boundaryId) {
			if (settledById.get(boundaryId) !== false) return;
			settledById.set(boundaryId, true);
			announceIfAllSettled();
		},
		track,
		forget(boundaryId) {
			settledById.delete(boundaryId);
			announceIfAllSettled();
		},
		whenAllSettled() {
			if (isAllSettled()) return Promise.resolve();
			allSettled ??= new Promise((resolve) => {
				resolveAllSettled = resolve;
			});
			return allSettled;
		},
		holdSettleCommitsFor(minVisibleMs) {
			commitFloor = Math.max(commitFloor, now() + minVisibleMs);
		},
		async waitOutCommitHold() {
			const holdMs = commitFloor - now();
			if (holdMs <= 0) return false;
			await (input.clock?.wait?.(holdMs) ??
				new Promise((resolve) => setTimeout(resolve, holdMs)));
			return true;
		},
	};
}

export type AsyncBoundaryWiring = {
	// A boundary an arm commit rendered: rewires it against its fresh anchors.
	// `shown` names, per async read, the settled snapshot version the arm already shows.
	readonly add: (boundary: ResumeAsyncBoundaryRecord, shown?: ReadonlyMap<string, unknown>) => void;
	// Resolves once every @try the page shows has settled.
	readonly whenSettled: () => Promise<void>;
	readonly holdSettleCommitsFor: (minVisibleMs: number) => void;
	// A handler's rejection reaches the @catch around its element; false when none takes it.
	readonly failEnclosingCatch: (element: ResumeDomElement, error: unknown) => Promise<boolean>;
};

export function wireAsyncBoundariesWithoutLoadingCapability(input: {
	readonly asyncBoundariesById: Map<string, ResumeAsyncBoundaryRecord>;
	readonly graph: ResumeRuntimeInput['graph'];
	readonly root: ResumeRuntimeInput['root'];
	readonly loadSymbol: ResumeRuntimeInput['loadSymbol'];
	readonly renderBranchHtml: ResumeRuntimeInput['renderBranchHtml'];
	readonly renderAsyncBoundary?: ResumeRuntimeInput['renderAsyncBoundary'];
	readonly elementHandles: ResumePreparedCore['elementHandles'];
	readonly storeContainerSubscription: (release: () => void) => void;
	// D1 tier 4: update symbols returning armRecords settle through commitArm
	// (range replace + record re-registration) instead of the string path.
	readonly commitArm?: (
		boundary: ResumeAsyncBoundaryRecord,
		update: ArmCommitUpdate,
	) => Promise<void>;
	// Loads what commitArm needs; the returned call changes the DOM in the task that runs it.
	readonly prepareArmCommit?: (
		boundary: ResumeAsyncBoundaryRecord,
		update: ArmCommitUpdate,
	) => Promise<() => Promise<void>>;
	// CSR mounts render @pending with no settled snapshot: the runner must be
	// demanded at start or the boundary never settles (need 10). SSR-resumed
	// pages hold snapshots and stay lazy (demanded-execution doctrine).
	readonly demandOnStart?: boolean;
	// D8 settled-content tracking, navigation transitions and the deadline swap's commit floor.
	readonly settleTracker?: AsyncBoundarySettleTracker;
}): AsyncBoundaryWiring {
	const releasesById = new Map<string, Array<() => void>>();
	const release = (boundaryId: string) => {
		for (const done of releasesById.get(boundaryId) ?? []) done();
		releasesById.delete(boundaryId);
	};
	let disposed = false;
	let stopReasking: (() => void) | undefined;
	let stopWriteRefresh: (() => void) | undefined;
	input.storeContainerSubscription(() => {
		disposed = true;
		stopReasking?.();
		stopWriteRefresh?.();
		for (const boundaryId of releasesById.keys()) release(boundaryId);
	});
	const wire = (
		boundary: ResumeAsyncBoundaryRecord,
		demand: boolean,
		catchUp: boolean,
		shown?: Map<string, unknown>,
	) => {
		if (disposed) return;
		const releases: Array<() => void> = [];
		releasesById.set(boundary.id, releases);
		const read = boundary.asyncReads[0];
		// A served @catch keeps its error through a retry, whose pending snapshot drops it.
		if (boundary.initiallyServedArm === ASYNC_BOUNDARY_ARM.catch && read && !shownArms.has(boundary))
			shownArms.set(boundary, shownFor(boundaryGateSnapshot(input.graph, boundary, read.graphNodeId, input.graph.read(read.graphNodeId, []))));
		const painted = new Map(shown);
		// The answer the page came with is drawn already: a save that puts it back must not redraw content a press is on.
		if (boundary.rerendersOnRefresh && !shown && showsTry(boundary))
			for (const { graphNodeId } of boundary.asyncReads) painted.set(graphNodeId, input.graph.read(graphNodeId, ['version']));
		// A settle that resolves after disposal claims nothing, so it commits nothing.
		const claimFor = (graphNodeId: string, snapshot: unknown) => {
			const claim = claimSettle(painted, graphNodeId, snapshot);
			return () => !disposed && claim();
		};
		for (const asyncRead of boundary.asyncReads) {
			const subscribed = input.graph.subscribe({
				id: `async-boundary:${boundary.id}:${asyncRead.graphNodeId}:${asyncRead.path.join('.')}`,
				graphNodeId: asyncRead.graphNodeId,
				path: [],
				run(snapshot) {
					// A boundary whose range an outer commit replaced has nothing left to settle.
					if (detached(input.root, boundary.startAnchor)) {
						if (input.asyncBoundariesById.get(boundary.id) !== boundary) return;
						input.asyncBoundariesById.delete(boundary.id);
						input.settleTracker?.forget(boundary.id);
						return release(boundary.id);
					}
					asyncPlanes.busy?.note(
						boundary,
						asyncRead.graphNodeId,
						snapshot,
						input.settleTracker?.hasSettledContent(boundary.id) === true,
					);
					const claim = claimFor(asyncRead.graphNodeId, snapshot);
					snapshot = boundaryGateSnapshot(
						input.graph,
						boundary,
						asyncRead.graphNodeId,
						snapshot,
					);
					if (!boundary.updateSymbolId) {
						const settled = isSettledStatus(
							(snapshot as { readonly status?: unknown } | null)?.status,
						);
						// Once the range shows settled content, a re-run keeps the prior snapshot on screen.
						if (!settled && input.settleTracker?.hasSettledContent(boundary.id)) {
							(asyncPlanes.busy?.set ?? setBoundaryBusy)(boundary, true);
							return;
						}
						if (settled) {
							if (!claim()) return;
							input.settleTracker?.markSettled(boundary.id);
							(asyncPlanes.busy?.set ?? setBoundaryBusy)(boundary, false);
						}
						shownArms.set(boundary, shownFor(snapshot));
						return boundaryRangeJournal(boundary.id, {
							type: 'async-boundary-snapshot',
							boundaryId: boundary.id,
							graphNodeId: asyncRead.graphNodeId,
							path: asyncRead.path,
							snapshot,
						});
					}
					const settled = isSettledStatus((snapshot as { readonly status?: unknown } | null)?.status);
					if (!settled && (typeof __MARKLESS_DEV_ENABLED__ === 'undefined' || __MARKLESS_DEV_ENABLED__))
						preloadTryArm(input.loadSymbol, boundary.updateSymbolId);
					if (!settled && input.settleTracker?.hasSettledContent(boundary.id))
						(asyncPlanes.busy?.set ?? setBoundaryBusy)(boundary, true);
					// Blocks settling in one pass load first, then the pass lands all their commits in one task.
					return prepareBoundarySettle(input, boundary, snapshot, claim).then((result) => {
						// After the pass, even a failed one: what updates in place lands with the rest of this flush.
						if (!disposed) void input.graph.flush().finally(() => asyncPlanes.busy?.apply(boundary));
						return result;
					});
				},
			});
			releases.push(subscribed);
		}
		asyncPlanes.chain?.(input, boundary, releases);
		for (const read of boundary.rerenderReads ?? [])
			releases.push(
				input.graph.subscribe({
					id: `async-boundary-rerender:${boundary.id}:${read.graphNodeId}:${read.path.join('.')}`,
					graphNodeId: read.graphNodeId,
					path: read.path,
					run() {
						if (detached(input.root, boundary.startAnchor) || !showsTry(boundary)) return;
						const first = boundary.asyncReads[0];
						const snapshot = first
							? boundaryGateSnapshot(input.graph, boundary, first.graphNodeId, input.graph.read(first.graphNodeId, []))
							: { status: 'fulfilled' };
						if ((snapshot as { readonly status?: unknown } | null)?.status !== 'fulfilled') return;
						return prepareBoundarySettle(input, boundary, snapshot, () => !disposed, true);
					},
				}),
			);
		if (!demand) return;
		for (const asyncRead of boundary.asyncReads)
			input.graph.read(asyncRead.graphNodeId, ['status']);
		// A runner another reader demanded first can settle before this subscribed, and no write follows to announce it.
		if (catchUp && boundary.updateSymbolId && read && !input.settleTracker?.hasSettledContent(boundary.id)) {
			const snapshot = boundaryGateSnapshot(input.graph, boundary, read.graphNodeId, input.graph.read(read.graphNodeId, []));
			if (isSettledStatus((snapshot as { readonly status?: unknown } | null)?.status)) {
				void settleAsyncBoundaryRange(
					input,
					boundary,
					snapshot,
					claimFor(read.graphNodeId, input.graph.read(read.graphNodeId, [])),
				);
			}
		}
	};
	for (const boundary of input.asyncBoundariesById.values())
		wire(
			boundary,
			(!!boundary.updateSymbolId && !input.settleTracker?.hasSettledContent(boundary.id)) ||
				input.demandOnStart === true,
			input.demandOnStart === true,
		);
	// An arm the browser re-renders draws each @try around it as this page shows it.
	input.root.__marklessShownAsyncArm = (id) => {
		const boundary = input.asyncBoundariesById.get(id);
		return boundary && shownArm(boundary);
	};
	if (!disposed) {
		stopReasking = reaskOnReturn(input.root, input.graph, input.asyncBoundariesById);
		stopWriteRefresh = registerWriteRefresh(input.graph, input.asyncBoundariesById);
	}
	return {
		add(boundary, shown) {
			release(boundary.id);
			input.asyncBoundariesById.set(boundary.id, boundary);
			input.settleTracker?.track(boundary);
			const settled = input.settleTracker?.hasSettledContent(boundary.id) === true;
			wire(boundary, !settled, !settled, settled && shown ? new Map(shown) : undefined);
		},
		async whenSettled() {
			await input.settleTracker?.whenAllSettled();
			await input.graph.flush();
		},
		holdSettleCommitsFor: (minVisibleMs) => input.settleTracker?.holdSettleCommitsFor(minVisibleMs),
		async failEnclosingCatch(element, error) {
			return (await import('./fns/enclosing-catch.ts')).marklessFailEnclosingCatch(
				input.asyncBoundariesById.values(),
				input.graph,
				element,
				error,
			);
		},
	};
}

// Dev only, where symbols load on demand: a waiting block fetches its @try arm's code beside its data.
function preloadTryArm(loadSymbol: WiringInput['loadSymbol'], updateSymbolId: string): void {
	void Promise.resolve(loadSymbol(updateSymbolId))
		.then(async (symbol) => {
			const arms = (await symbol({ armRecordsOnly: true } as ResumeSymbolContext)) as unknown;
			const records = Array.isArray(arms) ? (arms[0] as ResumeArmRecordSet | undefined) : undefined;
			for (const update of records?.domUpdates ?? [])
				if (update.symbolId) void Promise.resolve(loadSymbol(update.symbolId)).catch(() => {});
		})
		.catch(() => {});
}

// A settle heard twice (it landed in the task that started it) commits once, or the second commit replaces rows under a press.
function claimSettle(painted: Map<string, unknown>, graphNodeId: string, snapshot: unknown) {
	const { status, version } = (snapshot ?? {}) as { readonly status?: unknown; readonly version?: unknown };
	return (): boolean =>
		!isSettledStatus(status) ||
		version === undefined ||
		(painted.get(graphNodeId) !== version && !!painted.set(graphNodeId, version));
}

type WiringInput = Parameters<typeof wireAsyncBoundariesWithoutLoadingCapability>[0];

// D8 settle tracking and boundary wiring, started together when the first @try needs them.
export function startAsyncBoundaries(
	input: Omit<WiringInput, 'settleTracker'> & {
		readonly commitArm: NonNullable<WiringInput['commitArm']>;
	},
): AsyncBoundaryWiring & { readonly settleTracker: AsyncBoundarySettleTracker } {
	const settleTracker = createAsyncBoundarySettleTracker({
		boundaries: input.asyncBoundariesById.values(),
	});
	if (typeof __MARKLESS_DEBUG_ENABLED__ !== 'undefined' && __MARKLESS_DEBUG_ENABLED__)
		input.root.__marklessDebugSettledContent = settleTracker.hasSettledContent;
	return {
		settleTracker,
		...wireAsyncBoundariesWithoutLoadingCapability({ ...input, settleTracker }),
	};
}

// What a boundary's range shows as this runtime last committed it, else as served; KEPT has a @catch after @try content, PLAIN lacks in-place records.
const SHOWN_TRY_KEPT = ASYNC_BOUNDARY_ARM.catch + 1;
const SHOWN_TRY_PLAIN = ASYNC_BOUNDARY_ARM.catch + 2;
const shownArms = new WeakMap<ResumeAsyncBoundaryRecord, ShownAsyncArm>();
const shownArm = (boundary: ResumeAsyncBoundaryRecord): ShownAsyncArm => {
	const shown = shownArms.get(boundary) ?? boundary.initiallyServedArm;
	return shown === SHOWN_TRY_KEPT || shown === SHOWN_TRY_PLAIN ? ASYNC_BOUNDARY_ARM.try : shown;
};
const showsTry = (boundary: ResumeAsyncBoundaryRecord): boolean => {
	const shown = shownArms.get(boundary) ?? boundary.initiallyServedArm;
	return (
		shown === ASYNC_BOUNDARY_ARM.try ||
		shown === SHOWN_TRY_KEPT ||
		(shown === SHOWN_TRY_PLAIN && boundary.initiallyServedArm === ASYNC_BOUNDARY_ARM.try)
	);
};
const shownFor = (snapshot: unknown): ShownAsyncArm => {
	const { status, error } = (snapshot ?? {}) as { readonly status?: unknown; readonly error?: unknown };
	return status === 'rejected' ? { arm: ASYNC_BOUNDARY_ARM.catch, error } : status === 'fulfilled' ? ASYNC_BOUNDARY_ARM.try : ASYNC_BOUNDARY_ARM.pending;
};
const noRecords = (): ResumeArmRecordSet => ({ locators: [], events: [], behaviors: [], elementHandles: [] });

// A removed ancestor ends the parent chain short of the root; a host without parent links counts as attached.
function detached(root: unknown, node: unknown): boolean {
	type Linked = { readonly parentNode?: Linked | null };
	for (let at = node as Linked | null | undefined; at; at = at.parentNode)
		if (at === root || at.parentNode === undefined) return false;
	return !!node;
}

function boundaryGateSnapshot(
	graph: Parameters<typeof wireAsyncBoundariesWithoutLoadingCapability>[0]['graph'],
	boundary: ResumeAsyncBoundaryRecord,
	observedGraphNodeId: string,
	observedSnapshot: unknown,
): unknown {
	const snapshots = boundary.asyncReads.map(
		(read) =>
			(read.graphNodeId === observedGraphNodeId
				? observedSnapshot
				: graph.read(read.graphNodeId, [])) as {
				readonly status?: unknown;
				readonly error?: unknown;
			} | null | undefined,
	);
	const rejected = snapshots.find((snapshot) => snapshot?.status === 'rejected');
	if (rejected) return { status: 'rejected', error: rejected.error };
	return (
		snapshots.find(
			(snapshot) => snapshot?.status === 'pending' || snapshot?.status === 'idle',
		) ??
		(snapshots.includes(undefined)
			? { status: 'pending' }
			: snapshots.findLast((snapshot) => snapshot?.status === 'fulfilled'))
	);
}

type SettleInput = Pick<
	WiringInput,
	| 'graph'
	| 'root'
	| 'loadSymbol'
	| 'renderBranchHtml'
	| 'renderAsyncBoundary'
	| 'elementHandles'
	| 'commitArm'
	| 'prepareArmCommit'
	| 'settleTracker'
>;

export async function settleAsyncBoundaryRange(
	input: SettleInput,
	boundary: ResumeAsyncBoundaryRecord,
	snapshot: unknown,
	claim?: () => boolean,
	rerender?: true,
): Promise<DomJournalResult | void> {
	const settled = await prepareBoundarySettle(input, boundary, snapshot, claim, rerender);
	return typeof settled === 'function' ? void (await settled()) : settled;
}

// Everything a settle loads happens here; a DOM change comes back as a commit for the caller to land.
async function prepareBoundarySettle(
	input: SettleInput,
	boundary: ResumeAsyncBoundaryRecord,
	snapshot: unknown,
	claim?: () => boolean,
	rerender?: true,
): Promise<DomJournalResult | RuntimeGraphCommit | void> {
	const status = (snapshot as { readonly status?: unknown } | null)?.status;
	if (!isSettledStatus(status)) return;
	// D8 minimum pending visibility: once a deadline route swap showed the
	// @pending arm, the settle commit waits until it was visible for the
	// minimum duration (no blink).
	const runnerStatus = () =>
		boundary.runnerGraphNodeId === null
			? status
			: input.graph.read(boundary.runnerGraphNodeId, ['status']);
	// The runner can be a sync computed with no status, so the async values the boundary reads (those with a runner symbol) are checked too.
	const newerRunPending = () =>
		runnerStatus() === 'pending' ||
		boundary.asyncReads.some(
			(read) => !!read.runnerSymbolId && input.graph.read(read.graphNodeId, ['status']) === 'pending',
		);
	const asyncVersions = () =>
		boundary.asyncReads
			.map((read) => read.runnerSymbolId && input.graph.read(read.graphNodeId, ['version']))
			.join();
	// A newer run that started while this settle waited or rendered owns the boundary: its own settle commits, and the hold keeps what is shown.
	if (
		(await input.settleTracker?.waitOutCommitHold()) === true &&
		(runnerStatus() !== status || newerRunPending())
	)
		return;
	// A refresh over the shown @try arm updates it in place: its bindings, branches, rows and nested blocks follow the graph.
	const kept = shownArms.get(boundary) === SHOWN_TRY_KEPT;
	if (
		status === 'fulfilled' &&
		!rerender &&
		!boundary.rerendersOnRefresh &&
		input.commitArm &&
		showsTry(boundary) &&
		// Rows written straight into the arm insert inside the @catch drawn after kept content, so only a full commit recovers them.
		!(kept && input.root.__marklessBranchArms?.get(boundary.id)?.listeners.size)
	) {
		if (claim?.() === false) return;
		const after = kept && asyncPlanes.busy?.afterRange(boundary, false);
		if (!after) {
			shownArms.set(boundary, ASYNC_BOUNDARY_ARM.try);
			return void input.settleTracker?.markSettled(boundary.id);
		}
		const land = await prepareArm(input, after as ResumeAsyncBoundaryRecord, { nodes: [], armRecords: noRecords(), after: true });
		return landShown(input, boundary, ASYNC_BOUNDARY_ARM.try, land);
	}
	const drawnFrom = asyncVersions();
	const source = resolveBoundarySettleSource(input, boundary);
	const arm = status === 'rejected' ? ASYNC_BOUNDARY_ARM.catch : ASYNC_BOUNDARY_ARM.try;
	// Only an arm committed with its own records carries the value bindings an in-place refresh needs.
	const commit = async (
		update: Omit<ArmCommitUpdate, 'arm' | 'after'>,
		ownRecords = true,
	): Promise<RuntimeGraphCommit | void> => {
		const rows = update.armRecords.keyedRepeats;
		// Read before the first await, so a write landing while the arm loads is applied over these rows; the arm's own values are absent or stale until it registers.
		const collections: PaintSnapshot['collections'] = new Map();
		const drawn = input.root.__marklessBranchArms?.get(boundary.id)?.hold?.(arm);
		const owned = new Set([...(update.cells ?? []), ...(update.computed ?? [])].map((each) => each.graphNodeId));
		for (const { id, collectionGraphNodeId: node, collectionPath, enclosingRow } of rows ?? []) {
			const items = node && !enclosingRow && !owned.has(node) && input.graph.read(node, collectionPath);
			if (Array.isArray(items)) collections.set(id, items);
		}
		const painted: PaintSnapshot | undefined = rows?.length
			? { moved: (await import('./resume-keyed-repeats-lazy.ts')).movedSincePaint(input.graph, rows), collections }
			: undefined;
		// A failed refresh over shown @try content keeps it and draws the @catch in a range opened after it.
		const after =
			arm === ASYNC_BOUNDARY_ARM.catch && showsTry(boundary)
				? asyncPlanes.busy?.afterRange(boundary, true)
				: undefined;
		const land = await prepareArm(input, (after ?? boundary) as ResumeAsyncBoundaryRecord, {
			...update,
			...(painted && { painted }),
			arm,
			...(after && { after: true }),
		});
		// A newer value arrived while this arm's code loaded: its own settle draws it.
		if (asyncVersions() !== drawnFrom) return;
		// Another settle of this block got here first: drawing the arm again would replace content a press is on.
		if (arm === ASYNC_BOUNDARY_ARM.try && !rerender && !boundary.rerendersOnRefresh && !kept && showsTry(boundary)) return;
		return landShown(
			input,
			boundary,
			after ? SHOWN_TRY_KEPT : arm === ASYNC_BOUNDARY_ARM.catch ? shownFor(snapshot) : ownRecords ? arm : SHOWN_TRY_PLAIN,
			() => (drawn?.(), land()),
		);
	};
	// A composed child's arm records arrive in its own id space; installMarklessComposedArmRecords re-spells them.
	if (source === 'renderAsyncBoundary') {
		const rendered = await input.renderAsyncBoundary!(boundary.id, status, input.graph);
		if (newerRunPending() || claim?.() === false) return;
		const armRecords = boundaryArmRecordSet(rendered.armRecords);
		if (!armRecords) throw emptySettleRenderError(boundary.id);
		return commit({
			...rendered,
			html: rendered.html,
			armRecords: (composedArmRecordQualifier()?.(boundary, armRecords, input.graph) ?? armRecords),
		});
	}
	const symbol = await input.loadSymbol(source.symbolId);
	const update = await symbol({
		graph: composedArmRecordQualifier()?.graph?.(input.graph, boundary) ?? input.graph,
		status,
		element: input.root,
		getElementHandle: input.elementHandles.get,
		asyncBoundary: boundary,
	});
	if (!isResumeBranchUpdate(update)) throw emptySettleRenderError(boundary.id);
	if (newerRunPending()) return;
	if (input.commitArm) {
		const rawArmRecords = (update as { readonly armRecords?: unknown }).armRecords;
		const plannedArmRecords = Array.isArray(boundary.armRecords)
			? boundary.armRecords[arm]
			: undefined;
		const armRecords =
			boundaryArmRecordSet(rawArmRecords) ?? boundaryArmRecordSet(plannedArmRecords);
		if (rawArmRecords !== undefined && !armRecords) throw emptySettleRenderError(boundary.id);
		if (armRecords) {
			if (claim?.() === false) return;
			const { computed, sharedSeeds, cells, moduleRootPath } = update as Pick<ArmCommitUpdate, 'computed' | 'sharedSeeds' | 'cells'> & {
				readonly moduleRootPath?: string;
			};
			const own = {
				...(computed && { computed }),
				...(sharedSeeds && { sharedSeeds }),
				...(cells && { cells }),
				...(moduleRootPath !== undefined && { moduleRootPath }),
				armRecords,
			};
			return commit(
				{
					...(composedArmRecordQualifier()?.boundaryUpdate?.(boundary, own, input.graph) ?? own),
					html: update.html,
				},
				rawArmRecords !== undefined,
			);
		}
		// A failure commits, so shown @try content can stay with the @catch drawn after it; a journal swap replaces the range.
		// Rows written straight into this arm follow its commits; a journal swap would leave them holding the old nodes.
		if (arm === ASYNC_BOUNDARY_ARM.catch || input.root.__marklessBranchArms?.has(boundary.id)) {
			if (claim?.() === false) return;
			return commit({ html: update.html, armRecords: noRecords() }, false);
		}
	}
	// Plain .html updates (cheap parts tier) keep the journal string path.
	const fragment = input.renderBranchHtml ? input.renderBranchHtml(update.html) : update.html;
	shownArms.set(boundary, arm === ASYNC_BOUNDARY_ARM.try ? SHOWN_TRY_PLAIN : shownFor(snapshot));
	input.settleTracker?.markSettled(boundary.id);
	return boundaryRangeJournal(boundary.id, fragment);
}

// Recorded once the commit is prepared, so another read of this boundary in the same pass refreshes in place; a landing that fails puts the record back.
function landShown(
	input: SettleInput,
	boundary: ResumeAsyncBoundaryRecord,
	shown: ShownAsyncArm,
	land: () => Promise<void>,
): RuntimeGraphCommit {
	const before = shownArms.get(boundary);
	const record = (arm: ShownAsyncArm | undefined) =>
		arm === undefined ? shownArms.delete(boundary) : shownArms.set(boundary, arm);
	record(shown);
	return async () => {
		// The row around this block may have left while its code loaded; a fragment is content still to join the page.
		if (detached(input.root, boundary.startAnchor) && (boundary.startAnchor as unknown as Node).getRootNode().nodeType !== 11) return;
		try {
			await land();
		} catch (error) {
			if (shownArms.get(boundary) === shown) record(before);
			throw error;
		}
		input.settleTracker?.markSettled(boundary.id);
	};
}

async function prepareArm(
	input: SettleInput,
	range: ResumeAsyncBoundaryRecord,
	update: ArmCommitUpdate,
): Promise<() => Promise<void>> {
	if (input.prepareArmCommit) return input.prepareArmCommit(range, update);
	return () => input.commitArm!(range, update);
}

type SettleSource = 'renderAsyncBoundary' | { readonly symbolId: string };

function resolveBoundarySettleSource(
	input: Pick<
		Parameters<typeof wireAsyncBoundariesWithoutLoadingCapability>[0],
		'commitArm' | 'renderAsyncBoundary'
	>,
	boundary: ResumeAsyncBoundaryRecord,
): SettleSource {
	if (input.commitArm && input.renderAsyncBoundary) return 'renderAsyncBoundary';
	if (boundary.updateSymbolId) return { symbolId: boundary.updateSymbolId };
	throw emptySettleRenderError(boundary.id);
}

function emptySettleRenderError(boundaryId: string): Error {
	return new Error(`MARKLESS_ASYNC_SETTLE_RECORDS_MISSING: ${boundaryId}`);
}

// The settle commit shape shared by the snapshot and html paths: replace the
// boundary's anchor range with the settled fragment.
function boundaryRangeJournal(boundaryId: string, fragment: unknown): DomJournalEntry[] {
	return [
		{ type: 'removeRange', locator: `async-boundary:${boundaryId}` },
		{ type: 'insertRange', locator: `async-boundary:${boundaryId}:start`, fragment },
	] as DomJournalEntry[];
}

function isResumeBranchUpdate(
	value: unknown,
): value is { readonly arm: number; readonly html: string } {
	const update = value as { readonly arm?: unknown; readonly html?: unknown } | null;
	return typeof update?.arm === 'number' && typeof update?.html === 'string';
}
