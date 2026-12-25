import { PROTOCOL_VISIBLE_EVENT_NAME } from '../../serializer/src/protocol-event-names.ts';
import type { DomJournalEntry, DomJournalResult } from '@markless/runtime';
// Only resume.ts loads this module, and it imports the locators statically already.
import { elementsBetweenAnchors, hostIdsInsideRemovedElements } from './resume-locators.ts';
import { withRangeJournalCode } from './dom-journal-load.ts';
import { pageCommentCensus } from './resume-anchor-census.ts';
import type { AsyncBoundarySettleTracker, AsyncBoundaryWiring } from './resume-async-wiring.ts';
import type { ArmCommitUpdate } from './resume-commit-arm.ts';
import type { OverlayHiddenBoundRoot } from './overlay-handoff.ts';
import type { RowBehaviorsRoot } from './fns/row-behaviors.ts';

declare const __MARKLESS_ROW_BEHAVIORS__: boolean;
declare const __MARKLESS_BLOCK_CANCELS__: boolean;
import type {
	ResumeAsyncBoundaryRecord,
	ResumeBranchRecord,
	ResumeDomElement,
	ResumePreparedCore,
	ResumeRuntimeInput,
} from './resume-types.ts';

type BehaviorRuntime = ReturnType<
	(typeof import('./resume-behaviors.ts'))['createBehaviorRuntime']
>;
type BranchRuntime = Awaited<ReturnType<(typeof import('./resume-branches.ts'))['wireBranches']>>;
type EventWiring = ReturnType<(typeof import('./resume-events.ts'))['createEventWiring']>;
type RuntimeShared = ReturnType<
	(typeof import('./resume-runtime-shared.ts'))['createResumeRuntimeShared']
>;

/**
 * The live-roster half, loaded through the app's own resume module.
 *
 * The `import()` specifier is NOT written here: every resumed page with a keyed
 * repeat runs this file, so naming the module would emit its chunk for all of
 * them. The app's resume module writes the loader, and only for a payload that
 * carries computed nodes - a page with none can hold no roster derivation, so
 * an absent loader means there is nothing to renumber.
 */
type RosterResumeHost = {
	readonly __marklessRosterResume?: () => Promise<typeof import('./fns/roster-resume.ts')>;
};

// The gate that keeps the roster chunk off a page with nothing to derive; the
// spelling is the compiler's, and fns/roster-resume.ts owns the reads that use it.
const ELEMENT_BINDING_SEGMENT = '/element:';

/**
 * Where the app's own emitted module leaves its overlay installer, and the whole
 * cost of elevation to an app that has no `overlay` mark: one optional call.
 *
 * A global rather than a module slot, and an installer rather than a loader,
 * because both alternatives put bytes in modules every app ships to carry a
 * capability most of them do not have - the same trap the `import()` specifier
 * itself is. The mark query and the import both live on the emitted side, so an
 * app without the capability pays for neither.
 */
type MarklessOverlayHost = {
	__marklessOverlay?: (root: Element) => Promise<(() => void) | undefined> | undefined;
};

/**
 * The hosts whose `hidden` attribute a payload record writes.
 *
 * This is the whole signal that separates a surface served open from an element
 * with no visibility gating at all - the served DOM spells both the same way.
 * Read off `domUpdates` rather than the DOM because the DOM cannot answer it.
 */
function hiddenBoundElements(
	view: ResumeRuntimeInput['view'],
	elementsByHostId: ResumePreparedCore['elementsByHostId'],
): ReadonlyArray<Element> {
	const bound: Element[] = [];
	for (const update of view.domUpdates) {
		if (update.target?.kind !== 'attribute' || update.target.name !== 'hidden') continue;
		const element = elementsByHostId.get(update.hostNodeId);
		if (element) bound.push(element as unknown as Element);
	}
	return bound;
}

