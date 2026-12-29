import { hasLiveSharedDefinitions } from '../../serializer/src/protocol/shared-instances.ts';
import { markupNodes } from './markup-nodes.ts';
import {
	PROTOCOL_EVENT_ACTION_KIND,
	PROTOCOL_VISIBLE_EVENT_NAME,
	protocolEventActionKind,
	type ProtocolEventActionKind,
	type ProtocolEventRecord,
	type ProtocolStatePayload,
	type ProtocolViewPayload,
} from '@markless/serializer/protocol';
import type { DomJournalEntry } from '@markless/runtime';
import type { RuntimeGraph } from '@markless/runtime';
import { applyDirectJournalEntries } from './dom-journal-direct.ts';
import { isDirectJournalEntry, loadRangeJournal } from './dom-journal-load.ts';
import type { CsrRenderContainer, CsrRenderOptions, CsrRenderOutput } from './render.ts';
import { marklessInstanceScopedLoadSymbol } from './fns/instance-scope.ts';
import {
	runSyncPolicyActions,
	type SyncPolicyGraph,
} from './inline/sync-policy-core.ts';
import { registerServedArmEventRecords } from './resume-arm-records.ts';
import type {
	ResumeArmRegistration,
	ResumeAsyncBoundaryPayload,
	ResumeDispatchOptions,
} from './resume-types.ts';
import type { DrawnPage } from './resume-behaviors.ts';
import type { ResumeRuntime, ResumeRuntimeInput, ResumeSymbol } from './resume.ts';
import type { RowBehaviorsRoot } from './fns/row-behaviors.ts';
import type { BrowserDrawnRoot } from './fns/late-cancel.ts';

declare const __MARKLESS_ROW_BEHAVIORS__: boolean;
declare const __MARKLESS_BLOCK_CANCELS__: boolean;
import { reportRuntimeErrorToHost } from './runtime-error-reporting.ts';
import {
	marklessControlEditsRead,
	marklessNoteArrivingControlEdits,
} from './control-edit-hold.ts';
// Installed by a compiled module whose analysis found attach or onVisible.
type BehaviorsHost = { readonly __marklessBehaviors?: () => Promise<typeof import('./fns/behaviors.ts')> };

declare const __MARKLESS_DEV_ENABLED__: boolean;

type ExecutionLogGlobal = typeof globalThis & {
	__mxLog?: Set<string>;
	__mxLoadLog?: () => Promise<{
		readonly logMarklessRenderSummary?: (input?: unknown) => unknown;
	}>;
};

// Installed by a compiled module whose state declares a non-widget shared(); no module every app loads names it.
type SharedInstancesHost = {
	readonly __marklessSharedInstances?: () => Promise<typeof import('./fns/shared-start.ts')>;
};

