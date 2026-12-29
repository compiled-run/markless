import { PROTOCOL_VISIBLE_EVENT_NAME } from '../../serializer/src/protocol/event-names.ts';
import type { RuntimeGraph } from '@markless/runtime';
import type { ProtocolViewPayload } from '@markless/serializer/protocol';
import type { CsrRenderOutput } from './render.ts';
import type {
	ElementHandleRegistry,
	ResumeBehaviorCleanup,
	ResumeBehaviorRecord,
	ResumeDomElement,
	ResumeDomEvent,
	ResumeDomNode,
	ResumeRemovalObserver,
	ResumeRemovalObserverFactory,
	ResumeRemovalRecord,
	ResumeRuntimeInput,
	ResumeViewRecord,
	ResumeVisibilityEntry,
	ResumeVisibilityObserver,
	ResumeVisibilityObserverFactory,
} from './resume-types.ts';

type CleanupKind = 'visibility' | 'behavior';
type HostCleanup = { readonly kind: CleanupKind; readonly cleanup: ResumeBehaviorCleanup };
/** What a behavior returned, as one shape: a cleanup function becomes `{ cleanup }`, nothing stays undefined. */
export type BehaviorRun = {
	readonly update?: (...inputs: unknown[]) => unknown;
	readonly cleanup?: () => unknown;
};
type VisibilityObserverConstructor = new (
	callback: (entries: ReadonlyArray<ResumeVisibilityEntry>) => void,
) => ResumeVisibilityObserver;
type RemovalObserverConstructor = new (
	callback: (records: ReadonlyArray<ResumeRemovalRecord>) => void,
) => ResumeRemovalObserver;

