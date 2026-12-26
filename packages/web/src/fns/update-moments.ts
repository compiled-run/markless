import type { RuntimeGraph } from '@markless/runtime';
import type { ProtocolViewPayload } from '@markless/serializer';
import { pageCommentCensus } from '../resume-anchor-census.ts';
import { marklessInstanceScopedLoadSymbol } from './instance-scope.ts';
import type { ResumeDomElement, ResumeRuntime, ResumeRuntimeInput } from '../resume-types.ts';
import { callWithoutWrites, passWrittenAtMoment } from './moment-writes.ts';
import {
	AFTER_UPDATE_ATTRIBUTE_NAME,
	AFTER_UPDATE_EVENT_NAME,
	BEFORE_UPDATE_EVENT_NAME,
	EXIT_ATTRIBUTE_NAME,
	EXIT_EVENT_NAME,
} from './update-moment-names.ts';

// Installed by the page's own resume module, never by the runtime every page loads: only public graph API is used here.

type Handler = (context: object) => unknown;
type Moment = {
	readonly element: ResumeDomElement;
	readonly before: string[];
	readonly after: string[];
	batch?: Promise<void>;
	snapshot?: unknown;
};
type Watch = { readonly graphNodeId: string; readonly path: ReadonlyArray<string>; readonly rows?: true };
type ElementNode = ResumeDomElement & { contains(other: unknown): boolean };

export type UpdateMomentsInput = {
	readonly graph: RuntimeGraph;
	readonly view: Pick<ProtocolViewPayload, 'events' | 'domUpdates' | 'keyedRepeats' | 'branches'>;
	readonly root: ResumeDomElement;
	readonly loadSymbol: ResumeRuntimeInput['loadSymbol'];
	readonly runtime: Pick<ResumeRuntime, 'getElement'>;
};

// A moment that throws still lets the page change; its error surfaces as an uncaught one would.
export const report = (error: unknown): void =>
	typeof reportError === 'function'
		? reportError(error)
		: queueMicrotask(() => {
				throw error;
			});

const installed = new WeakSet<RuntimeGraph>();

/**
 * Calls each element's before moment while the pass that changes it or anything inside it is still
 * working out its changes (the page shows the old state), and its after moment once that pass has
 * landed, before paint, with the before moment's answer.
 */