export async function renderCsrRuntime(input: {
	readonly output: CsrRenderOutput;
	readonly options: CsrRenderOptions;
	/** Puts the page in place once it can take events; behaviors run after it, or never when it answers false. */
	readonly mount?: (container: CsrRenderContainer) => Promise<boolean>;
}): Promise<CsrRenderContainer> {
	const { output, options } = input;
	if (typeof __MARKLESS_DEBUG_ENABLED__ !== 'undefined' && __MARKLESS_DEBUG_ENABLED__)
		void import('./debug-channel.ts')
			.then((debug) =>
				debug.__marklessDebugStartContainer(
					output.root,
					'csr',
					false,
				),
			)
			.catch(() => {});
	// Keep the graph and full runtime demand-loaded until interaction.
	const state = output.state ?? emptyStatePayload();
	const view = output.view ?? emptyViewPayload();
	const loadSymbol = withCsrCallbackSymbols(
		heldSymbolLoader(
			marklessInstanceScopedLoadSymbol(
				output.loadSymbol ?? options.loadSymbol ?? missingLoadSymbol,
			),
		),
		view,
	);

	const graphBehaviors = view.behaviors.filter((behavior) => behavior.usesGraph);
	let graph: RuntimeGraph | undefined;
	let runtime: ResumeRuntime | undefined;
	let starting: Promise<ResumeRuntime> | undefined;
	let disposed = false;
	let rowsMounted: (() => void) | undefined;
	type CsrDispatch = (
		event: NonNullable<Parameters<ResumeRuntime['dispatch']>[0]>,
		options?: Parameters<ResumeRuntime['dispatch']>[1],
	) => Promise<void>;
	let dispatchHandler: CsrDispatch;
	let dispatchTail = Promise.resolve();
	// Events start in order, but a handler awaiting its own work does not hold the next one.
	const dispatchQueued: CsrDispatch = (event, dispatchOptions) => {
		let release!: () => void;
		const started = new Promise<void>((resolve) => (release = resolve));
		// A queued dispatch can reach its turn after teardown; the container it
		// was aimed at is gone, so it has nothing left to run.
		const dispatch = async () => {
			if (disposed) return undefined;
			output.root.__marklessReleaseDispatch = release;
			return dispatchHandler(event, dispatchOptions);
		};
		const next = dispatchTail.then(dispatch, dispatch);
		next.then(release, release);
		dispatchTail = started;
		return next;
	};
	if (
		(typeof __MARKLESS_ROW_BEHAVIORS__ === 'undefined' || __MARKLESS_ROW_BEHAVIORS__) &&
		view.keyedRepeats?.some((repeat) => repeat.rowBehaviors)
	)
		Object.assign(output.root, {
			__marklessRowsBuilt: true,
			__marklessMounted: new Promise<void>((resolve) => (rowsMounted = resolve)),
		} satisfies RowBehaviorsRoot);
	const cleanup: Array<() => void> = [];
	const demandRuntime = async (): Promise<ResumeRuntime> => {
		if (!starting)
			starting = (async () => {
				graph =
					output.graph ??
					(await createFullRuntimeGraph({
						state,
						view,
						root: output.root,
						loadSymbol,
						hasAuthoredState: !!output.state,
					}));
				const { createResumeRuntime } = await import('./resume.ts');
				// A page taken away while this code loaded has no element left to find.
				const runtimeView = disposed
					? emptyViewPayload()
					: { ...view, behaviors: graphBehaviors };
				const applyDomJournal =
					options.applyDomJournal ??
					((entries: ReadonlyArray<DomJournalEntry>) =>
						applyDefaultCsrDomJournal(entries, runtime!, () => disposed));
				runtime = createResumeRuntime({
					root: output.root,
					graph,
					state,
					view: runtimeView,
					liveHostNodes: output.liveHostNodes,
					loadSymbol,
					createVisibilityObserver: options.createVisibilityObserver,
					createRemovalObserver: options.createRemovalObserver,
					applyDomJournal,
					renderBranchHtml: options.renderBranchHtml ?? globalDocumentBranchHtml(),
					demandAsyncBoundaries: true,
					delegatedTriggers,
					renderData: output.renderData,
				});
				if (disposed) runtime.dispose();
				// Taken away during the start, the page has no elements left for it to find.
				await runtime.start().catch((error: unknown) => {
					if (!disposed) throw error;
				});
				dispatchHandler = (event, dispatchOptions) =>
					runtime!.dispatch(event, dispatchOptions);
				if (disposed) return runtime;
				if (typeof __MARKLESS_BLOCK_CANCELS__ === 'undefined' || __MARKLESS_BLOCK_CANCELS__)
					(output.root as BrowserDrawnRoot).__marklessDrawn = {
						view,
						graph,
						runtime,
						listen: delegatedTriggers.registerRowEventName,
					};
				return runtime;
			})();
		return starting;
	};
	dispatchHandler = async (event, dispatchOptions) =>
		(await demandRuntime()).dispatch(event, dispatchOptions);
	const deferredRuntime: ResumeRuntime = {
		start: async () => void (await demandRuntime()),
		async dispatch(event, dispatchOptions) {
			if (!event) return;
			await dispatchQueued(event, dispatchOptions);
		},
		async activateBehaviors(hostNodeId) {
			await (await demandRuntime()).activateBehaviors(hostNodeId);
		},
		getElement(hostNodeId) {
			return runtime?.getElement(hostNodeId) ?? output.liveHostNodes?.get(hostNodeId);
		},
		getAsyncBoundary(boundaryId) {
			return runtime?.getAsyncBoundary(boundaryId);
		},
		getBranch(branchId) {
			return runtime?.getBranch(branchId);
		},
		disposeHost(hostNodeId) {
			runtime?.disposeHost(hostNodeId);
		},
		dispose() {
			disposed = true;
			delegatedTriggers.dispose();
			for (const release of cleanup.splice(0).reverse()) release();
			runtime?.dispose();
			if (typeof __MARKLESS_BLOCK_CANCELS__ === 'undefined' || __MARKLESS_BLOCK_CANCELS__)
				(output.root as BrowserDrawnRoot).__marklessDrawn = undefined;
		},
		// Without a served @try or a started runtime nothing can be settling, so a route swap stays demand-loaded.
		whenAsyncBoundariesSettled: async () => {
			if (view.asyncBoundaries.length === 0 && !runtime) return;
			await (await demandRuntime()).whenAsyncBoundariesSettled?.();
		},
		holdPendingSettleCommits: async (ms) => {
			if (view.asyncBoundaries.length === 0 && !runtime) return;
			await (await demandRuntime()).holdPendingSettleCommits?.(ms);
		},
	};
	const syncPolicyGraph: SyncPolicyGraph = {
		// The graph is demand-loaded, so a policy read before the first dispatch
		// answers off the values the mount seeded its cells with.
		read: (graphNodeId, path) =>
			graph
				? graph.read(graphNodeId, path)
				: readSeededStateValue(state, graphNodeId, path),
	};
	const delegatedTriggers = installDelegatedTriggers(
		output,
		view,
		dispatchQueued,
		syncPolicyGraph,
		loadSymbol,
	);
	// A dev server serves the runtime as many files, too slow to start it on the drag itself: a build has it in time.
	if (
		import.meta.env?.DEV &&
		[...view.events, ...rowEventRepeats(view).flatMap((repeat) => repeat.rowEvents)].some(
			({ eventName }) => eventName === 'dragstart',
		)
	)
		output.root.addEventListener?.(
			'pointerover',
			// The dispatch that needs the runtime reports a failed start.
			() => void demandRuntime().catch(() => {}),
			{ capture: true, once: true },
		);
	if (typeof __MARKLESS_BLOCK_CANCELS__ === 'undefined' || __MARKLESS_BLOCK_CANCELS__)
		(output.root as BrowserDrawnRoot).__marklessDrawn = {
			view,
			graph: syncPolicyGraph,
			anchors: output.structure?.anchors,
		};
	const claimPaintedArm = registerServedArmEventRecords(
		output.root,
		view.asyncBoundaries as ReadonlyArray<ResumeAsyncBoundaryPayload>,
		delegatedTriggers.registerEventRecord,
		(view.branches ?? []) as Parameters<typeof registerServedArmEventRecords>[3],
		(branch) => paintedBranchArm(branch as PaintedBranch, state),
	);
	// Once the runtime runs, it owns the arms and may have flipped the one painted at mount.
	if (claimPaintedArm)
		delegatedTriggers.claimTargets(
			(target) => runtime || claimPaintedArm.claim(target),
			claimPaintedArm.eventNames,
		);
	// Only the runtime finds row and painted-arm hosts, so their visible records start it.
	if (
		claimPaintedArm?.eventNames.includes(PROTOCOL_VISIBLE_EVENT_NAME) ||
		rowEventRepeats(view).some((repeat) =>
			repeat.rowEvents.some((event) => event.eventName === PROTOCOL_VISIBLE_EVENT_NAME),
		)
	)
		void import('./fns/visible-trigger.ts').then((trigger) =>
			trigger.onceMarklessVisible(output.root, () => void deferredRuntime.start()),
		);
	if (hasLiveSharedDefinitions(state))
		(
			await (globalThis as SharedInstancesHost).__marklessSharedInstances?.()
		)?.registerDormantContainer(
			output.root,
			state,
			() => void (disposed || deferredRuntime.start()),
		);
	if (typeof __MARKLESS_DEBUG_ENABLED__ !== 'undefined' && __MARKLESS_DEBUG_ENABLED__)
		await registerDelegatedTriggerDebug(output, view);
	if ((globalThis as ExecutionLogGlobal).__mxLog) await marklessLogCsrSummary();
	const container = Object.defineProperty(
		{
			phase: 'csr' as const,
			root: output.root,
			runtime: deferredRuntime,
		},
		'graph',
		{
			enumerable: true,
			get() {
				if (!graph) throw new Error('MARKLESS_CSR_GRAPH_NOT_DEMANDED');
				return graph;
			},
		},
	) as CsrRenderContainer;
	if ((await input.mount?.(container)) === false || disposed) return container;
	rowsMounted?.();
	await activateBehaviorsOnMount(output, view, output.loadBehaviorSymbol ?? loadSymbol, {
		cleanup,
		isGone: () => disposed,
	});
	for (const hostNodeId of new Set(graphBehaviors.map((behavior) => behavior.hostNodeId))) {
		if (disposed) break;
		await (await demandRuntime()).activateBehaviors(hostNodeId, { again: false });
	}
	if (
		!disposed &&
		(typeof __MARKLESS_ROW_BEHAVIORS__ === 'undefined' || __MARKLESS_ROW_BEHAVIORS__) &&
		view.keyedRepeats?.some((repeat) => repeat.rowBehaviors)
	)
		await demandRuntime();
	return container;
}