export function createBehaviorRuntime(input: {
	readonly root: ResumeDomElement;
	readonly graph: RuntimeGraph;
	readonly view: ResumeViewRecord;
	readonly loadSymbol: ResumeRuntimeInput['loadSymbol'];
	readonly elementHandles: ElementHandleRegistry;
	readonly elementsByHostId: Map<string, ResumeDomElement>;
	readonly disposedHosts: Set<string>;
	readonly eventRecords: WeakMap<
		ResumeDomElement,
		Map<string, import('./resume-types.ts').ResumeEventRecord>
	>;
	readonly flushRuntimeGraph: () => Promise<void>;
	readonly storeHostSubscription: (hostNodeId: string, release: () => void) => void;
	readonly hostSubscriptionReleases: Map<string, Array<() => void>>;
	readonly createVisibilityObserver?: ResumeVisibilityObserverFactory;
	readonly createRemovalObserver?: ResumeRemovalObserverFactory;
	readonly disposeHost: (hostNodeId: string) => void;
}) {
	const hostCleanups = new Map<string, HostCleanup[]>(),
		behaviorRecordsByHostId = groupBehaviorRecords(input.view.behaviors),
		// Each active host's latest activation: a slower, earlier one finds another here.
		activeBehaviorHosts = new Map<string, object>(),
		runsWithUpdate = new Map<ResumeBehaviorRecord, BehaviorRun>(),
		recordsDueForUpdate = new Set<ResumeBehaviorRecord>();
	let visibilityObserver: ResumeVisibilityObserver | undefined,
		removalObserver: ResumeRemovalObserver | undefined;
	const visibleElementsByHostId = new Map<string, ResumeDomElement>();
	for (const behaviorRecord of input.view.behaviors) subscribeBehaviorInputs(behaviorRecord);
	function addBehaviorRecords(hostNodeId: string, records: ResumeBehaviorRecord[]): void {
		behaviorRecordsByHostId.set(hostNodeId, records);
		for (const record of records) subscribeBehaviorInputs(record);
	}
	function subscribeBehaviorInputs(record: ResumeBehaviorRecord): void {
		for (const read of record.inputGraphReads ?? [])
			input.storeHostSubscription(
				record.hostNodeId,
				input.graph.subscribe({
					id: `behavior-input:${record.hostNodeId}:${read.inputIndex}:${read.graphNodeId}:${read.path.join('.')}`,
					graphNodeId: read.graphNodeId,
					path: read.path,
					async run() {
						if (!activeBehaviorHosts.has(record.hostNodeId)) return;
						if (runsWithUpdate.has(record)) queueUpdate(record);
						else await activateBehaviors(record.hostNodeId, { flush: false });
					},
				}),
			);
	}
	function queueUpdate(record: ResumeBehaviorRecord): void {
		const firstInThisPass = recordsDueForUpdate.size === 0;
		recordsDueForUpdate.add(record);
		if (firstInThisPass) void updateAfterPageUpdate();
	}
	// Once per write, after the pass that write started has updated the page and before the browser paints it.
	async function updateAfterPageUpdate(): Promise<void> {
		await input.graph.pendingFlush?.();
		const due = [...recordsDueForUpdate];
		recordsDueForUpdate.clear();
		for (const record of due) {
			if (!activeBehaviorHosts.has(record.hostNodeId)) continue;
			runsWithUpdate.get(record)?.update?.(...behaviorInputs(record, input.graph));
		}
	}
	function behaviorHostIdsForAncestors(element: ResumeDomElement | undefined): string[] {
		const hostIdByElement = new Map<ResumeDomElement, string>();
		for (const id of behaviorRecordsByHostId.keys()) {
			const el = input.elementsByHostId.get(id);
			if (el) hostIdByElement.set(el, id);
		}
		const ids: string[] = [];
		let current: ResumeDomElement | undefined = element;
		while (current) {
			const id = hostIdByElement.get(current);
			if (id) ids.push(id);
			current = current.parentElement ?? undefined;
		}
		return ids;
	}
	function activateBehaviorsFromTrigger(hostNodeId: string): Promise<void> | undefined {
		return activeBehaviorHosts.has(hostNodeId) ||
			(behaviorRecordsByHostId.get(hostNodeId) ?? []).length === 0
			? undefined
			: activateBehaviors(hostNodeId, { flush: false });
	}
	async function activateBehaviors(
		hostNodeId: string,
		options: { readonly flush?: boolean; readonly again?: boolean } = {},
	): Promise<void> {
		if (input.disposedHosts.has(hostNodeId)) return;
		if (options.again === false && activeBehaviorHosts.has(hostNodeId)) return;
		const element = connectedElement(input.root, input.elementsByHostId.get(hostNodeId));
		if (!element) return;
		const records = behaviorRecordsByHostId.get(hostNodeId) ?? [];
		if (records.length === 0) return;
		const activation = {};
		activeBehaviorHosts.set(hostNodeId, activation);
		runHostCleanups(hostNodeId, 'behavior');
		for (const record of records) runsWithUpdate.delete(record);
		try {
			for (const record of records) {
				if (!record.symbolId) continue;
				const symbol = await input.loadSymbol(record.symbolId);
				await untilAuthorWaits(async (releaseQueue) => {
					const result = await symbol({
						graph: input.graph,
						element,
						getElementHandle: input.elementHandles.get,
						behaviorInputs: behaviorInputs(record, input.graph),
						releaseQueue,
					});
					const run = behaviorRun(result);
					if (activeBehaviorHosts.get(hostNodeId) !== activation) return void run?.cleanup?.();
					if (run?.cleanup) storeHostCleanup(hostNodeId, 'behavior', () => void run.cleanup!());
					if (run?.update) runsWithUpdate.set(record, run);
				});
			}
		} finally {
			if (options.flush !== false) await input.flushRuntimeGraph();
		}
	}
	function storeHostCleanup(
		hostNodeId: string,
		kind: CleanupKind,
		cleanup: ResumeBehaviorCleanup,
	): void {
		const cleanups = hostCleanups.get(hostNodeId) ?? [];
		cleanups.push({ kind, cleanup });
		hostCleanups.set(hostNodeId, cleanups);
	}
	function runHostCleanups(hostNodeId: string, kind?: CleanupKind): void {
		const cleanups = hostCleanups.get(hostNodeId) ?? [],
			remaining = kind ? cleanups.filter((entry) => entry.kind !== kind) : [];
		for (const entry of [...cleanups].reverse())
			if (!kind || entry.kind === kind) entry.cleanup();
		if (remaining.length > 0) hostCleanups.set(hostNodeId, remaining);
		else hostCleanups.delete(hostNodeId);
	}
	function disposeBehaviorHost(hostNodeId: string): void {
		const visible = visibleElementsByHostId.get(hostNodeId);
		if (visible) {
			visibilityObserver?.unobserve?.(visible);
			visibleElementsByHostId.delete(hostNodeId);
		}
		activeBehaviorHosts.delete(hostNodeId);
		for (const record of behaviorRecordsByHostId.get(hostNodeId) ?? []) runsWithUpdate.delete(record);
		runHostCleanups(hostNodeId);
	}
	function installRemovalObserver(): void {
		const createObserver = input.createRemovalObserver ?? defaultRemovalObserverFactory();
		if (!createObserver || input.view.locators.length === 0) return;
		removalObserver = createObserver((records) => {
			const removed = new Set<ResumeDomElement>();
			for (const record of records)
				for (const node of record.removedNodes) collectRemovedElements(node, removed);
			for (const [id, element] of input.elementsByHostId)
				// A script that moves markup within the page reports it removed, yet it is still here.
				if (removed.has(element) && !input.root.contains?.(element)) input.disposeHost(id);
		});
		removalObserver.observe(input.root, { childList: true, subtree: true });
	}
	function installVisibilityObserver(): void {
		const visible = input.view.events.flatMap((eventRecord) => {
			const element =
				eventRecord.eventName === PROTOCOL_VISIBLE_EVENT_NAME
					? input.elementsByHostId.get(eventRecord.hostNodeId)
					: undefined;
			return element ? [{ element, eventRecord }] : [];
		});
		const createObserver = input.createVisibilityObserver ?? defaultVisibilityObserverFactory();
		if (visible.length === 0 || !createObserver) return;
		const records = new WeakMap<
				ResumeDomElement,
				import('./resume-types.ts').ResumeEventRecord
			>(),
			fired = ((
				input.root as { __mFired?: WeakSet<ResumeDomElement> }
			).__mFired ||= new WeakSet());
		for (const entry of visible) records.set(entry.element, entry.eventRecord);
		visibilityObserver = createObserver((entries) => {
			for (const entry of entries) {
				if (!isVisibleEntry(entry) || fired.has(entry.target)) continue;
				const record = records.get(entry.target);
				if (!record || input.disposedHosts.has(record.hostNodeId)) continue;
				fired.add(entry.target);
				records.delete(entry.target);
				visibilityObserver?.unobserve?.(entry.target);
				void runVisibleEvent(entry.target, record);
			}
		});
		for (const entry of visible)
			if (!input.disposedHosts.has(entry.eventRecord.hostNodeId)) {
				visibleElementsByHostId.set(entry.eventRecord.hostNodeId, entry.element);
				visibilityObserver.observe(entry.element);
			}
	}
	async function runVisibleEvent(
		element: ResumeDomElement,
		eventRecord: import('./resume-types.ts').ResumeEventRecord,
	): Promise<void> {
		try {
			const activation = activateBehaviorsFromTrigger(eventRecord.hostNodeId);
			if (activation) await activation;
			for (const symbolId of eventRecord.symbolIds) {
				const symbol = await input.loadSymbol(symbolId);
				const result = await symbol({
					graph: input.graph,
					read: input.graph.read,
					event: {
						type: PROTOCOL_VISIBLE_EVENT_NAME,
						target: element,
						currentTarget: element,
					},
					element,
					getElementHandle: input.elementHandles.get,
				});
				if (typeof result === 'function')
					storeHostCleanup(eventRecord.hostNodeId, 'visibility', result);
			}
		} finally {
			await input.flushRuntimeGraph();
		}
	}
	// The observer fires its own visible hosts, so a dispatch naming one is already answered; any other host still refuses.
	function observesVisible(event: ResumeDomEvent): boolean {
		return (
			event.type === PROTOCOL_VISIBLE_EVENT_NAME &&
			[...visibleElementsByHostId.values()].includes(event.target!)
		);
	}
	function disconnect(): void {
		visibilityObserver?.disconnect?.();
		removalObserver?.disconnect?.();
		visibilityObserver = undefined;
		removalObserver = undefined;
	}
	return {
		behaviorRecordsByHostId,
		activeBehaviorHosts,
		addBehaviorRecords,
		behaviorHostIdsForAncestors,
		activateBehaviorsFromTrigger,
		activateBehaviors,
		installVisibilityObserver,
		observesVisible,
		installRemovalObserver,
		disposeBehaviorHost,
		runHostCleanups,
		disconnect,
	};
}

