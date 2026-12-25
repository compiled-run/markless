import { PROTOCOL_VISIBLE_EVENT_NAME } from '../../serializer/src/protocol-event-names.ts';
import type { DomJournalResult } from '@markless/runtime';
import type { ProtocolStatePayload } from '@markless/serializer';
import type { AsyncBoundarySettleTracker } from './resume-async-wiring.ts';
import type { ArmCommitUpdate, ArmRegistrationDeps } from './resume-commit-arm.ts';
import type {
	ResumeArmRange,
	ResumeArmRecordSet,
	ResumeDispatchOptions,
	ResumeDomElement,
	ResumeDomEvent,
	ResumePreparedCore,
	ResumeRuntime,
	ResumeRuntimeInput,
} from './resume-types.ts';

// Installed by a compiled module whose state declares a non-widget shared(); no module every app loads names it.
type SharedInstancesHost = {
	readonly __marklessSharedInstances?: () => Promise<typeof import('./fns/shared-start.ts')>;
};
// Installed by a compiled module whose analysis found attach or onVisible; no module every app loads names it.
type BehaviorsHost = {
	readonly __marklessBehaviors?: () => Promise<typeof import('./fns/behaviors.ts')>;
};
// Installed by a compiled module whose tree reaches a storage() cell.
type StoragePlaneHost = {
	readonly __marklessStoragePlane?: () => Promise<typeof import('./fns/storage-plane.ts')>;
};
const SHARED_PATCH_EVENT_TYPE = 'async:shared-patch';
type RuntimeShared = ReturnType<
	(typeof import('./resume-runtime-shared.ts'))['createResumeRuntimeShared']
>;
type BehaviorRuntime = ReturnType<
	(typeof import('./resume-behaviors.ts'))['createBehaviorRuntime']
>;
type BranchRuntime = ReturnType<(typeof import('./resume-branches.ts'))['wireBranches']>;
type EventWiring = ReturnType<(typeof import('./resume-events.ts'))['createEventWiring']>;

// False when no @if, @try or row in this app holds a handler that cancels, so finding its cancel at the press folds away.
declare const __MARKLESS_BLOCK_CANCELS__: boolean;