async function registerDelegatedTriggerDebug(
	output: CsrRenderOutput,
	view: ProtocolViewPayload,
): Promise<void> {
	const debug = await import('./debug-channel.ts');
	debug.__marklessDebugStartContainer(output.root, 'csr', false);
	for (const record of view.events) {
		if (record.eventName === PROTOCOL_VISIBLE_EVENT_NAME) continue;
		const element =
			output.liveHostNodes?.get(record.hostNodeId) ??
			(view.locators.length === 1 && view.locators[0]?.hostNodeId === record.hostNodeId
				? output.root
				: undefined);
		if (!element) continue;
		debug.__marklessDebugRecordInteraction(
			output.root,
			element,
			record.eventName,
			{
				kind: 'delegated-csr',
				source: 'chunk-event',
				hostNodeId: record.hostNodeId,
				symbolIds: record.symbolIds ?? [],
			},
		);
	}
}

// Only a page with a behavior whose inputs never change loads the behavior runtime here.
async function activateBehaviorsOnMount(
	output: CsrRenderOutput,
	view: ProtocolViewPayload,
	loadSymbol: ResumeRuntimeInput['loadSymbol'],
	page: DrawnPage,
): Promise<void> {
	const runsOnce = view.behaviors.some((behavior) => behavior.symbolId && !behavior.usesGraph);
	if (!runsOnce) return;
	const behaviors = await (globalThis as BehaviorsHost).__marklessBehaviors!();
	await behaviors.activateAuthoredBehaviors(output, view, loadSymbol, page);
}

