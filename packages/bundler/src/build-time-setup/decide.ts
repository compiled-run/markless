import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import type { LinkResolveContext } from '../link-driver.ts';
import { planCall, setupCallLabel, sha256, withResultFiles, type PlannedCall } from './call-plan.ts';
import {
	callRuns,
	insideResultFiles,
	runResultFiles,
	type CallRuns,
	type CallRunsOptions,
	type InsidePlan,
} from './call-runs.ts';
import { insideSites, type InsideSite } from './inside-calls.ts';
import type { SetupCall } from './candidates.ts';
import { isDataModule } from '../hooks/call-reach.ts';
import type { ExportWriters } from '../hooks/export-writers.ts';
import {
	INLINE_SETUP_MAX_BYTES,
	SETUP_WORK_MIN,
	storingReadyPays,
	storingSetupPays,
	workNeeded,
	type SetupCostDecision,
} from './cost-model.ts';
import { valueDifference } from './differences.ts';
import type { SetupRunOutput } from './evaluate.ts';
import type { SetupReason } from './policy.ts';
import { storedFileOf } from './stored-file.ts';
import { unpackStoredValue } from './stored-setup-runtime.ts';

export type SetupDecision = {
	readonly call: string;
	readonly chosen: false | 'file' | 'inline';
	readonly reasons: readonly SetupReason[];
	readonly key?: string;
	readonly cost?: SetupCostDecision;
	readonly stored?: Uint8Array;
	/** No module in the call's reach and no file it read changed since the build that ran it. */
	readonly runsReused?: true;
	/** Read when ready: the module's call whose start begins fetching this result's file. */
	readonly headStart?: number;
	/** The calls made directly inside this one, each decided on its own while this call computes. */
	readonly inside?: readonly InsideDecision[];
	/** Modules the call's import graph evaluates and app files it read: what the key covers. */
	readonly inputs?: { readonly modules: readonly string[]; readonly files: readonly string[] };
};

/** A call made inside a candidate call (spec 16, "Calls inside a chosen call"), stored on its own price or declined. */
export type InsideDecision = {
	readonly site: InsideSite;
	readonly call: string;
	readonly chosen: false | 'file' | 'inline';
	readonly reasons: readonly SetupReason[];
	readonly key?: string;
	readonly cost?: SetupCostDecision;
	readonly stored?: Uint8Array;
};

export type SetupDecideOptions = CallRunsOptions & {
	readonly display: (path: string) => string;
	/** The whole app's writes into exported literals, built the first time a call needs them. */
	readonly exportWriters?: () => Promise<ExportWriters>;
};

/**
 * Decides each call of one module on its own: the analysis first, then two runs, then the cost model. Anything that
 * goes wrong while deciding a call declines it instead of failing the build.
 */