export function createResumeRuntime(
	input: ResumeRuntimeInput,
	prepared: ResumePreparedCore,
	onRegisterComputedRefreshes?: (
		register: (records: ProtocolStatePayload['computed']) => Promise<void>,
	) => void,
): ResumeRuntime {
	const { elementsByHostId, elementHandles } = prepared;
	let storagePlane: import('./fns/storage-plane.ts').StoragePlane | undefined;
	const hasStorageCells = (input.state?.storage?.length ?? 0) > 0;
	// Lifetime: 0 starting, 1 capture listeners live, 2 disposed; nothing leaves 2.
	let phase = 0,
		debugModule: typeof import('./debug-channel.ts') | undefined;
	const debugRoot =
		typeof __MARKLESS_DEBUG_ENABLED__ !== 'undefined' && __MARKLESS_DEBUG_ENABLED__
			? new WeakRef(input.root as unknown as Element)
			: undefined;
	const debugReady = debugRoot
		? import('./debug-channel.ts')
				.then((debug) => {
					debugModule = debug;
					const root = debugRoot.deref();
					if (phase !== 2 && root)
						debug.__marklessDebugStartContainer(root, 'ssr-resume', false);
				})
				.catch(() => {})
		: undefined;
	const eventTypes = new Set<string>(),
		addEventType = eventTypes.add.bind(eventTypes),
		disposedHosts = new Set<string>();
	// The startup script stays the only listener, so a type registered after serve is handed to it.
	Object.defineProperty(eventTypes, 'add', {
		value: (type: string) => (
			input.root.__marklessListen?.(type),
			(typeof __MARKLESS_BLOCK_CANCELS__ === 'undefined' || __MARKLESS_BLOCK_CANCELS__) && hearCancel(type),
			addEventType(type)
		),
	});
	// That script forwards after an await, so a handler's cancel runs from the runtime's own listener, as at start.
	function hearCancel(type: string): void {
		if (events && input.root.__marklessDelegatedDispatch)
			input.root.addEventListener?.(type, events.applySyncPolicy, { capture: true });
	}
	const ignoredDisposedEventTargets = new WeakSet<ResumeDomElement>();
	const rowComponentHost: import('./fns/row-component-mint.ts').RowComponentMintHost = {
		runtimeInput: input,
		armRegistrationDeps,
		installArmEventType,
		elementsByHostId,
		disposed: () => phase === 2,
	};
	const hostSubscriptionReleases = new Map<string, Array<() => void>>(),
		containerSubscriptionReleases: Array<() => void> = [];
	const asyncBoundariesById = prepared.asyncBoundariesById;
	let settleTracker: () => AsyncBoundarySettleTracker | undefined = () => undefined;
	let asyncBoundaryWiring:
		| (() => Promise<import('./resume-async-wiring.ts').AsyncBoundaryWiring>)
		| undefined;
	let behaviorRuntime: BehaviorRuntime | undefined, branchRuntime: BranchRuntime | undefined;
	let events: EventWiring | undefined, runtimeShared: RuntimeShared | undefined;
	const behaviorHostIds = new Set(input.view.behaviors.map((behavior) => behavior.hostNodeId));
	const graphNodeIds =
		typeof __MARKLESS_DEBUG_ENABLED__ !== 'undefined' && __MARKLESS_DEBUG_ENABLED__
			? registrationGraphNodeCensus(input.state)
			: undefined;
	const registeredComputedRefreshIds = new Set<string>();
	const getRuntimeShared = async (): Promise<RuntimeShared> =>
		(runtimeShared ??= (await import('./resume-runtime-shared.ts')).createResumeRuntimeShared(
			input,
		));
	const prepareRuntimeShared = async () => {
		await getRuntimeShared();
	};
	const flushRuntimeGraph = async () => (await getRuntimeShared()).flushRuntimeGraph();
	const receiveSharedPatch = async (event: ResumeDomEvent) =>
		(await getRuntimeShared()).receiveSharedPatch(event);
	const reportRuntimeError: RuntimeShared['reportRuntimeError'] = async (error, context) =>
		(await getRuntimeShared()).reportRuntimeError(error, context);

	const storeHostSubscription = (hostNodeId: string, release: () => void) => {
		if (typeof release !== 'function') return;
		const releases = hostSubscriptionReleases.get(hostNodeId) ?? [];
		releases.push(release);
		hostSubscriptionReleases.set(hostNodeId, releases);
	};
	const storeContainerSubscription = (release: () => void) => {
		if (typeof release !== 'function') return;
		if (phase === 2) release();
		else containerSubscriptionReleases.push(release);
	};
	const registerComputedRefreshes = async (
		records: ProtocolStatePayload['computed'],
		sharedSeeds?: ProtocolStatePayload['sharedSeeds'],
		built?: true,
	) => {
		const fresh = records.filter(
			(record) =>
				record.async === false &&
				typeof record.deriveSymbolId === 'string' &&
				!registeredComputedRefreshIds.has(record.graphNodeId),
		);
		// An arm that opens again brings the records it brought before.
		sharedSeeds = sharedSeeds?.filter(
			(seed) =>
				registeredComputedRefreshIds.size <
				registeredComputedRefreshIds.add(seed.graphNodeId + seed.deriveSymbolId).size,
		);
		if (!fresh.length && !sharedSeeds?.length) return;
		for (const record of fresh) {
			registeredComputedRefreshIds.add(record.graphNodeId);
			graphNodeIds?.add(record.graphNodeId);
		}
		await (
			await import('./resume-sync-demand.ts')
		).wireSyncComputedDemandRecordsWithoutLoadingCapability({
			graph: input.graph,
			computed: fresh,
			allComputed: records,
			sharedSeeds,
			root: input.root,
			loadSymbol: input.loadSymbol,
			elementHandles,
			storeContainerSubscription,
			...(built && { built }),
		});
	};
	onRegisterComputedRefreshes?.(registerComputedRefreshes);
	let eventsLoad: Promise<EventWiring> | undefined,
		behaviorLoad: Promise<BehaviorRuntime> | undefined,
		branchLoad: Promise<BranchRuntime> | undefined;
	// Concurrent first calls share one build; a failed load is asked again.
	const loadOnce = <T,>(build: () => Promise<T>, clear: () => void): Promise<T> =>
		build().catch((error: unknown) => {
			clear();
			throw error;
		});
	function getEvents(): Promise<EventWiring> {
		return (eventsLoad ??= loadOnce(buildEvents, () => (eventsLoad = undefined)));
	}
	async function buildEvents(): Promise<EventWiring> {
		const { createEventWiring } = await import('./resume-events.ts');
		events = createEventWiring({
			root: input.root,
			graph: input.graph,
			loadSymbol: input.loadSymbol,
			elementsByHostId,
			elementHandles,
			view: input.view,
			eventTypes,
			disposedHosts,
			ignoredDisposedEventTargets,
			prepareRuntimeShared,
			flushRuntimeGraph,
			reportRuntimeError,
			activateBehaviorsFromTrigger: async (hostNodeId) => {
				if (!behaviorHostIds.has(hostNodeId) && !behaviorRuntime) return;
				return (await loadBehaviorRuntime()).activateBehaviorsFromTrigger(hostNodeId);
			},
			behaviorHostIdsForAncestors: (element) =>
				behaviorRuntime?.behaviorHostIdsForAncestors(element) ??
				pendingBehaviorHostIdsForAncestors(element),
			delegatedTriggers: input.delegatedTriggers,
			asyncBoundaries() {
				return asyncBoundariesById.values();
			},
			async failEnclosingCatch(element, error) {
				return (
					asyncBoundariesById.size > 0 &&
					!!asyncBoundaryWiring &&
					(await asyncBoundaryWiring()).failEnclosingCatch(element, error)
				);
			},
		});
		for (const eventRecord of input.view.events) {
			if (eventRecord.eventName === PROTOCOL_VISIBLE_EVENT_NAME) continue;
			const element = elementsByHostId.get(eventRecord.hostNodeId);
			if (element) events.addEventRecord(element, eventRecord);
			else if (
				typeof __MARKLESS_DEBUG_ENABLED__ !== 'undefined' &&
				__MARKLESS_DEBUG_ENABLED__
			)
				void debugReady?.then(() =>
					debugModule?.__marklessDebugRecordViolation({
						code: 'MARKLESS_DEBUG_EVENT_HOST_MISSING',
						message: `Debug registration skipped missing event host ${eventRecord.hostNodeId}.`,
					}),
				);
		}
		return events;
	}
	for (const domUpdate of input.view.domUpdates) {
		if (!domUpdate.symbolId) continue;
		const element = elementsByHostId.get(domUpdate.hostNodeId);
		if (!element) continue;
		storeHostSubscription(
			domUpdate.hostNodeId,
			input.graph.subscribe({
				id: `view-dom-update:${domUpdate.hostNodeId}:${JSON.stringify(domUpdate.target)}:${domUpdate.graphNodeId}:${domUpdate.path.join('.')}`,
				graphNodeId: domUpdate.graphNodeId,
				path: domUpdate.path,
				code: () => input.loadSymbol(domUpdate.symbolId!),
				async run(value) {
					const symbol = await input.loadSymbol(domUpdate.symbolId!);
					return (await symbol({
						graph: input.graph,
						element,
						getElementHandle: elementHandles.get,
						domUpdate,
						value,
					})) as DomJournalResult | void;
				},
			}),
		);
	}

	function loadBehaviorRuntime(): Promise<BehaviorRuntime> {
		return (behaviorLoad ??= loadOnce(buildBehaviorRuntime, () => (behaviorLoad = undefined)));
	}
	async function buildBehaviorRuntime(): Promise<BehaviorRuntime> {
		const eventState = await getEvents();
		const { createBehaviorRuntime } = await (globalThis as BehaviorsHost).__marklessBehaviors!();
		behaviorRuntime = createBehaviorRuntime({
			root: input.root,
			graph: input.graph,
			view: input.view,
			loadSymbol: input.loadSymbol,
			elementHandles,
			elementsByHostId,
			disposedHosts,
			eventRecords: eventState.eventRecords,
			flushRuntimeGraph,
			storeHostSubscription,
			hostSubscriptionReleases,
			createVisibilityObserver: input.createVisibilityObserver,
			createRemovalObserver: input.createRemovalObserver,
			disposeHost,
		});
		return behaviorRuntime;
	}
	const branchWiring: {
		resettleBoundary?: (boundaryId: string) => Promise<DomJournalResult | void>;
		holdPendingFlip?: (graphNodeId: string) => boolean;
	} = {};
	function loadBranchRuntime(): Promise<BranchRuntime> {
		return (branchLoad ??= loadOnce(buildBranchRuntime, () => (branchLoad = undefined)));
	}
	async function buildBranchRuntime(): Promise<BranchRuntime> {
		// Wired once; a retry after a failed startup activation only activates.
		if (!branchRuntime) {
			const eventTypesBefore = new Set(eventTypes);
			if (!behaviorRuntime && branchesHaveArmBehaviors(input.view.branches)) await loadBehaviorRuntime();
			const { wireBranches } = await import('./resume-branches.ts');
			const eventWiring = await getEvents();
			branchRuntime = wireBranches(
				Object.assign(branchWiring, {
					root: input.root,
					graph: input.graph,
					view: input.view,
					loadSymbol: input.loadSymbol,
					renderBranchHtml: input.renderBranchHtml,
					elementsByHostId,
					fileHost,
					disposeHost,
					armRegistrationDeps,
					elementHandles,
					events: eventWiring,
					eventTypes,
					storeContainerSubscription,
					storeHostSubscription,
					// Arms registered later (a @try arm's rows) can load the behavior runtime after this wiring.
					addBehaviorRecords: (...args: Parameters<BehaviorRuntime['addBehaviorRecords']>) =>
						behaviorRuntime?.addBehaviorRecords(...args),
					activateBehaviors: (id: string) => behaviorRuntime?.activateBehaviors(id, { flush: false }),
					commitArm: commitBoundaryArm,
					prepareArmCommit: prepareBoundaryArmCommit,
					registerServedArmRecords: registerServedBranchArmRecords,
				}),
			);
			const listener = input.root.__marklessDelegatedDispatch ? eventWiring.applySyncPolicy : dispatchCaptured;
			for (const eventType of eventTypes) {
				if (eventTypesBefore.has(eventType)) continue;
				input.root.addEventListener?.(eventType, listener, { capture: true });
				storeContainerSubscription(() =>
					input.root.removeEventListener?.(eventType, listener, { capture: true }),
				);
			}
		}
		const startupHostIds = await branchRuntime.startupArmBehaviorHostIds;
		for (const hostNodeId of startupHostIds)
			await behaviorRuntime?.activateBehaviors(hostNodeId, { flush: false });
		if (startupHostIds.length > 0) await flushRuntimeGraph();
		return branchRuntime;
	}
	function dispatchCaptured(event: ResumeDomEvent): Promise<void> | void {
		return events?.dispatch(event, { ignoreUnmatched: true });
	}
	async function commitBoundaryArm(
		boundary: ResumeArmRange,
		update: ArmCommitUpdate,
	): Promise<void> {
		await (await prepareBoundaryArmCommit(boundary, update))();
	}
	// Loads first, so the returned call commits in the task that runs it.
	async function prepareBoundaryArmCommit(
		boundary: ResumeArmRange,
		update: ArmCommitUpdate,
	): Promise<() => Promise<void>> {
		const registration = await armRegistrationDeps(update.armRecords);
		if (typeof __MARKLESS_BLOCK_CANCELS__ === 'undefined' || __MARKLESS_BLOCK_CANCELS__) {
			const late = lateEvents(update.armRecords).filter((event) => event.syncPolicy);
			if (late.length) {
				await (await getEvents()).prepareSyncPolicy([], late);
				const { lateArmCancels } = await import('./resume-late-arm-cancel.ts');
				Object.assign(registration, {
					lateCancels: (range, filled) => lateArmCancels(registration, range, filled),
				} satisfies Pick<ArmRegistrationDeps, 'lateCancels'>);
			}
		}
		const { createArmCommitter } = await import('./resume-commit-arm.ts');
		const commit = createArmCommitter(
			{ ...registration, renderHtml: input.renderBranchHtml },
			installArmEventType,
		);
		return () => (phase === 2 ? Promise.resolve() : commit(boundary, update));
	}
	async function armRegistrationDeps(
		records: ArmCommitUpdate['armRecords'],
		servedBehaviors?: string[],
	): Promise<ArmRegistrationDeps> {
		const eventWiring = await getEvents();
		// An escalated branch's painted arm registers with this one.
		const sets = [
			records,
			...(records.branches ?? []).flatMap((branch) => branch.servedArmRecords ?? []),
		];
		await eventWiring.prepareSyncPolicy(
			sets.flatMap((set) => set.events),
			[],
		);
		const behaviors = sets.some((set) => set.behaviors.length)
			? await loadBehaviorRuntime()
			: undefined;
		return {
			root: input.root,
			elementsByHostId,
			disposedHosts,
			disposeHost,
			addEventRecord: eventWiring.addEventRecord,
			registerElementHandle: elementHandles.register,
			graph: input.graph,
			...(graphNodeIds ? { graphNodeIds } : {}),
			registerComputedRefreshes,
			loadSymbol: input.loadSymbol,
			getElementHandle: elementHandles.get,
			storeHostSubscription,
			registerKeyedRepeats: async (records, painted, computed, shownArmComputed) => {
				await eventWiring.prepareSyncPolicy(
					[],
					records.flatMap((repeat) => repeat.rowEvents),
				);
				await (
					await import('./resume-arm-keyed-repeats.ts')
				).wireArmKeyedRepeats(
					input,
					records,
					{ elementsByHostId, events: eventWiring, elementHandles, storeHostSubscription },
					rowComponentHost,
					painted,
					computed,
					shownArmComputed,
				);
			},
			addBehaviors: behaviors
				? async (hostNodeId, records) => {
						behaviorHostIds.add(hostNodeId);
						behaviors.addBehaviorRecords(hostNodeId, records);
						if (servedBehaviors) servedBehaviors.push(hostNodeId);
						else await behaviors.activateBehaviors(hostNodeId, { flush: false });
					}
				: undefined,
			asyncBoundaryWiring: () => asyncBoundaryWiring?.(),
			registerArmBranches: async (boundaryId, records, armLists, armComputed) => {
				const branches = await loadBranchRuntime();
				if (branchesHaveArmBehaviors(records)) await loadBehaviorRuntime();
				for (const hostNodeId of await branches.registerArmBranches(boundaryId, records as never, armLists, armComputed))
					await behaviorRuntime?.activateBehaviors(hostNodeId, { flush: false });
			},
		};
	}
	async function registerServedBranchArmRecords(
		branch: ResumeArmRange,
		armRecords: ResumeArmRecordSet,
	): Promise<void> {
		const { registerArmRecordSet } = await import('./resume-commit-arm.ts');
		await registerArmRecordSet(
			await armRegistrationDeps(armRecords),
			installArmEventType,
			branch,
			{ armRecords },
		);
	}
	function installArmEventType(eventType: string): void {
		if (eventTypes.has(eventType)) return;
		eventTypes.add(eventType);
		// Arm rows paint before they register, so the delegated container listens for them first.
		if (input.root.__marklessDelegatedDispatch) input.delegatedTriggers?.registerRowEventName(eventType);
		else if (phase === 1)
			input.root.addEventListener?.(eventType, dispatchCaptured, { capture: true });
	}
	// The branch runtime files and disposes hosts only through this pair.
	function fileHost(hostNodeId: string, element: ResumeDomElement): void {
		disposedHosts.delete(hostNodeId);
		elementsByHostId.set(hostNodeId, element);
	}
	function disposeHost(
		hostNodeId: string,
		options: { readonly ignoreFutureEvents?: boolean } = {},
	): void {
		disposedHosts.add(hostNodeId);
		const element = elementsByHostId.get(hostNodeId);
		if (element) {
			if (options.ignoreFutureEvents) ignoredDisposedEventTargets.add(element);
			events?.eventRecords.delete(element);
			if (typeof __MARKLESS_DEBUG_ENABLED__ !== 'undefined' && __MARKLESS_DEBUG_ENABLED__) {
				const root = debugRoot?.deref();
				if (root && debugModule)
					debugModule.__marklessDebugInvalidateElement(
						root,
						element as unknown as Element,
					);
			}
			elementsByHostId.delete(hostNodeId);
		}
		elementHandles.deleteHost(hostNodeId);
		behaviorRuntime?.disposeBehaviorHost(hostNodeId);
		for (const release of hostSubscriptionReleases.get(hostNodeId) ?? []) release();
		hostSubscriptionReleases.delete(hostNodeId);
	}
	function dispose(): void {
		if (phase === 2) return;
		phase = 2;
		for (const eventType of eventTypes) {
			input.root.removeEventListener?.(eventType, dispatchCaptured, { capture: true });
			if ((typeof __MARKLESS_BLOCK_CANCELS__ === 'undefined' || __MARKLESS_BLOCK_CANCELS__) && events)
				input.root.removeEventListener?.(eventType, events.applySyncPolicy, { capture: true });
		}
		behaviorRuntime?.disconnect();
		for (const hostNodeId of Array.from(elementsByHostId.keys()))
			disposeHost(hostNodeId, { ignoreFutureEvents: true });
		for (const release of containerSubscriptionReleases.splice(0)) release();
		storagePlane?.dispose();
		if (typeof __MARKLESS_DEBUG_ENABLED__ !== 'undefined' && __MARKLESS_DEBUG_ENABLED__) {
			const root = debugRoot?.deref();
			if (root && debugModule) debugModule.__marklessDebugDisposeContainer(root);
			else
				void debugReady?.then(() => {
					const lateRoot = debugRoot?.deref();
					if (lateRoot) debugModule?.__marklessDebugDisposeContainer(lateRoot);
				});
		}
	}
	function branchesHaveArmBehaviors(
		branches: ReadonlyArray<{ readonly armRecords?: ReadonlyArray<{ readonly behaviors?: ReadonlyArray<unknown> }> }> | undefined,
	): boolean {
		return (branches ?? []).some((branch) =>
			(branch.armRecords ?? []).some((arm) => (arm.behaviors?.length ?? 0) > 0),
		);
	}
	function pendingBehaviorHostIdsForAncestors(element: ResumeDomElement | undefined): string[] {
		const ids: string[] = [];
		for (let current = element; current; current = current.parentElement ?? undefined) {
			for (const hostNodeId of behaviorHostIds)
				if (elementsByHostId.get(hostNodeId) === current) ids.push(hostNodeId);
		}
		return ids;
	}
	async function start(): Promise<void> {
		if (hasStorageCells && !storagePlane)
			storagePlane = (await (globalThis as StoragePlaneHost).__marklessStoragePlane!()).createStoragePlane({
				graph: input.graph,
				state: input.state,
			});
		await registerComputedRefreshes(input.state?.computed ?? [], input.state?.sharedSeeds);
		const servedBehaviors: string[] = [];
		settleTracker = await (
			await import('./resume-runtime-start.ts')
		).startResumeRuntime({
			runtimeInput: input,
			prepared,
			eventTypes,
			getEvents,
			loadBehaviorRuntime,
			loadBranchRuntime,
			behaviorRuntime: () => behaviorRuntime,
			branchRuntime: () => branchRuntime,
			storeContainerSubscription,
			disposeHost,
			commitArm: commitBoundaryArm,
			prepareArmCommit: prepareBoundaryArmCommit,
			connectBranchWiring: (wiring) => {
				Object.assign(branchWiring, wiring);
			},
			connectAsyncBoundaryWiring: (wiring) => {
				asyncBoundaryWiring = wiring;
			},
			servedBehaviors,
			receiveSharedPatch,
			sharedPatchEventType: SHARED_PATCH_EVENT_TYPE,
			armRegistrationDeps,
			installArmEventType,
			rowComponentHost,
		});
		// Each storage cell's first read commits its saved value; only now is every computed, branch and list subscribed to follow it.
		if (storagePlane) {
			for (const record of input.state!.storage!) input.graph.read(record.graphNodeId);
			await input.graph.flush();
		}
		// After the journal listener exists, or what a served arm's attach writes never reaches the page.
		for (const hostNodeId of servedBehaviors) await behaviorRuntime?.activateBehaviors(hostNodeId);
		if (
			(input.root as { readonly __mSharedReconcile?: true }).__mSharedReconcile &&
			(await (
				await (globalThis as SharedInstancesHost).__marklessSharedInstances?.()
			)?.reconcileSharedCells(input.graph))
		)
			await input.graph.flush();
		if (phase === 2) return;
		phase = 1;
		if (typeof __MARKLESS_DEBUG_ENABLED__ !== 'undefined' && __MARKLESS_DEBUG_ENABLED__) {
			await debugReady;
			await events?.whenDebugRegistered?.();
			if (phase === 2) return;
			const root = debugRoot?.deref();
			if (!root || !debugModule) return;
			debugModule.__marklessDebugActivateContainer(root);
			debugModule.__marklessDebugSetBoundaries(root, debugBoundarySnapshots());
			for (const boundary of asyncBoundariesById.values()) {
				for (const read of boundary.asyncReads) {
					storeContainerSubscription(
						input.graph.subscribe({
							id: `debug-boundary:${boundary.id}:${read.graphNodeId}`,
							graphNodeId: read.graphNodeId,
							path: [],
							run() {
								debugModule?.__marklessDebugSetBoundaries(
									root,
									debugBoundarySnapshots(),
								);
							},
						}),
					);
				}
			}
		}
	}
	const pendingRuns = new Map<string, { readonly version: number; readonly since: number }>();
	function debugBoundarySnapshots(): import('./debug-channel.ts').MarklessDebugBoundarySnapshot[] {
		return [...asyncBoundariesById.values()].flatMap((boundary) =>
			boundary.asyncReads.map((read, readIndex) => {
				const missing = (missingReason: 'graph-read-missing' | 'snapshot-invalid') => ({
					boundaryId: boundary.id,
					readIndex,
					graphNodeId: read.graphNodeId,
					status: 'missing' as const,
					runVersion: null,
					pendingSince: null,
					hasSettledContent: settleTracker()?.hasSettledContent(boundary.id) === true,
					missingReason,
				});
				let snapshot: { readonly status?: unknown; readonly version?: unknown } | undefined;
				try {
					snapshot = input.graph.peekAsyncSnapshot?.(read.graphNodeId);
					if (!snapshot) throw new Error('missing async snapshot');
				} catch {
					return missing('graph-read-missing');
				}
				const status = snapshot?.status;
				const version = snapshot?.version;
				if (
					(status !== 'pending' && status !== 'fulfilled' && status !== 'rejected') ||
					typeof version !== 'number'
				)
					return missing('snapshot-invalid');
				const key = `${boundary.id}:${readIndex}`;
				if (status === 'pending' && pendingRuns.get(key)?.version !== version)
					pendingRuns.set(key, { version, since: Date.now() });
				if (status !== 'pending') pendingRuns.delete(key);
				return {
					boundaryId: boundary.id,
					readIndex,
					graphNodeId: read.graphNodeId,
					status,
					runVersion: version,
					pendingSince:
						status === 'pending' ? (pendingRuns.get(key)?.since ?? null) : null,
					hasSettledContent:
						status === 'fulfilled' ||
						status === 'rejected' ||
						settleTracker()?.hasSettledContent(boundary.id) === true,
				};
			}),
		);
	}
	const runtime: ResumeRuntime = {
		start,
		dispatch: async (event: ResumeDomEvent, options?: ResumeDispatchOptions) => {
			if (phase === 2 || behaviorRuntime?.observesVisible(event)) return;
			const wiring = await getEvents();
			if (phase !== 2) await wiring.dispatch(event, options);
		},
		activateBehaviors: async (hostNodeId: string) =>
			(await loadBehaviorRuntime()).activateBehaviors(hostNodeId),
		whenAsyncBoundariesSettled: async () => {
			const tracker = settleTracker();
			if (!tracker) return;
			await tracker.whenAllSettled();
			await input.graph.flush();
		},
		holdPendingSettleCommits: (minVisibleMs: number) => {
			settleTracker()?.holdSettleCommitsFor(minVisibleMs);
		},
		getElement: (hostNodeId: string) =>
			connectedElement(input.root, elementsByHostId.get(hostNodeId)),
		getAsyncBoundary: (boundaryId: string) => asyncBoundariesById.get(boundaryId),
		getBranch: (branchId: string) => branchRuntime?.branchesById.get(branchId),
		disposeHost: (hostNodeId: string) => disposeHost(hostNodeId, { ignoreFutureEvents: true }),
		armBranches: () => branchRuntime,
		dispose,
	};
	return runtime;
}