export async function startResumeRuntime(input: {
	readonly runtimeInput: ResumeRuntimeInput;
	readonly prepared: ResumePreparedCore;
	readonly eventTypes: Set<string>;
	readonly getEvents: () => Promise<EventWiring>;
	readonly loadBehaviorRuntime: () => Promise<BehaviorRuntime>;
	readonly loadBranchRuntime: () => Promise<BranchRuntime>;
	readonly behaviorRuntime: () => BehaviorRuntime | undefined;
	readonly branchRuntime: () => BranchRuntime | undefined;
	readonly storeContainerSubscription: (release: () => void) => void;
	readonly disposeHost: (hostNodeId: string) => void;
	readonly commitArm: (
		boundary: ResumeAsyncBoundaryRecord,
		update: ArmCommitUpdate,
	) => Promise<void>;
	readonly prepareArmCommit: (
		boundary: ResumeAsyncBoundaryRecord,
		update: ArmCommitUpdate,
	) => Promise<() => Promise<void>>;
	// Receives the branch-runtime hooks built here (escalated-flip re-settle +
	// pending-flip hold) before any branch runtime loads.
	readonly connectBranchWiring: (wiring: {
		readonly resettleBoundary: (boundaryId: string) => Promise<DomJournalResult | void>;
		readonly holdPendingFlip: (graphNodeId: string) => boolean;
	}) => void;
	readonly connectAsyncBoundaryWiring: (wiring: () => Promise<AsyncBoundaryWiring>) => void;
	// Hosts of behaviors a served arm holds, activated once the runtime has started.
	readonly servedBehaviors: string[];
	readonly receiveSharedPatch: RuntimeShared['receiveSharedPatch'];
	readonly sharedPatchEventType: string;
	// Handed straight to the repeat runtime, which hands it to a component row's
	// bridge: the registrar a row born after boot registers its records through.
	readonly armRegistrationDeps: (
		records: import('./resume-commit-arm.ts').ArmCommitUpdate['armRecords'],
		servedBehaviors?: string[],
	) => Promise<import('./resume-commit-arm.ts').ArmRegistrationDeps>;
	readonly installArmEventType: (eventType: string) => void;
	readonly rowComponentHost: import('./fns/row-component-mint.ts').RowComponentMintHost;
}): Promise<() => AsyncBoundarySettleTracker | undefined> {
	const {
		runtimeInput,
		prepared,
		eventTypes,
		getEvents,
		loadBehaviorRuntime,
		loadBranchRuntime,
		storeContainerSubscription,
		disposeHost,
		receiveSharedPatch,
		sharedPatchEventType,
	} = input;
	const events = await getEvents();
	const rowEvents = (runtimeInput.view.keyedRepeats ?? []).flatMap((repeat) => repeat.rowEvents);
	const armEvents = (runtimeInput.view.branches ?? []).flatMap((branch) =>
		[...(branch.armRecords ?? []), branch.servedArmRecords].flatMap(
			(records): ReadonlyArray<{ readonly syncPolicy?: unknown }> => records?.events ?? [],
		),
	);
	await events.prepareSyncPolicy(runtimeInput.view.events, [...rowEvents, ...armEvents]);
	// A row that comes later may be pressed before it registers.
	if (typeof __MARKLESS_BLOCK_CANCELS__ === 'undefined' || __MARKLESS_BLOCK_CANCELS__)
		for (const event of rowEvents) if (event.syncPolicy) eventTypes.add(event.eventName);
	if (runtimeInput.applyDomJournal) {
		storeContainerSubscription(
			runtimeInput.graph.subscribeJournal(withRangeJournalCode(async (entries) => {
				await disposeRemovedAsyncRangeHosts(runtimeInput, prepared, entries, disposeHost);
				const branchRuntime = input.branchRuntime();
				if (branchRuntime) {
					await branchRuntime.disposeRemovedRangeHosts(
						entries,
						disposeHost,
						prepared.asyncBoundariesById,
					);
				}
				if (input.rowComponentHost.disposed?.()) return;
				if ((typeof __MARKLESS_BLOCK_CANCELS__ === 'undefined' || __MARKLESS_BLOCK_CANCELS__) && branchRuntime) {
					const flipped = flippedCancels(entries, branchRuntime.branchesById, rowEvents);
					if (flipped.length)
						return (await import('./resume-late-cancel.ts')).landHeldFlips(runtimeInput, prepared.elementsByHostId, flipped, async () => {
							await runtimeInput.applyDomJournal!(entries);
							await branchRuntime.materializeFlippedBranchArms(entries, (hostNodeId) =>
								input.behaviorRuntime()!.activateBehaviors(hostNodeId, { flush: false }),
							);
						});
				}
				await runtimeInput.applyDomJournal!(entries);
				await input
					.branchRuntime()
					?.materializeFlippedBranchArms(entries, (hostNodeId) =>
						input.behaviorRuntime()!.activateBehaviors(hostNodeId, { flush: false }),
					);
			})),
		);
	}
	if ((runtimeInput.view.keyedRepeats ?? []).length > 0) {
		// Rows drawn here add comments; an @if below keeps its served place.
		runtimeInput.root.__marklessComments ??= pageCommentCensus(runtimeInput.root, true);
		// Rows written straight into a boundary arm follow the arm each commit announces here.
		if (runtimeInput.view.keyedRepeats!.some((repeat) => repeat.branchArm))
			for (const boundary of prepared.asyncBoundariesById.values())
				(runtimeInput.root.__marklessBranchArms ??= new Map()).set(boundary.id, {
					arm: boundary.initiallyServedArm,
					start: boundary.startAnchor,
					end: boundary.endAnchor,
					listeners: new Set(),
				});
		const keyedRepeats = await import('./resume-keyed-repeats-lazy.ts');
		await keyedRepeats.primeKeyedRepeatCollections({
			graph: runtimeInput.graph,
			repeats: runtimeInput.view.keyedRepeats ?? [],
			computed: runtimeInput.state?.computed ?? [],
			root: runtimeInput.root,
			loadSymbol: runtimeInput.loadSymbol,
			elementHandles: prepared.elementHandles,
		});
		await runtimeInput.loadRepeatModules?.(runtimeInput.view.keyedRepeats!);
		if (typeof __MARKLESS_ROW_BEHAVIORS__ === 'undefined' || __MARKLESS_ROW_BEHAVIORS__)
			(runtimeInput.root as RowBehaviorsRoot).__marklessRowBehaviorsHost = {
				loadSymbol: runtimeInput.loadSymbol,
				getElementHandle: prepared.elementHandles.get,
			};
		await keyedRepeats.wireKeyedRepeats(
			{
				graph: runtimeInput.graph,
				view: runtimeInput.view,
				elementsByHostId: prepared.elementsByHostId,
				events,
				storeContainerSubscription,
				renderData: runtimeInput.renderData,
				root: runtimeInput.root,
			},
			input.rowComponentHost,
		);
	}
	// Not gated on a keyed repeat: a family whose parts are written flat has a
	// roster to derive against too, and it is resume itself that first makes the
	// roster live.
	if (
		(runtimeInput.state?.computed ?? []).some((computed) =>
			computed.dependencies?.some((dependency) =>
				dependency.graphNodeId.includes(ELEMENT_BINDING_SEGMENT),
			),
		)
	) {
		(await (globalThis as RosterResumeHost).__marklessRosterResume?.())?.wireRosterRevisions({
			graph: runtimeInput.graph,
			computed: runtimeInput.state?.computed ?? [],
			keyedRepeats: runtimeInput.view.keyedRepeats ?? [],
			storeContainerSubscription,
		});
	}
	let settleTracker: AsyncBoundarySettleTracker | undefined;
	// A page that served no @try still wires one an escalated @if renders later.
	let wiring: Promise<AsyncBoundaryWiring> | undefined;
	const wire = () =>
		(wiring ??= (async () => {
			const started = (await import('./resume-async-wiring.ts')).startAsyncBoundaries({
				asyncBoundariesById: prepared.asyncBoundariesById,
				graph: runtimeInput.graph,
				root: runtimeInput.root,
				loadSymbol: runtimeInput.loadSymbol,
				renderBranchHtml: runtimeInput.renderBranchHtml,
				renderAsyncBoundary: runtimeInput.renderAsyncBoundary,
				elementHandles: prepared.elementHandles,
				storeContainerSubscription,
				commitArm: input.commitArm,
				prepareArmCommit: input.prepareArmCommit,
				demandOnStart: runtimeInput.demandAsyncBoundaries === true,
			});
			settleTracker = started.settleTracker;
			return started;
		})());
	if (runtimeInput.view.asyncBoundaries.length > 0) await wire();
	input.connectAsyncBoundaryWiring(wire);
	for (const computed of runtimeInput.state?.computed ?? []) {
		if (
			computed.snapshot?.status === 'pending' &&
			(runtimeInput.view.asyncRunners?.[computed.graphNodeId] ||
				runtimeInput.view.asyncBoundaries.some((boundary) =>
					boundary.asyncReads.some(
						(read) =>
							read.graphNodeId === computed.graphNodeId && !!read.runnerSymbolId,
					),
				))
		) {
			runtimeInput.graph.read(computed.graphNodeId, ['status']);
		}
	}
	// After the wiring connects and pending runners start, so a served arm's nested @try registers into it as a committed arm's does.
	for (const boundary of prepared.asyncBoundariesById.values()) {
		const armRecords = boundary.armRecords as ArmCommitUpdate['armRecords'] | undefined;
		if (!armRecords || Array.isArray(armRecords)) continue;
		await (await import('./resume-commit-arm.ts')).registerArmRecordSet(
			await input.armRegistrationDeps(armRecords, input.servedBehaviors),
			input.installArmEventType,
			boundary,
			{ armRecords },
			undefined,
			// The page's records, registered at boot: only the arm's nested @try runners are defined from them.
			runtimeInput.state?.computed,
		);
	}
	// Branch-runtime hooks live here with the settle machinery they depend on;
	// the runtime core only carries their connection point.
	input.connectBranchWiring({
		// Escalated arm-scoped toggles (T104): re-run the boundary's settle path
		// with the current snapshot so the whole arm re-renders through commitArm.
		resettleBoundary: async (boundaryId): Promise<DomJournalResult | void> => {
			const boundary = prepared.asyncBoundariesById.get(boundaryId);
			if (!boundary?.updateSymbolId || boundary.runnerGraphNodeId === null) return;
			const { settleAsyncBoundaryRange } = await import('./resume-async-wiring.ts');
			return settleAsyncBoundaryRange(
				{
					graph: runtimeInput.graph,
					root: runtimeInput.root,
					loadSymbol: runtimeInput.loadSymbol,
					renderBranchHtml: runtimeInput.renderBranchHtml,
					renderAsyncBoundary: runtimeInput.renderAsyncBoundary,
					elementHandles: prepared.elementHandles,
					commitArm: input.commitArm,
					prepareArmCommit: input.prepareArmCommit,
					settleTracker,
				},
				boundary,
				runtimeInput.graph.read(boundary.runnerGraphNodeId, []),
				undefined,
				true,
			);
		},
		// Spec D8: a branch flip whose deciding test read goes THROUGH an async
		// computed that is re-running holds its prior arm — the pending snapshot
		// has no value, so the test would evaluate lies; the boundary's settle
		// re-commit renders the truthful arm.
		holdPendingFlip: (graphNodeId) =>
			runtimeInput.graph.read(graphNodeId, ['status']) === 'pending' &&
			[...prepared.asyncBoundariesById.values()].some((boundary) =>
				boundary.asyncReads.some((read) => read.graphNodeId === graphNodeId),
			),
	});
	if (runtimeInput.view.events.some((event) => event.eventName === PROTOCOL_VISIBLE_EVENT_NAME)) {
		const behaviors = await loadBehaviorRuntime();
		behaviors.installVisibilityObserver();
		behaviors.installRemovalObserver();
	}
	if ((runtimeInput.view.branches ?? []).length > 0) {
		const branches = await loadBranchRuntime();
		// Served branch records register against the branch's live anchor pair.
		let registerArm: typeof import('./resume-commit-arm.ts').registerArmRecordSet | undefined;
		for (const branch of branches.branchesById.values()) {
			const armRecords = branch.servedArmRecords;
			if (!armRecords) continue;
			registerArm ??= (await import('./resume-commit-arm.ts')).registerArmRecordSet;
			await registerArm(
				await input.armRegistrationDeps(armRecords),
				input.installArmEventType,
				branch,
				{ armRecords },
			);
		}
	}
	// Pay-per-use in two stages, because fetching less is not the same as shipping
	// less. The chunk is EMITTED only for an app the compiler recorded an `overlay`
	// demand for: that app's own module is the ONLY place the `import()` specifier
	// is written, because a specifier in this module - which every app loads -
	// makes every app ship the chunk. It is then FETCHED only once a root turns out
	// to carry a marked element, which is why the installer takes the root and
	// answers `undefined` for a root with no mark on it.
	const installOverlay = (globalThis as MarklessOverlayHost).__marklessOverlay;
	if (installOverlay) {
		// The installer's own gate is the mark query; this scan is behind the same
		// `undefined` an app with no `overlay` demand already answers, so a page
		// without elevation walks no records.
		(runtimeInput.root as unknown as OverlayHiddenBoundRoot).__marklessOverlayHiddenBound =
			hiddenBoundElements(runtimeInput.view, prepared.elementsByHostId);
		const overlayTeardown = await installOverlay(runtimeInput.root as unknown as Element);
		if (overlayTeardown) storeContainerSubscription(overlayTeardown);
	}
	// Container capture listeners see every DOM event of a registered type,
	// including non-markless ones (router links): unmatched must pass through.
	const dispatchCaptured = (event: Parameters<typeof events.dispatch>[0]) =>
		events.dispatch(event, { ignoreUnmatched: true });
	// Another listener owns dispatch and forwards after an await, so the policy runs from one of the runtime's own.
	if (runtimeInput.root.__marklessDelegatedDispatch)
		for (const eventType of eventTypes) {
			runtimeInput.root.addEventListener?.(eventType, events.applySyncPolicy, { capture: true });
			storeContainerSubscription(() =>
				runtimeInput.root.removeEventListener?.(eventType, events.applySyncPolicy, { capture: true }),
			);
		}
	if (!runtimeInput.root.__marklessDelegatedDispatch)
		for (const eventType of eventTypes) {
			runtimeInput.root.addEventListener?.(eventType, dispatchCaptured, { capture: true });
			// The wrapper has its own identity; pair removal with registration so
			// dispose drops these listeners too.
			storeContainerSubscription(() =>
				runtimeInput.root.removeEventListener?.(eventType, dispatchCaptured, {
					capture: true,
				}),
			);
		}
	// Preload listeners are per container, not per wiring: staged trigger groups
	// build several wirings on one root. Its own marker, never the dispatch one -
	// the inline resumer sets that, and the runtime still owes this root a listener.
	const preloadHost = runtimeInput.root as typeof runtimeInput.root & {
		__marklessPreloadArmed?: boolean;
	};
	if (!preloadHost.__marklessPreloadArmed) {
		preloadHost.__marklessPreloadArmed = true;
		events.armFocusPreload();
		storeContainerSubscription(() => {
			events.releaseFocusPreload();
			preloadHost.__marklessPreloadArmed = undefined;
		});
	}
	// The focus that woke this runtime fired its focusin before the wiring existed.
	events.preloadFocusKeySymbols(marklessActiveElement(runtimeInput.root));
	if ((runtimeInput.graph.listSharedDefinitions?.() ?? []).length > 0) {
		runtimeInput.root.addEventListener?.(sharedPatchEventType, receiveSharedPatch, {
			capture: true,
		});
		storeContainerSubscription(() =>
			runtimeInput.root.removeEventListener?.(sharedPatchEventType, receiveSharedPatch, {
				capture: true,
			}),
		);
	}
	// A getter: the tracker is created when the first @try is wired, which can be after start.
	return () => settleTracker;
}