async function marklessLogCsrSummary(): Promise<void> {
	const global = globalThis as ExecutionLogGlobal;
	try {
		const log = await global.__mxLoadLog?.();
		await log?.logMarklessRenderSummary?.();
	} catch {
		// Execution logging is observability only; render must not depend on it.
	}
}

// Focus reaches an element before any key event can, so a record naming one of
// these is a handler the page is about to need. Restated here rather than
// shared: a module of its own is a chunk on the resume path's dispatch census.
// A pointer crosses onto a control before it presses it, and Safari focuses no
// button on click - so hover, not focus, is what reliably precedes a first press.
// A focused control still reaches these through Enter and Space.
const PRESS_EVENT_NAMES = ['click', 'pointerdown', 'pointerup'];
// The two lists are written out rather than spread together: they are read on
// every focusin, so they are built once, and the caller only ever iterates them.
const FOCUS_PRELOAD_EVENT_NAMES = [
	'keydown',
	'keyup',
	'keypress',
	'click',
	'pointerdown',
	'pointerup',
];
const EDITABLE_PRELOAD_EVENT_NAMES = [
	'keydown',
	'keyup',
	'keypress',
	'beforeinput',
	'input',
	'change',
	'click',
	'pointerdown',
	'pointerup',
];

function focusPreloadEventNames(element: {
	readonly tagName?: unknown;
	readonly isContentEditable?: unknown;
}): ReadonlyArray<string> {
	const tagName = typeof element.tagName === 'string' ? element.tagName.toUpperCase() : '';
	return element.isContentEditable === true ||
		tagName === 'INPUT' ||
		tagName === 'TEXTAREA' ||
		tagName === 'SELECT'
		? EDITABLE_PRELOAD_EVENT_NAMES
		: FOCUS_PRELOAD_EVENT_NAMES;
}

function isFocusPreloadEventName(eventName: string): boolean {
	return EDITABLE_PRELOAD_EVENT_NAMES.includes(eventName);
}

