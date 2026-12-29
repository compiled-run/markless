// attach on elements of a keyed row, on the resume renderer. Only a page whose analysis found one installs the loader for this
// module (globalThis.__marklessRowBehaviors); the repeat runtime calls it only in a build that compiled row attach.
// A row the browser builds starts its behaviors once it is in the page; a row the server drew starts each one on its host's
// trigger, as a plain element does; a row that leaves cleans up once; a change to a row's arguments runs it again.
import type { RuntimeGraph } from '@markless/runtime';
import { marklessElementAt } from '../resume-anchor-census.ts';
import { findRepeatItemByKey, rowLocals } from '../resume-keyed-repeats-lazy.ts';
import { rowBehaviorInputs } from '../row-behavior-inputs.ts';
import type { ElementHandleRegistry, ResumeDomElement, ResumeDomNode, ResumeKeyedRepeatRecord, ResumeRuntimeInput } from '../resume-types.ts';

type Behavior = NonNullable<ResumeKeyedRepeatRecord['rowBehaviors']>[number];
type RowRoot = ResumeDomElement & {
	__marklessStartRowBehaviors?: (target: ResumeDomElement) => Promise<void>;
	__marklessStopRowBehaviors?: () => void;
};
type Run = {
	readonly host: ResumeDomElement;
	inputs?: unknown[];
	/** What the behavior returned: a cleanup function becomes `{ cleanup }`. */
	returned?: { readonly update?: (...inputs: unknown[]) => unknown; readonly cleanup?: () => unknown };
	started?: Promise<void>;
	gone?: true;
};
type Row = { key: unknown; armsSeen?: true; readonly runs: Array<Run | undefined> };
type Wire = {
	readonly graph: RuntimeGraph;
	readonly view: { readonly keyedRepeats?: ReadonlyArray<ResumeKeyedRepeatRecord> };
	readonly elementsByHostId: ReadonlyMap<string, ResumeDomElement>;
	readonly storeContainerSubscription: (release: () => void) => void;
	readonly built?: true;
};

/** What the runtime that wires rows puts on its container root: what row behaviors run with. */
export type RowBehaviorsHost = {
	readonly loadSymbol: ResumeRuntimeInput['loadSymbol'];
	readonly getElementHandle: ElementHandleRegistry['get'];
};
export type RowBehaviorsRoot = {
	__marklessRowBehaviorsHost?: RowBehaviorsHost;
	__marklessRowsBuilt?: true;
	/** Settles once a page the browser drew is in the document; the router may hold it back after its runtime started. */
	__marklessMounted?: Promise<void>;
};
/** Repeats wired by a runtime that drew their rows itself, as an arm it shows. */
export type BuiltRowRepeats = { __marklessBuiltRowRepeats?: WeakSet<object> };

const wirings = new WeakMap<ResumeKeyedRepeatRecord, ReturnType<typeof wireRepeat>>();

function hostOf(element: ResumeDomElement | undefined): { host: RowBehaviorsHost; built: boolean; mounted?: Promise<void> } | undefined {
	for (let at: ResumeDomElement | null | undefined = element; at; at = at.parentElement) {
		const root = at as RowBehaviorsRoot;
		if (root.__marklessRowBehaviorsHost)
			return { host: root.__marklessRowBehaviorsHost, built: root.__marklessRowsBuilt === true, mounted: root.__marklessMounted };
	}
	return undefined;
}

function wiringOf(wire: Wire, repeat: ResumeKeyedRepeatRecord) {
	let wiring = wirings.get(repeat);
	if (wiring || !repeat.rowBehaviors) return wiring;
	const found = hostOf(wire.elementsByHostId.get(repeat.parentHostNodeId));
	if (!found) return undefined;
	const built =
		wire.built === true || found.built || (globalThis as BuiltRowRepeats).__marklessBuiltRowRepeats?.has(repeat) === true;
	wiring = wireRepeat(wire, repeat, found.host, built, found.mounted);
	wirings.set(repeat, wiring);
	return wiring;
}

/** A row registered by the repeat runtime: adopted from the page, built (`built`), or only its arm hosts changed (`arms`). */
export function row(
	wire: Wire,
	repeat: ResumeKeyedRepeatRecord,
	rowRoot: ResumeDomNode,
	rowKey: unknown,
	arms: true | undefined,
	built: true | undefined,
	armHost: (at: Behavior) => ResumeDomElement | undefined,
): void {
	if (rowRoot.nodeType === 1) wiringOf(wire, repeat)?.row(rowRoot as RowRoot, rowKey, built === true, arms === true, armHost);
}

/** The repeat's first wiring is done: any row registered from now on was drawn by the browser. */
export function sealed(wire: Wire, repeat: ResumeKeyedRepeatRecord): void {
	wiringOf(wire, repeat)?.seal();
}