export async function decideSetupCalls(
	context: LinkResolveContext,
	importer: string,
	calls: readonly SetupCall[],
	options: SetupDecideOptions,
): Promise<SetupDecision[]> {
	const labels = calls.map((call) => setupCallLabel(call, options.display(importer)));
	const plans = await Promise.all(
		calls.map((call, index) =>
			safely(labels[index]!, () =>
				planCall(context, importer, call, options.display, options.exportWriters),
			),
		),
	);
	const feeds = new Set(calls.flatMap((call) => (call.resultArgs ?? []).map((result) => result.call)));
	const decisions = new Map<number, SetupDecision>();
	const results = new Map<number, PassedResult | SetupReason>();
	const finalPlans = new Map<number, PlannedCall>();
	// A call runs once every call whose result it takes has run: one layer of the module's calls at a time.
	let waiting = calls.map((_, index) => index);
	while (waiting.length > 0) {
		const layer = waiting.filter((index) =>
			(calls[index]!.resultArgs ?? []).every((result) => results.has(result.call)),
		);
		if (layer.length === 0) break;
		waiting = waiting.filter((index) => !layer.includes(index));
		const runnable: number[] = [];
		for (const index of layer) {
			const plan = plans[index]!;
			if (isDecision(plan)) decisions.set(index, plan);
			else if (!isPlanned(plan)) decisions.set(index, { call: labels[index]!, chosen: false, reasons: [...plan] });
			else {
				const filled = withResults(plan, results);
				if (!isPlanned(filled)) decisions.set(index, { call: plan.label, chosen: false, reasons: [...plan.reasons, filled] });
				else {
					finalPlans.set(index, withInside(filled));
					const bounded = boundedRefusal(filled);
					if (bounded) decisions.set(index, { call: plan.label, chosen: false, reasons: [...plan.reasons, bounded] });
					if (!bounded || feeds.has(index)) runnable.push(index);
				}
			}
			if (!runnable.includes(index)) results.set(index, NOT_RUN);
		}
		if (runnable.length === 0) continue;
		const layerPlans = runnable.map((index) => finalPlans.get(index)!);
		const fed = new Set(runnable.filter((index) => feeds.has(index)).map((index) => finalPlans.get(index)!.codeKey));
		const runs = await safely(labels[runnable[0]!]!, () =>
			callRuns(
				context,
				importer,
				layerPlans,
				options,
				(plan, first) =>
					(fed.has(plan.codeKey) ? firstRunRefusal(first) === null : worthSecondRun(plan, first, options)) ||
					insideDecisions(plan, [first], options).some(({ cost }) => cost?.store),
			),
		);
		for (const index of runnable) {
			const plan = finalPlans.get(index)!;
			const made = isDecision(runs) ? undefined : runs.get(plan.codeKey)!;
			if (!decisions.has(index))
				decisions.set(index, made ? decidedSafely(plan, made, options) : { ...(runs as SetupDecision), call: plan.label });
			const decision = decisions.get(index)!;
			// A call the page always fetches never runs, so nothing inside it does.
			const computes = !decision.chosen || decision.cost?.pays === 'link';
			const inside = made && computes ? insideDecisions(plan, made.runs, options) : [];
			if (inside.length > 0) decisions.set(index, { ...decision, inside });
			results.set(index, made ? passedResult(plan, made, options, decisions.get(index)!) : NOT_RUN);
		}
	}
	return withReadyStarts(
		calls,
		calls.map(
			(_, index) =>
				decisions.get(index) ?? {
					call: labels[index]!,
					chosen: false,
					reasons: [{ basis: 'proven', text: 'its arguments wait on each other' }],
				},
		),
	);
}

// A result read when ready is fetched when the call it takes a result from picks its combination, so that pick must name
// exactly one of its own.
function withReadyStarts(calls: readonly SetupCall[], decided: readonly SetupDecision[]): SetupDecision[] {
	const startedBy = (index: number) => {
		const { headStart } = decided[index]!;
		return headStart === undefined ? undefined : `${calls[index]!.start}:${headStart}`;
	};
	const shared = new Map<string, number>();
	for (const index of decided.keys()) {
		const started = startedBy(index);
		if (started) shared.set(started, (shared.get(started) ?? 0) + 1);
	}
	return decided.map((decision, index) => {
		const { headStart } = decision;
		if (headStart === undefined) return decision;
		const text =
			calls[index]!.finite && !calls[headStart]!.finite
				? `its own values are known only at the call, and ${setupCallName(calls[headStart]!)}, whose result it takes, picks none of them`
				: shared.get(startedBy(index)!)! > 1
					? `several of its combinations take the same result of ${setupCallName(calls[headStart]!)}, so which file to fetch is known only at the call`
					: undefined;
		if (!text) return decision;
		const { stored: _stored, headStart: _start, ...declined } = decision;
		return { ...declined, chosen: false, reasons: [...decision.reasons, { basis: 'proven', text }] };
	});
}

const setupCallName = (call: SetupCall) => ('local' in call ? call.local.name : call.exportName);

/**
 * What a call's runs give another call as an argument: its first run's result file and that result's key, and the
 * bytes the page waits on while it makes or fetches that result.
 */
type PassedResult = { readonly file: string; readonly key: string; readonly isPromise: boolean; readonly aheadBytes: number };

/** A call whose file can be asked for when the one call whose result it awaits starts, with the bytes that call waits on. */
type ReadyPlan = PlannedCall & { readonly headStart?: { readonly call: number; readonly bytes: number } };

const NOT_RUN: SetupReason = { basis: 'checked', text: 'is not run at build time' };