function installDelegatedTriggers(
	output: CsrRenderOutput,
	view: ProtocolViewPayload,
	dispatch: (
		event: NonNullable<Parameters<ResumeRuntime['dispatch']>[0]>,
		dispatchOptions?: ResumeDispatchOptions,
	) => Promise<void>,
	syncPolicyGraph: SyncPolicyGraph,
	loadSymbol: ResumeRuntimeInput['loadSymbol'],
): {
	readonly registerEventRecord: (element: object, record: ProtocolEventRecord) => void;
	readonly registerRowEventName: (eventName: string) => void;
	readonly claimTargets: (
		claim: (target: unknown) => unknown,
		eventNames: ReadonlyArray<string>,
	) => void;
	readonly dispose: () => void;
} {
	let claim: ((target: unknown) => unknown) | undefined;
	// One capture listener remains the container's dispatch authority.
	output.root.__marklessDelegatedDispatch = true;
	const recordsByElement = new Map<object, Map<string, ProtocolEventRecord>>();
	const rowEventNames = new Set(
		rowEventRepeats(view).flatMap((repeat) => repeat.rowEvents.map((event) => event.eventName)),
	);
	type RowNode = { readonly parentElement?: unknown; readonly childNodes?: ArrayLike<RowNode> };
	// A row's handlers are wired when the runtime first starts, after the gesture that starts it has returned.
	const rowPolicy = (row: RowNode, type: string, path: ReadonlyArray<unknown>) => {
		for (const repeat of rowEventRepeats(view))
			if (row.parentElement === output.liveHostNodes?.get(repeat.parentHostNodeId))
				for (const { arm, eventName, hostPath, syncPolicy } of repeat.rowEvents) {
					let host: RowNode | undefined = row;
					for (const index of hostPath) host = host?.childNodes?.[index];
					// With an arm the path counts from the row's @if, not from the row.
					if (!arm && syncPolicy && eventName === type && path.includes(host))
						return syncPolicy;
				}
	};
	const releases: Array<() => void> = [];
	const installedEventNames = new Set<string>();
	type DelegatedEvent = NonNullable<Parameters<ResumeRuntime['dispatch']>[0]>;
	type DelegatedRoute = (
		event: DelegatedEvent,
		dispatchOptions?: ResumeDispatchOptions,
	) => Promise<void>;
	const routes: Partial<Record<string, DelegatedRoute>> = {
		[PROTOCOL_EVENT_ACTION_KIND.event]: dispatch,
		[PROTOCOL_EVENT_ACTION_KIND.externalDelegate]: async () => {},
	} satisfies Record<ProtocolEventActionKind, DelegatedRoute>;
	const installEventListener = (eventName: string) => {
		if (installedEventNames.has(eventName)) return;
		installedEventNames.add(eventName);
		const route = async (event: DelegatedEvent, retried?: boolean): Promise<void> => {
			// A row event name is listened for on behalf of rows that may not exist
			// yet, so this listener takes every event of that name, named or not.
			let named = false;
			let syncPolicyApplied = false;
			claim?.(event.target);
			let actionKind: ProtocolEventActionKind | undefined;
			// The press-time path: an earlier listener may already have taken the target out.
			const path = event.composedPath?.() || [];
			for (
				let index = 0, element = event.target;
				element && !actionKind;
				element = path[++index] || element.parentElement || null
			) {
				const record = recordsByElement.get(element)?.get(event.type);
				if (record) {
					actionKind = protocolEventActionKind(record);
					named = true;
					event.__marklessPressPath ??= [element];
				}
				// The browser reads defaultPrevented when this dispatch returns, and the handler module is still being fetched then.
				const policy = record
					? actionKind === PROTOCOL_EVENT_ACTION_KIND.event && record.syncPolicy
					: !syncPolicyApplied && rowPolicy(element as RowNode, event.type, path);
				if (policy) {
					marklessControlEditsRead(event);
					runSyncPolicyActions(
						policy,
						syncPolicyGraph,
						event,
					);
					syncPolicyApplied = true;
				}
			}
			// This container listener exists for whichever element registered the
			// record; a sibling with no record of its own is simply not ours.
			if (!actionKind && rowEventNames.has(event.type))
				actionKind = PROTOCOL_EVENT_ACTION_KIND.event;
			if (!actionKind) {
				const pending = [
					...((output.root as { __marklessArmRegistering?: Set<ResumeArmRegistration> })
						.__marklessArmRegistering ?? []),
				].filter((entry) => entry.holds(event.target));
				return !retried && pending.length
					? Promise.all(pending.map((entry) => entry.settled)).then(() => route(event, true))
					: undefined;
			}
			const action = routes[actionKind];
			// Fail-closed on a record this runtime cannot route, on the same dev
			// gate this guard has always carried.
			if (!action) {
				if (typeof __MARKLESS_DEV_ENABLED__ === 'undefined' || __MARKLESS_DEV_ENABLED__)
					throw unroutedDelegatedTriggerError(actionKind);
				return;
			}
			// The walk runs after the browser has reset cancelBubble, so the stop is read now.
			await action(event, {
				ignoreUnmatched: !named,
				syncPolicyAlreadyApplied: syncPolicyApplied,
				propagationStopped: event.cancelBubble === true,
			});
		};
		// addEventListener drops the returned promise, so a rejection would escape
		// the flush unhandled: contain it here and report it instead.
		const listener = (event: DelegatedEvent) => {
			// Read now: Firefox answers null to a handler that is the first to read it once this listener has returned.
			void (event as { readonly dataTransfer?: unknown }).dataTransfer;
			// A row placed before its records register takes edits a waiting route has not dispatched yet.
			const releaseControlEdits = marklessNoteArrivingControlEdits(event);
			return route(event)
				.catch((error) =>
					reportRuntimeErrorToHost(error, {
						phase: 'event',
						eventName: event.type,
						selector: delegatedTargetTag(event.target),
					}),
				)
				.finally(releaseControlEdits);
		};
		output.root.addEventListener?.(eventName, listener, { capture: true });
		releases.push(() =>
			output.root.removeEventListener?.(eventName, listener, { capture: true }),
		);
	};
	// Focus lands before any key can, so the focused element's key records name
	// the handler modules this page is about to need. Fetch only; never dispatch.
	const preloadedSymbolIds = new Set<string>();
	const preloadSymbolsFor = (
		target: DelegatedEvent['target'],
		namesFor: (element: NonNullable<DelegatedEvent['target']>) => ReadonlyArray<string>,
	) => {
		claim?.(target);
		for (
			let element: DelegatedEvent['target'] = target;
			element;
			element = element.parentElement ?? null
		) {
			const records = recordsByElement.get(element);
			if (records)
				for (const eventName of namesFor(element)) {
					for (const symbolId of records.get(eventName)?.symbolIds ?? []) {
						if (preloadedSymbolIds.has(symbolId)) continue;
						preloadedSymbolIds.add(symbolId);
						void Promise.resolve(loadSymbol(symbolId)).catch(() => {});
					}
				}
			if ((element as object) === (output.root as object)) break;
		}
	};
	const installedPreloadTriggers = new Set<string>();
	const installPreloadTrigger = (
		triggerName: string,
		namesFor: (element: NonNullable<DelegatedEvent['target']>) => ReadonlyArray<string>,
	) => {
		if (installedPreloadTriggers.has(triggerName)) return;
		installedPreloadTriggers.add(triggerName);
		const listener = (event: DelegatedEvent) => preloadSymbolsFor(event.target, namesFor);
		output.root.addEventListener?.(triggerName, listener, { capture: true });
		releases.push(() =>
			output.root.removeEventListener?.(triggerName, listener, { capture: true }),
		);
	};
	const installEventNames = (eventName: string) => {
		installEventListener(eventName);
		if (isFocusPreloadEventName(eventName))
			installPreloadTrigger('focusin', focusPreloadEventNames);
		// pointerenter does not bubble, so a delegated listener would only ever see
		// the container's own crossing.
		if (PRESS_EVENT_NAMES.includes(eventName))
			installPreloadTrigger('pointerover', () => PRESS_EVENT_NAMES);
	};
	const registerEventRecord = (element: object, record: ProtocolEventRecord) => {
		const records = recordsByElement.get(element) ?? new Map<string, ProtocolEventRecord>();
		if (records.get(record.eventName) === record) return;
		records.set(record.eventName, record);
		recordsByElement.set(element, records);
		installEventNames(record.eventName);
		if (record.eventName === PROTOCOL_VISIBLE_EVENT_NAME)
			void import('./fns/visible-trigger.ts').then((trigger) =>
				trigger.queueMarklessVisibleHost(output.root, element),
			);
	};
	for (const record of view.events) {
		const element =
			output.liveHostNodes?.get(record.hostNodeId) ??
			(view.locators.length === 1 && view.locators[0]?.hostNodeId === record.hostNodeId
				? output.root
				: undefined);
		if (!element) continue;
		registerEventRecord(element, record);
	}
	for (const eventName of rowEventNames) installEventListener(eventName);
	return {
		registerEventRecord,
		registerRowEventName(eventName) {
			rowEventNames.add(eventName);
			installEventListener(eventName);
		},
		claimTargets(next, eventNames) {
			claim = next;
			for (const eventName of eventNames) installEventNames(eventName);
		},
		dispose() {
			for (const release of releases.splice(0)) release();
		},
	};
}