// Resolves when the run ends or reaches an await its author wrote: the page must not wait for what the author waits for.
function untilAuthorWaits(run: (releaseQueue: () => void) => Promise<void>): Promise<void> {
	return new Promise((resolve, reject) => {
		let isReleased = false;
		run(() => {
			isReleased = true;
			resolve();
		}).then(resolve, (error) => {
			if (isReleased) throw error;
			reject(error);
		});
	});
}

export function behaviorRun(result: unknown): BehaviorRun | undefined {
	if (typeof result === 'function') return { cleanup: result as () => unknown };
	if (result && typeof result === 'object') return result as BehaviorRun;
	return undefined;
}

/** A page the browser drew, which can be taken away while its behaviors start: that runs what `cleanup` holds by then. */
export type DrawnPage = { readonly cleanup: Array<() => void>; readonly isGone: () => boolean };

// A behavior on a host the browser drew, whose inputs never change: it runs once, and its cleanup when the mount goes.
export async function activateAuthoredBehaviors(
	output: CsrRenderOutput,
	view: ProtocolViewPayload,
	loadSymbol: ResumeRuntimeInput['loadSymbol'],
	page: DrawnPage,
): Promise<void> {
	for (const behavior of view.behaviors) {
		if (!behavior.symbolId || behavior.usesGraph) continue;
		const element =
			output.liveHostNodes?.get(behavior.hostNodeId) ??
			(view.locators.length === 1 && view.locators[0]?.hostNodeId === behavior.hostNodeId
				? output.root
				: undefined);
		if (!element) throw new Error(`MARKLESS_CSR_BEHAVIOR_HOST_MISSING: ${behavior.hostNodeId}`);
		const symbol = await loadSymbol(behavior.symbolId);
		if (page.isGone()) return;
		const run = behaviorRun(
			await symbol({
				element,
				getElementHandle: () => undefined,
				behaviorInputs: behavior.inputValues ?? [],
			}),
		);
		if (page.isGone()) return void run?.cleanup?.();
		if (run?.cleanup) page.cleanup.push(() => void run.cleanup!());
	}
}