// The result passes on only when both runs agree, so the call taking it is checked against one value.
function passedResult(
	plan: PlannedCall,
	{ runs }: CallRuns,
	options: SetupDecideOptions,
	decision: SetupDecision,
): PassedResult | SetupReason {
	const [first, second] = runs as [SetupRunOutput, SetupRunOutput | undefined];
	const refusal = firstRunRefusal(first);
	if (refusal) return refusal;
	if (!second?.ok || second.sha !== (first as Run).sha)
		return { basis: 'checked', text: 'gives a different result in its second run' };
	const file = runResultFiles(options.workDir, plan.codeKey)[0];
	// The page waits on the files the call reads, or on its stored file when that is fetched and smaller.
	const inputs = readGzipBytes(plan, first as Run);
	const aheadBytes = decision.chosen === 'file' && decision.stored ? Math.min(inputs, decision.stored.length) : inputs;
	return { file, key: resultKey(plan, first as Run), isPromise: (first as Run).isPromise, aheadBytes };
}

function withResults(
	plan: PlannedCall,
	results: ReadonlyMap<number, PassedResult | SetupReason>,
): ReadyPlan | SetupReason {
	const passed: { index: number; file: string; key: string }[] = [];
	const awaited: { call: number; bytes: number }[] = [];
	for (const result of plan.call.resultArgs ?? []) {
		const from = results.get(result.call)!;
		if (!('file' in from))
			return { basis: 'checked', text: `argument ${result.index + 1}, the result of ${result.label}, ${from.text}` };
		if (from.isPromise && !result.awaited)
			return {
				basis: 'proven',
				text: `argument ${result.index + 1} is the promise ${result.label} returns, which the page passes on without waiting for it`,
			};
		passed.push({ index: result.index, file: from.file, key: from.key });
		if (from.isPromise) awaited.push({ call: result.call, bytes: from.aheadBytes });
	}
	if (passed.length === 0) return plan;
	const filled = withResultFiles(plan, passed);
	return awaited.length === 1 ? ({ ...filled, headStart: awaited[0]! } satisfies ReadyPlan) : filled;
}

export async function decideSetupCall(
	context: LinkResolveContext,
	importer: string,
	call: SetupCall,
	options: SetupDecideOptions,
): Promise<SetupDecision> {
	const [decision] = await decideSetupCalls(context, importer, [call], options);
	return decision!;
}

// The calls inside an imported function: the page keys their results by the function's arguments, so those must be the
// call's own values, not another call's result.
function withInside(plan: PlannedCall): InsidePlan {
	const { target, call } = plan;
	if (!('exportName' in call) || call.resultArgs?.length || target.virtualSources.has(target.entry)) return plan;
	const inside = insideSites(target.entry, readFileSync(target.entry, 'utf8'), target.exportName);
	return inside.length > 0 ? { ...plan, inside } : plan;
}