function rowEventRepeats(view: ProtocolViewPayload) {
	return [
		...(view.keyedRepeats ?? []),
		...(view.branches ?? []).flatMap((branch) => branch.servedArmRecords?.keyedRepeats ?? []),
	];
}

// A record matched the element but its action kind names no route: the payload
// and this runtime disagree, which is a defect rather than a stray event.
function unroutedDelegatedTriggerError(actionKind: string): Error {
	const code = 'MARKLESS_CSR_DELEGATED_TRIGGER_UNMATCHED';
	const error = new Error(`${code}: event record names no ${actionKind} route`) as Error &
		Record<string, unknown>;
	error.name = 'RuntimeResumeError';
	error.code = code;
	error.phase = 'event';
	error.dispatchModuleId = 'web:render-csr';
	return error;
}

type PaintedBranch = {
	readonly takenArm?: number;
	readonly testReads?: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly path: ReadonlyArray<string>;
	}>;
	readonly armTests?: ReadonlyArray<unknown>;
};

// resume-branches' arm choice, read off the seeded values because the graph is not built yet.
function paintedBranchArm(branch: PaintedBranch, state: ProtocolStatePayload): number | undefined {
	if (typeof branch.takenArm === 'number') return branch.takenArm;
	const read = branch.testReads?.[0];
	if (!read) return undefined;
	const value = readSeededStateValue(state, read.graphNodeId, read.path);
	if (!branch.armTests) return value ? 0 : 1;
	const arm = branch.armTests.findIndex((test) => test !== null && test === value);
	return arm >= 0 ? arm : branch.armTests.indexOf(null);
}