async function disposeRemovedAsyncRangeHosts(
	input: ResumeRuntimeInput,
	prepared: ResumePreparedCore,
	entries: ReadonlyArray<DomJournalEntry>,
	disposeHost: (hostNodeId: string) => void,
): Promise<void> {
	for (const entry of entries) {
		if (entry.type !== 'removeRange' || !entry.locator.startsWith('async-boundary:')) continue;
		const boundary = prepared.asyncBoundariesById.get(
			entry.locator.slice('async-boundary:'.length),
		);
		if (!boundary) continue;
		const removed = elementsBetweenAnchors(
			input.root,
			boundary.startAnchor,
			boundary.endAnchor,
		);
		for (const id of hostIdsInsideRemovedElements(prepared.elementsByHostId, removed))
			disposeHost(id);
	}
}

// The resume DOM surface deliberately names only what resume writes to; the
// focused element is read straight off the host document instead.
function marklessActiveElement(root: ResumeDomElement): ResumeDomElement | null {
	const owner = root.ownerDocument as { readonly activeElement?: unknown } | undefined;
	const active = owner?.activeElement;
	return active && (active as ResumeDomElement).nodeType === 1
		? (active as ResumeDomElement)
		: null;
}

// The branches these entries flip whose arms hold a handler that cancels, their own or a row's.
function flippedCancels(
	entries: ReadonlyArray<DomJournalEntry>,
	branchesById: ReadonlyMap<string, ResumeBranchRecord>,
	rowEvents: ReadonlyArray<{ readonly syncPolicy?: unknown }>,
): ResumeBranchRecord[] {
	const rowsCancel = rowEvents.some((event) => event.syncPolicy);
	return entries.flatMap((entry) => {
		const branch =
			entry.type === 'insertRange' && branchesById.get(entry.locator.slice('branch:'.length, -':start'.length));
		return branch &&
			branch.armRecords?.some(
				(arm) => (rowsCancel && arm.repeatParents?.length) || arm.events.some((event) => event.syncPolicy),
			)
			? [branch]
			: [];
	});
}