// Each inner site the call reached, priced on its own: read when ready, with the files the call read before reaching it
// as the head start. Both runs must agree on its result and its work.
function insideDecisions(plan: InsidePlan, runs: readonly SetupRunOutput[], options: SetupDecideOptions): InsideDecision[] {
	const [first, second] = runs;
	if (!first?.ok || !plan.inside) return [];
	const outer = plan.label.replace(/ in [^ ]+@\d+$/, '');
	return plan.inside.flatMap((site, index): InsideDecision[] => {
		const made = first.inside?.find((run) => run.site === index);
		// A call inside doing less work than any stored result needs is not a candidate, and the report leaves it out.
		if (!made || (made.work ?? 0) < SETUP_WORK_MIN) return [];
		const label = `${site.callee}(…) within ${outer} in ${options.display(site.module)}@${site.start}`;
		const declined = (text: string, extra: Partial<InsideDecision> = {}): InsideDecision[] => [
			{ site, call: label, chosen: false, reasons: [{ basis: 'checked', text }], ...extra },
		];
		if (!made.ok) return declined(`a call inside the run, but ${made.reason}`);
		const files = insideResultFiles(options.workDir, plan.codeKey, index);
		const value = readFileSync(files[0]);
		// A small result travels inside the module, as a sync call's does; a larger one is read when ready.
		const inline = value.length <= INLINE_SETUP_MAX_BYTES;
		const shipped = inline ? value : storedFileOf(options.workDir, value);
		const read = first.reads.slice(0, made.readsBefore).map((read) => read.file!);
		const cost = inline
			? storingSetupPays({ resultGzipBytes: gzipSync(value).length, resultBytes: value.length, inputGzipBytes: 0, work: made.work })
			: storingReadyPays({
					resultGzipBytes: shipped.length,
					resultBytes: value.length,
					inputGzipBytes: 0,
					work: made.work,
					fetchable: true,
					aheadBytes: read.reduce((total, path) => total + gzipSync(readFileSync(path)).length, 0),
				});
		const priced = costText(cost, value.length, 'the call it is made in');
		if (!cost.store) return declined(priced, { cost });
		const again = second?.ok ? second.inside?.find((run) => run.site === index) : undefined;
		if (!again?.ok || again.sha !== made.sha) return declined('the second run did not make the same result', { cost });
		if (again.work !== made.work) return declined(`its counted work changes between runs (${made.work} then ${again.work})`, { cost });
		return [
			{
				site,
				call: label,
				chosen: inline ? 'inline' : 'file',
				reasons: [
					{
						basis: 'proven',
						text: "called directly in the body of the function the build runs, keyed by that function's arguments, which it never reassigns",
					},
					{
						basis: 'checked',
						text: 'run once per call in both runs, with the same result and the same work; it changes its arguments only by writing into typed arrays they hold, and the page writes those values into them',
					},
					{ basis: 'checked', text: priced },
				],
				key: sha256(JSON.stringify([resultKey(plan, first as Run), site.start])).slice(0, 16),
				cost,
				stored: shipped,
			},
		];
	});
}

// A call that reads no app file pays only by its work; when the analysis bounds that work under the least that pays,
// the call is not run.
function boundedRefusal(plan: PlannedCall): SetupReason | null {
	const bound = plan.reach.workBound;
	if (bound === null || bound >= SETUP_WORK_MIN || readsAppFiles(plan)) return null;
	return {
		basis: 'proven',
		text: `reads no app file and can do at most ${bound} units of work, under the ${SETUP_WORK_MIN} a stored result needs: it is not run`,
	};
}

const readsAppFiles = (plan: PlannedCall) =>
	plan.reach.hostReads.some((read) => read.kind === 'network') || plan.reach.modules.some(isDataModule);

const isPlanned = (plan: unknown): plan is PlannedCall =>
	typeof plan === 'object' && plan !== null && 'codeKey' in plan;

const isDecision = (value: unknown): value is SetupDecision =>
	typeof value === 'object' && value !== null && 'chosen' in value;

function couldNotDecide(label: string, error: unknown): SetupDecision {
	return {
		call: label,
		chosen: false,
		reasons: [
			{
				basis: 'checked',
				text: `the build could not decide, so the call runs in the browser: ${String(error)}`,
			},
		],
	};
}

async function safely<T>(label: string, decide: () => Promise<T>): Promise<T | SetupDecision> {
	try {
		return await decide();
	} catch (error) {
		return couldNotDecide(label, error);
	}
}

function decidedSafely(plan: PlannedCall, runs: CallRuns, options: SetupDecideOptions): SetupDecision {
	try {
		return decided(plan, runs, options);
	} catch (error) {
		return couldNotDecide(plan.label, error);
	}
}

type Run = Extract<SetupRunOutput, { ok: true }>;

/** What storing a call's first-run result would cost the visitor, or why it can't be stored at all. */
type Priced = {
	readonly stored: Uint8Array;
	/** What the page downloads: a file's encoded bytes, or an inline result as its module carries it. */
	readonly shipped: Uint8Array;
	readonly key: string;
	readonly inputs: NonNullable<SetupDecision['inputs']>;
	readonly carried: 'file' | 'inline';
	readonly refusal?: SetupReason;
	readonly cost?: SetupCostDecision;
};

/** The first run's refusal: it failed, or it fetched something that is not one of the app's files. */
function firstRunRefusal(first: SetupRunOutput): SetupReason | null {
	if (!first.ok) return { basis: 'checked', text: `the run failed: ${first.reason}` };
	const missing = first.reads.find((read) => read.file === null);
	if (missing)
		return { basis: 'checked', text: `fetches ${missing.path}, which is not one of the app's files` };
	return null;
}