// Live-channel values only: a served cell's encoded `value` is an envelope, and
// an envelope object is truthy whatever it wraps.
function readSeededStateValue(
	state: ProtocolStatePayload,
	graphNodeId: string,
	path: ReadonlyArray<string> = [],
): unknown {
	const seeded =
		state.cells.find((cell) => cell.graphNodeId === graphNodeId) ??
		state.computed.find((computed) => computed.graphNodeId === graphNodeId);
	let value = seeded?.directValue;
	for (const key of path) {
		if (value === null || typeof value !== 'object') return undefined;
		value = (value as Record<string, unknown>)[key];
	}
	return value;
}

function delegatedTargetTag(target: { readonly tagName?: unknown } | null | undefined): string {
	return typeof target?.tagName === 'string' ? target.tagName.toLowerCase() : 'element';
}

async function applyDefaultCsrDomJournal(
	entries: ReadonlyArray<DomJournalEntry>,
	runtime: ResumeRuntime,
	disposed: () => boolean,
): Promise<void> {
	// Loaded before any entry applies, so a text and the branch beside it land in one task.
	const journal = entries.every(isDirectJournalEntry) ? undefined : await loadRangeJournal();
	if (disposed()) return;
	const deferred = applyDirectJournalEntries(entries, (locator) => runtime.getElement(locator));
	if (deferred.length === 0) return;
	journal!.applyDomJournalEntries(deferred, {
		resolveTarget(locator) {
			const rangeAnchor = /^(branch|async-boundary):(.+?):(start|end)$/.exec(String(locator));
			if (rangeAnchor) {
				const record =
					rangeAnchor[1] === 'branch'
						? runtime.getBranch(rangeAnchor[2]!)
						: runtime.getAsyncBoundary(rangeAnchor[2]!);
				const target = rangeAnchor[3] === 'end' ? record?.endAnchor : record?.startAnchor;
				if (!target) throw missingCsrJournalTargetError(String(locator));
				return target;
			}
			return runtime.getElement(String(locator));
		},
	});
}

// An evaluated symbol module never changes, and a repeat import() of it still costs a task.
function heldSymbolLoader(
	load: ResumeRuntimeInput['loadSymbol'],
): ResumeRuntimeInput['loadSymbol'] {
	const held = new Map<string, ReturnType<ResumeRuntimeInput['loadSymbol']>>();
	return (symbolId) => {
		const loaded = held.get(symbolId);
		if (loaded) return loaded;
		const result = load(symbolId);
		if (typeof result === 'function') held.set(symbolId, result);
		else if (isPromiseLike(result)) {
			const pending = Promise.resolve(result).then(
				(symbol) => {
					held.set(symbolId, symbol);
					return symbol;
				},
				(error: unknown) => {
					held.delete(symbolId);
					throw error;
				},
			);
			held.set(symbolId, pending);
			return pending;
		}
		return result;
	};
}