/** After a pass over the rows: a row that left cleans up, and a started behavior whose arguments changed runs again. */
export function sync(wire: Wire, repeat: ResumeKeyedRepeatRecord, rowRootsByKey: ReadonlyMap<unknown, ResumeDomNode>): void {
	wiringOf(wire, repeat)?.sync(rowRootsByKey);
}

/** Every row around the element starts the behaviors whose host holds it; undefined when none has one, so a dispatch waits no turn. */
export function startAround(element: ResumeDomElement): Promise<unknown> | undefined {
	let starting: Array<Promise<void>> | undefined;
	for (let at: ResumeDomElement | null | undefined = element; at; at = at.parentElement) {
		const start = (at as RowRoot).__marklessStartRowBehaviors;
		if (start) (starting ??= []).push(start(element));
	}
	return starting && Promise.all(starting);
}
// The event dispatch calls this once the module is here, before a row event's handlers run.
(globalThis as { __marklessStartRowBehaviorsAround?: typeof startAround }).__marklessStartRowBehaviorsAround = startAround;

function wireRepeat(wire: Wire, repeat: ResumeKeyedRepeatRecord, host: RowBehaviorsHost, allBuilt: boolean, mounted?: Promise<void>) {
	const behaviors = repeat.rowBehaviors ?? [];
	const rows = new Map<RowRoot, Row>();
	let isSealed = false;
	const inputsOf = (behavior: Behavior, row: Row) =>
		rowBehaviorInputs(behavior, findRepeatItemByKey(wire.graph, repeat, row.key), (id, path) => wire.graph.read(id, path));

	function start(row: Row, index: number): Promise<void> {
		const run = row.runs[index]!;
		return (run.started ??= (async () => {
			if (mounted) await mounted;
			if (run.gone) return;
			const behavior = behaviors[index]!;
			run.inputs = inputsOf(behavior, row);
			const symbol = await host.loadSymbol(behavior.symbolId);
			if (run.gone) return;
			const result = await symbol({
				graph: wire.graph,
				element: run.host,
				getElementHandle: host.getElementHandle,
				behaviorInputs: run.inputs,
				// An inline attach reads the row's names through these, as a row's handler does.
				locals: {
					...(repeat as { readonly locals?: () => object }).locals?.(),
					...rowLocals(wire.graph, repeat, row.key),
				},
			});
			const returned = rowBehaviorRun(result);
			if (run.gone) returned?.cleanup?.();
			else run.returned = returned;
		})());
	}
	const rowOfRunDueForUpdate = new Map<Run, Row>();
	function queueUpdate(run: Run, row: Row): void {
		const firstInThisPass = rowOfRunDueForUpdate.size === 0;
		rowOfRunDueForUpdate.set(run, row);
		if (firstInThisPass) void updateAfterPageUpdate();
	}
	// Once per write, after the pass that write started has updated the page and before the browser paints it.
	async function updateAfterPageUpdate(): Promise<void> {
		await wire.graph.pendingFlush?.();
		const due = [...rowOfRunDueForUpdate];
		rowOfRunDueForUpdate.clear();
		for (const [run, row] of due) {
			const index = row.runs.indexOf(run);
			if (run.gone || index < 0) continue;
			run.inputs = inputsOf(behaviors[index]!, row);
			run.returned?.update?.(...run.inputs);
		}
	}

	// A served row whose host has onIdle or onVisible starts when that fires, whichever path dispatches the event itself.
	const samePlace = (behavior: Behavior, event: ResumeKeyedRepeatRecord['rowEvents'][number]) =>
		event.hostPath.length === behavior.hostPath.length &&
		event.hostPath.every((step, at) => step === behavior.hostPath[at]) &&
		event.arm?.slot === behavior.arm?.slot &&
		event.arm?.arm === behavior.arm?.arm;
	const startsOn = behaviors.map((behavior) =>
		repeat.rowEvents.flatMap((event) =>
			samePlace(behavior, event) && (event.eventName === 'idle' || event.eventName === 'visible') ? [event.eventName] : [],
		),
	);
	const whenVisible = new Map<ResumeDomElement, Array<() => void>>();
	let visibility: IntersectionObserver | undefined;
	function startOnTrigger(rowRoot: RowRoot, row: Row, index: number): void {
		const run = row.runs[index]!;
		const go = () => void (rows.get(rowRoot) === row && row.runs[index] === run && !run.gone && start(row, index));
		if (startsOn[index]!.includes('idle')) (globalThis.requestIdleCallback ?? setTimeout)(go);
		if (startsOn[index]!.includes('visible') && typeof IntersectionObserver !== 'undefined') {
			visibility ??= new IntersectionObserver((entries) => {
				for (const entry of entries) {
					if (!entry.isIntersecting) continue;
					const target = entry.target as ResumeDomElement;
					visibility!.unobserve(entry.target);
					for (const each of whenVisible.get(target) ?? []) each();
					whenVisible.delete(target);
				}
			});
			whenVisible.set(run.host, [...(whenVisible.get(run.host) ?? []), go]);
			visibility.observe(run.host);
		}
	}
	function stop(run: Run | undefined): void {
		if (!run || run.gone) return;
		run.gone = true;
		if (whenVisible.delete(run.host)) visibility?.unobserve(run.host);
		run.returned?.cleanup?.();
	}
	function drop(rowRoot: RowRoot, entry: Row): void {
		for (const run of [...entry.runs].reverse()) stop(run);
		rows.delete(rowRoot);
		delete rowRoot.__marklessStartRowBehaviors;
		delete rowRoot.__marklessStopRowBehaviors;
		// A list in this row loses its rows with it.
		const walk = (node: ResumeDomNode): void => {
			for (const child of node.childNodes ?? []) {
				(child as RowRoot).__marklessStopRowBehaviors?.();
				walk(child);
			}
		};
		walk(rowRoot);
	}

	function row(rowRoot: RowRoot, rowKey: unknown, rowBuilt: boolean, armsOnly: boolean, armHost: (at: Behavior) => ResumeDomElement | undefined): void {
		// A row rebuilt under the same key replaces the one that left.
		for (const [other, entry] of rows) if (other !== rowRoot && Object.is(entry.key, rowKey) && !other.parentElement) drop(other, entry);
		const entry = rows.get(rowRoot) ?? { key: rowKey, runs: [] };
		const built = rowBuilt || allBuilt || (isSealed && !armsOnly);
		// An arm the row shows once its arms were first read was drawn by the browser after a write.
		const armShownByWrite = armsOnly && entry.armsSeen === true;
		entry.key = rowKey;
		rows.set(rowRoot, entry);
		for (const [index, behavior] of behaviors.entries()) {
			if (armsOnly && !behavior.arm) continue;
			const at = behavior.arm ? armHost(behavior) : marklessElementAt(rowRoot, behavior.hostPath);
			const was = entry.runs[index];
			if (was?.host === at) continue;
			const live = built || (behavior.arm ? armShownByWrite : was?.started !== undefined && !was.gone);
			stop(was);
			entry.runs[index] = at ? { host: at } : undefined;
			if (at && live)
				void Promise.resolve().then(() => {
					if (rows.get(rowRoot) === entry && entry.runs[index]?.host === at) void start(entry, index);
				});
			else if (at) startOnTrigger(rowRoot, entry, index);
		}
		if (armsOnly || behaviors.some((behavior) => behavior.arm && armHost(behavior))) entry.armsSeen = true;
		rowRoot.__marklessStartRowBehaviors = async (target) => {
			const starting: Array<Promise<void>> = [];
			for (const [index, run] of entry.runs.entries())
				if (run && !run.gone && (run.host === target || run.host.contains?.(target))) starting.push(start(entry, index));
			await Promise.all(starting);
		};
		rowRoot.__marklessStopRowBehaviors = () => rows.get(rowRoot) === entry && drop(rowRoot, entry);
	}

	function sync(rowRootsByKey: ReadonlyMap<unknown, ResumeDomNode>): void {
		const present = new Set<ResumeDomNode>(rowRootsByKey.values());
		for (const [rowRoot, entry] of rows) {
			if (!present.has(rowRoot) || !rowRoot.parentElement) {
				drop(rowRoot, entry);
				continue;
			}
			for (const [index, run] of entry.runs.entries()) {
				if (!run?.started || run.gone || !run.inputs) continue;
				const next = inputsOf(behaviors[index]!, entry);
				if (next.every((value, at) => Object.is(value, run.inputs![at]))) continue;
				if (run.returned?.update) {
					run.inputs = next;
					queueUpdate(run, entry);
					continue;
				}
				stop(run);
				entry.runs[index] = { host: run.host };
				void start(entry, index);
			}
		}
	}

	const reads = behaviors.flatMap((behavior) => behavior.inputGraphReads ?? []);
	for (const [at, read] of reads.entries())
		wire.storeContainerSubscription(
			wire.graph.subscribe({
				id: `row-behavior-input:${repeat.id}:${at}`,
				graphNodeId: read.graphNodeId,
				path: read.path,
				run: () => sync(new Map([...rows.keys()].map((rowRoot) => [rowRoot, rowRoot]))),
			}),
		);
	wire.storeContainerSubscription(() => {
		visibility?.disconnect();
		sync(new Map());
		wirings.delete(repeat);
	});
	return {
		row,
		sync,
		seal: () => void (isSealed = true),
	};
}

// What a row's behavior returned, as one shape: a cleanup function becomes `{ cleanup }`.
function rowBehaviorRun(result: unknown): Run['returned'] {
	if (typeof result === 'function') return { cleanup: result as () => unknown };
	if (result && typeof result === 'object') return result as Run['returned'];
	return undefined;
}