function priced(plan: ReadyPlan, first: Run, options: SetupDecideOptions): Priced {
	const stored = readFileSync(runResultFiles(options.workDir, plan.codeKey)[0]);
	const files = first.reads.map((read) => read.file!);
	const key = resultKey(plan, first).slice(0, 16);
	const inputs = {
		modules: plan.reach.modules.map(options.display),
		files: files.map(options.display),
	};
	const overLimit = !first.isPromise && stored.length > INLINE_SETUP_MAX_BYTES;
	// A sync call cannot wait for a file, but one the call it awaits gives a head start can be there by the time it runs.
	const carried = first.isPromise || (overLimit && plan.headStart) ? 'file' : 'inline';
	if (overLimit && carried === 'inline')
		return {
			stored,
			shipped: stored,
			key,
			inputs,
			carried,
			refusal: {
				basis: 'checked',
				text: `a sync call's result of ${stored.length} bytes is over the ${INLINE_SETUP_MAX_BYTES}-byte inline limit`,
			},
		};
	const shipped = carried === 'file' ? storedFileOf(options.workDir, stored) : stored;
	const priceOf = {
		// A host sends a stored file as it is, and compresses the module an inline result travels in.
		resultGzipBytes: carried === 'file' ? shipped.length : gzipSync(stored).length,
		resultBytes: stored.length,
		inputGzipBytes: readGzipBytes(plan, first),
		...(first.work === undefined ? {} : { work: first.work }),
		fetchable: carried === 'file',
	};
	const cost = overLimit ? storingReadyPays({ ...priceOf, aheadBytes: plan.headStart!.bytes }) : storingSetupPays(priceOf);
	return { stored, shipped, key, inputs, carried, cost };
}

// The gzip bytes of the app files a call reads; a data module other code still uses stays in the bundle, so it saves none.
function readGzipBytes(plan: PlannedCall, first: Run): number {
	const shared = new Set(plan.reach.sharedImports);
	const read = [
		...first.reads.map((read) => read.file!),
		...plan.reach.modules.filter((module) => isDataModule(module) && !shared.has(module)),
	];
	return read.reduce((total, path) => total + gzipSync(readFileSync(path)).length, 0);
}

// Every module the call's import graph evaluates, its arguments, and the bytes of every file its run read.
function resultKey(plan: PlannedCall, first: Run): string {
	const files = first.reads.map((read) => read.file!);
	return sha256(JSON.stringify([plan.codeKey, files.map((path) => sha256(readFileSync(path)))]));
}

/** A second run only checks a result the first run says is worth storing. */
export function worthSecondRun(plan: PlannedCall, first: SetupRunOutput, options: SetupDecideOptions): boolean {
	if (firstRunRefusal(first)) return false;
	const price = priced(plan, first as Run, options);
	return !price.refusal && price.cost!.store;
}

// The first run's checks and the cost model, then the second run's check.
function decided(plan: ReadyPlan, { runs, reused }: CallRuns, options: SetupDecideOptions): SetupDecision {
	const declined = (
		reasons: readonly SetupReason[],
		extra: Partial<SetupDecision> = {},
	): SetupDecision => ({ call: plan.label, chosen: false, reasons: [...plan.reasons, ...reasons], ...extra });
	const [first, second] = runs as [SetupRunOutput, SetupRunOutput | undefined];
	const refusal = firstRunRefusal(first);
	if (refusal) return declined([refusal]);
	const price = priced(plan, first as Run, options);
	const finished: SetupReason = {
		basis: 'checked',
		text: 'finished in the build host, and its result is plain data',
	};
	const { key, inputs, cost, stored } = price;
	if (price.refusal) return declined([finished, price.refusal], { key, inputs });
	const costReason: SetupReason = { basis: 'checked', text: costText(cost!, stored.length) };
	if (!cost!.store || !second) return declined([finished, costReason], { key, cost, inputs });
	if (!second.ok)
		return declined([finished, { basis: 'checked', text: `the second run failed: ${second.reason}` }]);
	if ((first as Run).sha !== second.sha)
		return declined([finished, { basis: 'checked', text: differenceText(plan, options) }]);
	if (second.repeatSha !== undefined && second.repeatSha !== second.sha)
		return declined([
			finished,
			{
				basis: 'checked',
				text: 'made again in the same run, it gave a different result: it depends on what earlier calls left behind',
			},
		]);
	if (cost!.pays !== 'bytes' && second.work !== cost!.work)
		return declined([
			finished,
			{
				basis: 'checked',
				text: `its counted work changes between runs (${cost!.work} then ${second.work ?? 'not counted'}), so two builds could choose differently`,
			},
		]);
	return {
		call: plan.label,
		chosen: price.carried,
		reasons: [
			...plan.reasons,
			finished,
			{
				basis: 'checked',
				text:
					cost!.pays !== 'bytes'
						? 'a second run, clock moved and randomness reseeded, gave byte-identical output, twice in the same module instance, and the same count of work'
						: 'a second run, clock moved and randomness reseeded, gave byte-identical output, twice in the same module instance',
			},
			costReason,
			...dataModuleReasons(plan, options),
		],
		key,
		cost,
		stored: price.shipped,
		inputs,
		...(reused ? { runsReused: true as const } : {}),
		...(cost!.pays === 'ready' ? { headStart: plan.headStart!.call } : {}),
	};
}