export function installUpdateMoments(input: UpdateMomentsInput): void {
	const { graph, runtime } = input;
	if (installed.has(graph)) return;
	installed.add(graph);
	const handlers = new Map<string, Handler>();
	// A component's moments, rows included, load as the runtime loads its handlers: row-free, then scoped to the instance.
	const loadSymbol = marklessInstanceScopedLoadSymbol(input.loadSymbol);
	const load = (symbolId: string): Promise<unknown> | undefined => {
		if (handlers.has(symbolId)) return undefined;
		return Promise.resolve(loadSymbol(symbolId)).then((handler) => void handlers.set(symbolId, handler as Handler));
	};
	const call = (symbolIds: readonly string[], args: unknown[]): unknown => {
		let answer: unknown;
		for (const symbolId of symbolIds) {
			try {
				const result = handlers.get(symbolId)?.({ graph, element: args[0], args });
				if (result !== undefined) answer = result;
			} catch (error) {
				report(error);
			}
		}
		return answer;
	};
	installExits(input, load, call);

	const moments = new Map<string, Moment>();
	for (const record of input.view.events) {
		const kind =
			record.eventName === BEFORE_UPDATE_EVENT_NAME ? 'before' : record.eventName === AFTER_UPDATE_EVENT_NAME ? 'after' : undefined;
		const element = kind && runtime.getElement(record.hostNodeId);
		if (!kind || !element) continue;
		let moment = moments.get(record.hostNodeId);
		if (!moment) moments.set(record.hostNodeId, (moment = { element, before: [], after: [] }));
		moment[kind].push(...record.symbolIds);
	}
	const branches = input.view.branches ?? [];
	const comments = branches.length ? pageCommentCensus(input.root) : [];
	for (const [hostNodeId, moment] of moments) {
		const ready = () => {
			const pending = [...moment.before, ...moment.after].map(load).filter((each) => each);
			return pending.length ? Promise.all(pending).then(() => undefined) : undefined;
		};
		void ready()?.catch(() => {});
		const inside = (node: unknown) => !!node && (moment.element as ElementNode).contains(node);
		const watches: Watch[] = [];
		for (const update of input.view.domUpdates)
			if (inside(runtime.getElement(update.hostNodeId))) watches.push({ graphNodeId: update.graphNodeId, path: update.path });
		for (const repeat of input.view.keyedRepeats ?? [])
			if (repeat.collectionGraphNodeId && inside(runtime.getElement(repeat.parentHostNodeId)))
				watches.push({ graphNodeId: repeat.collectionGraphNodeId, path: repeat.collectionPath, rows: true });
		for (const branch of branches)
			if (inside(comments[branch.startAnchor.index]))
				for (const read of [...(branch.testReads ?? []), ...(branch.contentReads ?? [])])
					watches.push({ graphNodeId: read.graphNodeId, path: read.path });
		for (const watch of watches)
			graph.subscribe({
				id: `update-moment:${hostNodeId}:${watch.graphNodeId}:${watch.path.join('.')}`,
				graphNodeId: watch.graphNodeId,
				path: watch.path,
				// A write to these rows waits for the pass rather than landing at the write, so the moment sees it land.
				...(watch.rows ? { code: () => Promise.resolve() } : {}),
				run() {
					const pending = ready();
					if (pending) return pending.then(() => void before(moment));
					before(moment);
				},
			});
	}

	// Every subscription of a pass runs before the pass lands anything, so this is still the old page.
	function before(moment: Moment): void {
		const batch = graph.pendingFlush?.();
		if (!batch || moment.batch === batch || passWrittenAtMoment(batch)) return;
		moment.batch = batch;
		moment.snapshot = moment.before.length ? call(moment.before, [moment.element]) : undefined;
		// The pass's own promise settles once its changes have landed, in the same task, so before paint.
		void batch.then(() => {
			if (moment.batch !== batch) return;
			moment.batch = undefined;
			const snapshot = moment.snapshot;
			moment.snapshot = undefined;
			if (moment.after.length) callWithoutWrites(graph, AFTER_UPDATE_ATTRIBUTE_NAME, () => call(moment.after, [moment.element, snapshot]));
		});
	}
}

// Per list parent: what runs when one of its rows is about to leave. Keyed by the parent element, which an in-place navigation can keep for the next page.
export type ListExit = {
	readonly exit: (row: Element) => unknown;
	/** The container's page lifetime when the entry was made; a later page's list is not this one. */
	readonly life: unknown;
	readonly root: { readonly __mL?: unknown };
	readonly graph: RuntimeGraph;
	readonly rows: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> };
	/** Set once a row is held: runs in each pass on the list's rows ahead of every moment, so its landing callbacks come first. */
	beforeMoments?: () => void;
};
const exits = new WeakMap<object, ListExit>();
export const exitFor = (parent: object): ListExit | undefined => {
	const list = exits.get(parent);
	return list && list.root.__mL === list.life ? list : undefined;
};

function installExits(
	input: UpdateMomentsInput,
	load: (symbolId: string) => Promise<unknown> | undefined,
	call: (symbolIds: readonly string[], args: unknown[]) => unknown,
): void {
	for (const repeat of input.view.keyedRepeats ?? []) {
		const symbolIds = (repeat.rowEvents ?? [])
			.filter((event) => event.eventName === EXIT_EVENT_NAME && event.hostPath.length === 0 && !event.arm)
			.flatMap((event) => event.symbolIds);
		const parent = input.runtime.getElement(repeat.parentHostNodeId);
		if (!symbolIds.length || !parent || !repeat.collectionGraphNodeId) continue;
		for (const symbolId of symbolIds) void load(symbolId)?.catch(() => {});
		const rows = { graphNodeId: repeat.collectionGraphNodeId, path: repeat.collectionPath };
		const root = input.root as ListExit['root'];
		const list: ListExit = { exit: (row) => callWithoutWrites(input.graph, EXIT_ATTRIBUTE_NAME, () => call(symbolIds, [row])), graph: input.graph, rows, root, life: root.__mL };
		exits.set(parent, list);
		input.graph.subscribe({
			id: `exit:${repeat.parentHostNodeId}`,
			...rows,
			code: () => Promise.resolve(),
			run: () => list.beforeMoments?.(),
		});
	}
}