export function registrationGraphNodeCensus(state: ResumeRuntimeInput['state']): Set<string> {
	const ids = new Set<string>();
	for (const cell of state?.cells ?? []) ids.add(cell.graphNodeId);
	for (const computed of state?.computed ?? []) ids.add(computed.graphNodeId);
	return ids;
}

// The events of an arm's rows and nested blocks, which wire some steps after its markup lands.
function lateEvents(set: ResumeArmRecordSet): ReadonlyArray<{ readonly syncPolicy?: unknown }> {
	return [
		...(set.keyedRepeats ?? []).flatMap((repeat) => repeat.rowEvents),
		...(set.branches ?? []).flatMap((branch) => [
			...(branch.armRecords ?? []).flatMap((arm) => arm.events),
			...(branch.servedArmRecords ? lateEvents(branch.servedArmRecords) : []),
		]),
		...(set.asyncBoundaries ?? []).flatMap((nested) => {
			const inside = nested.armRecords as ResumeArmRecordSet | undefined;
			return inside?.events ? [...inside.events, ...lateEvents(inside)] : [];
		}),
	];
}

// Avoid an eager locator-module import.
function connectedElement(
	root: ResumeDomElement,
	element: ResumeDomElement | undefined,
): ResumeDomElement | undefined {
	return element && containsElement(root, element) ? element : undefined;
}
function containsElement(root: ResumeDomElement, target: ResumeDomElement): boolean {
	if (root === target) return true;
	if (root.contains) return root.contains(target);
	for (const child of root.childNodes ?? [])
		if (child.nodeType === 1 && containsElement(child as ResumeDomElement, target)) return true;
	return false;
}