export function behaviorInputs(
	record: ResumeBehaviorRecord,
	graph: RuntimeGraph,
): ReadonlyArray<unknown> {
	const reads = record.inputGraphReads ?? [],
		inputCount = Math.max(
			record.inputSources.length,
			...reads.map((read) => read.inputIndex + 1),
		);
	const inputs =
		record.inputValues !== undefined
			? [...record.inputValues]
			: Array.from({ length: inputCount }, () => undefined);
	for (const read of reads) inputs[read.inputIndex] = graph.read(read.graphNodeId, read.path);
	return inputs;
}
export function groupBehaviorRecords(
	behaviors: ResumeViewRecord['behaviors'],
): Map<string, ResumeBehaviorRecord[]> {
	const byHostId = new Map<string, ResumeBehaviorRecord[]>();
	for (const behavior of behaviors) {
		const records = byHostId.get(behavior.hostNodeId) ?? [];
		records.push(behavior);
		byHostId.set(behavior.hostNodeId, records);
	}
	return byHostId;
}
function defaultRemovalObserverFactory(): ResumeRemovalObserverFactory | undefined {
	const observer = (
		globalThis as { readonly MutationObserver?: RemovalObserverConstructor }
	).MutationObserver;
	return observer ? (callback) => new observer(callback) : undefined;
}
function defaultVisibilityObserverFactory(): ResumeVisibilityObserverFactory | undefined {
	const observer = (
		globalThis as { readonly IntersectionObserver?: VisibilityObserverConstructor }
	).IntersectionObserver;
	return observer ? (callback) => new observer(callback) : undefined;
}
function isVisibleEntry(entry: ResumeVisibilityEntry): boolean {
	return entry.isIntersecting === true || (entry.intersectionRatio ?? 0) > 0;
}
function connectedElement(
	root: ResumeDomElement,
	element: ResumeDomElement | undefined,
): ResumeDomElement | undefined {
	return element && containsElement(root, element) ? element : undefined;
}
function containsElement(root: ResumeDomElement, target: ResumeDomElement): boolean {
	if (root === target) return true;
	for (const child of root.childNodes ?? [])
		if (child.nodeType === 1 && containsElement(child as ResumeDomElement, target)) return true;
	return false;
}
function collectRemovedElements(node: ResumeDomNode, removed: Set<ResumeDomElement>): void {
	if (node.nodeType !== 1) return;
	const element = node as ResumeDomElement;
	removed.add(element);
	for (const child of element.childNodes ?? []) collectRemovedElements(child, removed);
}