function withCsrCallbackSymbols(
	loadSymbol: ResumeRuntimeInput['loadSymbol'],
	view: ProtocolViewPayload,
): ResumeRuntimeInput['loadSymbol'] {
	const callbacks = (
		view as ProtocolViewPayload & {
			readonly __marklessCsrCallbacks?: Readonly<Record<string, (event: unknown) => unknown>>;
		}
	).__marklessCsrCallbacks;
	return callbacks
		? (symbolId) => {
				const callback = callbacks[symbolId];
				if (!callback) return loadSymbol(symbolId);
				return async (context) => {
					const event = context.event as Record<string, unknown> | undefined;
					if (event) event.__marklessCsrCallbackDispatched = true;
					const result = callback(context.event);
					if (isPromiseLike(result)) await result;
				};
			}
		: loadSymbol;
}

function missingCsrJournalTargetError(locator: string): Error {
	const error = new Error(
		`MARKLESS_CSR_DOM_JOURNAL_TARGET_MISSING: CSR DOM journal could not resolve ${locator}.`,
	) as Error & Record<string, unknown>;
	error.name = 'RuntimeResumeError';
	error.code = 'MARKLESS_CSR_DOM_JOURNAL_TARGET_MISSING';
	error.phase = 'runtime';
	error.locator = locator;
	error.dispatchModuleId = 'web:render-csr';
	error.docsUrl = 'https://markless.dev/errors/MARKLESS_CSR_DOM_JOURNAL_TARGET_MISSING';
	return error;
}

const EMPTY_PROTOCOL_VERSION = 1 satisfies ProtocolStatePayload['version'];

function emptyStatePayload(): ProtocolStatePayload {
	return {
		version: EMPTY_PROTOCOL_VERSION,
		cells: [],
		computed: [],
	};
}

function emptyViewPayload(): ProtocolViewPayload {
	return {
		version: EMPTY_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		asyncBoundaries: [],
	};
}

function missingLoadSymbol(symbolId: string): ResumeSymbol {
	throw new Error(`Cannot load async symbol ${symbolId} without a generated symbol resolver.`);
}

function isPromiseLike<T>(value: T | PromiseLike<T>): value is PromiseLike<T> {
	return (
		value !== null &&
		(typeof value === 'object' || typeof value === 'function') &&
		typeof (value as { readonly then?: unknown }).then === 'function'
	);
}

// CSR mounts share the resume graph wiring so async boundary runners load
// through the same generated symbol resolver as browser resume.
async function createFullRuntimeGraph(input: {
	readonly state: ProtocolStatePayload;
	readonly view: ProtocolViewPayload;
	readonly root: CsrRenderOutput['root'];
	readonly loadSymbol: NonNullable<CsrRenderOutput['loadSymbol']>;
	readonly hasAuthoredState: boolean;
}): Promise<RuntimeGraph> {
	if (input.hasAuthoredState) {
		const { createRuntimeGraphFromResumePayload } =
			await import('./payload-graph-construct.ts');
		return await createRuntimeGraphFromResumePayload({
			state: input.state,
			view: input.view,
			root: input.root,
			loadSymbol: input.loadSymbol,
		});
	}

	const { createRuntimeGraph } = await import('@markless/runtime');
	return createRuntimeGraph({ cells: [] });
}

// CSR runs where the compiled module already used the document global to
// build its root, so the same document parses branch flip fragments.
function globalDocumentBranchHtml():
	| ((
			html: string,
			parent?: ParentNode | null,
	  ) => ReadonlyArray<import('./resume.ts').ResumeDomNode>)
	| undefined {
	const documentHost = (
		globalThis as {
			readonly document?: {
				readonly createElement?: (tagName: string) => {
					innerHTML: string;
					readonly content?: { readonly childNodes?: ArrayLike<unknown> };
				};
			};
		}
	).document;
	if (typeof documentHost?.createElement !== 'function') return undefined;
	return (html, parent) =>
		markupNodes(
			documentHost.createElement!('template'),
			html,
			parent as Parameters<typeof markupNodes>[2],
		);
}