// A data module's object is shared by every importer, and the build sees only the call's reach, not every importer.
function dataModuleReasons(plan: PlannedCall, options: SetupDecideOptions): SetupReason[] {
	const data = plan.reach.modules.filter(isDataModule);
	if (data.length === 0) return [];
	return [
		{
			basis: 'checked',
			text: `reads ${data.map(options.display).join(', ')}, frozen in its runs, so the call itself writes none; that no other module writes them after they load is assumed, not proven`,
		},
	];
}

function differenceText(plan: PlannedCall, options: SetupDecideOptions): string {
	const [a, b] = runResultFiles(options.workDir, plan.codeKey);
	return describeDifference(readFileSync(a), readFileSync(b));
}

function costText(cost: SetupCostDecision, bytes: number, waitsOn = 'the call whose result it takes'): string {
	const result = `a ${bytes}-byte result is ${cost.resultGzipBytes} B ${cost.fetchable ? 'as a packed file' : 'gzip'}`;
	if (cost.pays === 'bytes')
		return `stored: ${result}, smaller than the ${cost.inputGzipBytes} B gzip of app files the call reads`;
	if (cost.pays === 'link')
		return `stored and still computable: ${result}, and its ${cost.work} units of work take about ${cost.computeMs} ms on the fastest machine measured against ${cost.decodeMs} ms to unpack it, so a page fetches it on a link of at least ${cost.fetchAboveBytesPerMs} bytes per ms and computes it otherwise`;
	if (cost.aheadBytes !== undefined) {
		const wait = `${waitsOn} waits on ${cost.aheadBytes} B, so its file arrives within that wait on a link of at most ${cost.fetchBelowBytesPerMs} bytes per ms`;
		const work = cost.work === undefined ? 'its work was not counted' : `its ${cost.work} units of work take about ${cost.computeMs} ms on the fastest machine measured against ${cost.decodeMs} ms to unpack it`;
		return cost.store
			? `read when ready: ${result}, over the inline limit for a sync call; ${work}, so fetching saves time on a link of at least ${cost.fetchAboveBytesPerMs} bytes per ms, and ${wait}; the page uses the file if it is there at the call and computes otherwise`
			: `declined: ${result}, over the inline limit for a sync call; ${work}, and ${wait}, so no link both saves time and brings the file in time`;
	}
	const files =
		cost.inputGzipBytes === 0
			? 'the call reads no app file'
			: `not smaller than the ${cost.inputGzipBytes} B gzip of app files the call reads`;
	const work =
		cost.work === undefined
			? 'its work was not counted'
			: `its ${cost.work} units of work are ${cost.pays === 'work' ? 'at least' : 'under'} the ${workNeeded(cost.resultGzipBytes)} a result that size needs`;
	return `${cost.store ? 'stored' : 'declined'}: ${result}, ${files}, and ${work}`;
}

function describeDifference(a: Uint8Array, b: Uint8Array): string {
	const { count, first } = valueDifference(
		unpackStoredValue(new Uint8Array(a).buffer),
		unpackStoredValue(new Uint8Array(b).buffer),
	);
	return `result changes between runs: ${count} values differ, first at ${first}`;
}
