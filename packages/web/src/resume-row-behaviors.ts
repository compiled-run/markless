// attach on elements of a keyed row, on the resume renderer: a row this runtime builds starts its behaviors once it is in the
// page; a row the server drew starts each one when an event dispatches on its host or inside it, as a plain element does.
import type { RuntimeGraph } from '@markless/runtime';
import { marklessElementAt } from './resume-anchor-census.ts';
import { findRepeatItemByKey } from './resume-keyed-repeats-lazy.ts';
import { rowBehaviorInputs } from './row-behavior-inputs.ts';
import type { ElementHandleRegistry, ResumeDomElement, ResumeDomNode, ResumeKeyedRepeatRecord, ResumeRuntimeInput } from './resume-types.ts';

type Behavior = NonNullable<ResumeKeyedRepeatRecord['rowBehaviors']>[number];
type RowRoot = ResumeDomElement & {
	__marklessStartRowBehaviors?: (target: ResumeDomElement) => Promise<void>;
	__marklessStopRowBehaviors?: () => void;
};
type Run = { readonly host: ResumeDomElement; inputs?: unknown[]; cleanup?: () => void; started?: Promise<void>; gone?: true };
type Row = { key: unknown; readonly runs: Array<Run | undefined> };

/** What a row's attach behaviors run with. `rowsBuilt`: the browser drew this page's rows, so none waits for a trigger. */
export type RowBehaviorsHost = {
	readonly loadSymbol: ResumeRuntimeInput['loadSymbol'];
	readonly getElementHandle: ElementHandleRegistry['get'];
	readonly rowsBuilt?: true;
};

export function wireRowBehaviors(
	wire: { readonly graph: RuntimeGraph; readonly storeContainerSubscription: (release: () => void) => void; readonly built?: true },
	repeat: ResumeKeyedRepeatRecord,
	host: RowBehaviorsHost,
	armHostOf: (rowRoot: ResumeDomElement, at: Behavior, rowKey: unknown) => ResumeDomElement | undefined,
) {
	const input = {
		...host,
		graph: wire.graph,
		repeat,
		itemOf: (rowKey: unknown) => findRepeatItemByKey(wire.graph, repeat, rowKey),
		storeContainerSubscription: wire.storeContainerSubscription,
	};
	const allBuilt = wire.built === true || host.rowsBuilt === true;
	const behaviors = repeat.rowBehaviors ?? [];
	const rows = new Map<RowRoot, Row>();
	const inputsOf = (behavior: Behavior, row: Row) =>
		rowBehaviorInputs(behavior, input.itemOf(row.key), (id, path) => input.graph.read(id, path));

	function start(row: Row, index: number): Promise<void> {
		const run = row.runs[index]!;
		return (run.started ??= (async () => {
			const behavior = behaviors[index]!;
			run.inputs = inputsOf(behavior, row);
			const symbol = await input.loadSymbol(behavior.symbolId);
			if (run.gone) return;
			const cleanup = await symbol({
				graph: input.graph,
				element: run.host,
				getElementHandle: input.getElementHandle,
				behaviorInputs: run.inputs,
			});
			if (typeof cleanup !== 'function') return;
			if (run.gone) (cleanup as () => void)();
			else run.cleanup = cleanup as () => void;
		})());
	}

	// A served row whose host has onIdle or onVisible starts when that fires, whichever path dispatches the event itself.
	const samePlace = (behavior: Behavior, event: ResumeKeyedRepeatRecord['rowEvents'][number]) =>
		event.hostPath.length === behavior.hostPath.length &&
		event.hostPath.every((step, at) => step === behavior.hostPath[at]) &&
		event.arm?.slot === behavior.arm?.slot &&
		event.arm?.arm === behavior.arm?.arm;
	const startsOn = behaviors.map((behavior) =>
		input.repeat.rowEvents.flatMap((event) =>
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
					const host = entry.target as unknown as ResumeDomElement;
					visibility!.unobserve(entry.target);
					for (const each of whenVisible.get(host) ?? []) each();
					whenVisible.delete(host);
				}
			});
			whenVisible.set(run.host, [...(whenVisible.get(run.host) ?? []), go]);
			visibility.observe(run.host as unknown as Element);
		}
	}
	function stop(run: Run | undefined): void {
		if (!run || run.gone) return;
		run.gone = true;
		if (whenVisible.delete(run.host)) visibility?.unobserve(run.host as unknown as Element);
		run.cleanup?.();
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

	/**
	 * A row this repeat adopted from the server (`built` false) or built. `armsOnly`: only its arm hosts changed; an arm the
	 * row then shows is the browser's unless `servedArms`, the served row's own arms that only now became readable.
	 */
	function row(rowRoot: RowRoot, rowKey: unknown, rowBuilt: boolean, armsOnly: boolean, servedArms: boolean): void {
		const built = rowBuilt || allBuilt;
		const armShownByWrite = armsOnly && !servedArms;
		const armHost = (behavior: Behavior) => armHostOf(rowRoot, behavior, rowKey);
		// A row rebuilt under the same key replaces the one that left.
		for (const [other, entry] of rows) if (other !== rowRoot && Object.is(entry.key, rowKey) && !other.parentElement) drop(other, entry);
		const entry = rows.get(rowRoot) ?? { key: rowKey, runs: [] };
		entry.key = rowKey;
		rows.set(rowRoot, entry);
		for (const [index, behavior] of behaviors.entries()) {
			if (armsOnly && !behavior.arm) continue;
			const host = behavior.arm ? armHost(behavior) : marklessElementAt(rowRoot, behavior.hostPath);
			const was = entry.runs[index];
			if (was?.host === host) continue;
			const live = built || (behavior.arm ? armShownByWrite : was?.started !== undefined && !was.gone);
			stop(was);
			entry.runs[index] = host ? { host } : undefined;
			if (host && live)
				void Promise.resolve().then(() => {
					if (rows.get(rowRoot) === entry && entry.runs[index]?.host === host) void start(entry, index);
				});
			else if (host) startOnTrigger(rowRoot, entry, index);
		}
		rowRoot.__marklessStartRowBehaviors = async (target) => {
			const starting: Array<Promise<void>> = [];
			for (const [index, run] of entry.runs.entries())
				if (run && !run.gone && (run.host === target || run.host.contains?.(target))) starting.push(start(entry, index));
			await Promise.all(starting);
		};
		rowRoot.__marklessStopRowBehaviors = () => rows.get(rowRoot) === entry && drop(rowRoot, entry);
	}

	/** After a pass over the rows: a row that left cleans up, and a started behavior whose arguments changed runs again. */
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
				stop(run);
				entry.runs[index] = { host: run.host };
				void start(entry, index);
			}
		}
	}

	const reads = behaviors.flatMap((behavior) => behavior.inputGraphReads ?? []);
	for (const [at, read] of reads.entries())
		input.storeContainerSubscription(
			input.graph.subscribe({
				id: `row-behavior-input:${input.repeat.id}:${at}`,
				graphNodeId: read.graphNodeId,
				path: read.path,
				run: () => sync(new Map([...rows.keys()].map((rowRoot) => [rowRoot, rowRoot]))),
			}),
		);
	input.storeContainerSubscription(() => {
		visibility?.disconnect();
		sync(new Map());
	});
	return { row, sync };
}
