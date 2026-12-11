import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import type { LinkResolveContext } from '../link-driver.ts';
import { planCall, setupCallLabel, sha256, type PlannedCall } from './call-plan.ts';
import { callRuns, runResultFiles, type CallRuns, type CallRunsOptions } from './call-runs.ts';
import type { SetupCall } from './candidates.ts';
import {
	INLINE_SETUP_MAX_BYTES,
	SETUP_MIN_SAVING_MS,
	storingSetupPays,
	type SetupCostDecision,
} from './cost-model.ts';
import { valueDifference } from './differences.ts';
import type { SetupRunOutput } from './evaluate.ts';
import type { SetupReason } from './policy.ts';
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
	/** Modules the call's import graph evaluates and app files it read: what the key covers. */
	readonly inputs?: { readonly modules: readonly string[]; readonly files: readonly string[] };
};

export type SetupDecideOptions = CallRunsOptions & { readonly display: (path: string) => string };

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
			safely(labels[index]!, () => planCall(context, importer, call, options.display)),
		),
	);
	const runnable = plans.filter(isPlanned);
	const runs = await safely(labels[0]!, () => callRuns(context, importer, runnable, options));
	return plans.map((plan, index): SetupDecision => {
		if (isDecision(plan)) return plan;
		if (!isPlanned(plan)) return { call: labels[index]!, chosen: false, reasons: [...plan] };
		if (isDecision(runs)) return { ...runs, call: plan.label };
		return decidedSafely(plan, runs.get(plan.codeKey)!, options);
	});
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

// The runs' checks, then the key and the cost model.
function decided(plan: PlannedCall, { runs, reused }: CallRuns, options: SetupDecideOptions): SetupDecision {
	const declined = (
		reasons: SetupReason[],
		extra: Partial<SetupDecision> = {},
	): SetupDecision => ({ call: plan.label, chosen: false, reasons, ...extra });
	const resultFiles = runResultFiles(options.workDir, plan.codeKey);
	const checked = checkRuns(runs, resultFiles);
	if (checked.refusal) return declined([...plan.reasons, checked.refusal]);
	const first = runs[0] as Extract<SetupRunOutput, { ok: true }>;
	const reasons = [...plan.reasons, ...checked.passed];
	const stored = readFileSync(resultFiles[0]);
	const files = first.reads.map((read) => read.file!);
	const key = sha256(
		JSON.stringify([plan.codeKey, files.map((path) => sha256(readFileSync(path)))]),
	).slice(0, 16);
	const inputs = {
		modules: plan.reach.modules.map(options.display),
		files: files.map(options.display),
	};
	const carried = first.isPromise ? 'file' : 'inline';
	if (carried === 'inline' && stored.length > INLINE_SETUP_MAX_BYTES)
		return declined(
			[
				...reasons,
				{
					basis: 'checked',
					text: `a sync call's result of ${stored.length} bytes is over the ${INLINE_SETUP_MAX_BYTES}-byte inline limit`,
				},
			],
			{ key, inputs },
		);
	const cost = storingSetupPays({
		resultGzipBytes: gzipSync(stored).length,
		inputGzipBytes: files.reduce(
			(total, path) => total + gzipSync(readFileSync(path)).length,
			0,
		),
		inputFiles: files.length,
		computeMs: first.computeMs,
		decodeMs: first.decodeMs,
		carried,
	});
	reasons.push({ basis: 'checked', text: costText(cost, stored.length) });
	if (!cost.store) return declined(reasons, { key, cost, inputs });
	return {
		call: plan.label,
		chosen: carried,
		reasons,
		key,
		cost,
		stored,
		inputs,
		...(reused ? { runsReused: true as const } : {}),
	};
}

function checkRuns(
	runs: readonly SetupRunOutput[],
	resultFiles: [string, string],
): { refusal?: SetupReason; passed: SetupReason[] } {
	const [first, second] = runs as [SetupRunOutput, SetupRunOutput];
	if (!first.ok)
		return {
			refusal: { basis: 'checked', text: `the run failed: ${first.reason}` },
			passed: [],
		};
	if (!second.ok)
		return {
			refusal: { basis: 'checked', text: `the second run failed: ${second.reason}` },
			passed: [],
		};
	const missing = first.reads.filter((read) => read.file === null);
	if (missing.length > 0)
		return {
			refusal: {
				basis: 'checked',
				text: `fetches ${missing[0]!.path}, which is not one of the app's files`,
			},
			passed: [],
		};
	if (first.sha !== second.sha)
		return {
			refusal: {
				basis: 'checked',
				text: describeDifference(readFileSync(resultFiles[0]), readFileSync(resultFiles[1])),
			},
			passed: [],
		};
	return {
		passed: [
			{ basis: 'checked', text: 'finished in the build host, and its result is plain data' },
			{
				basis: 'checked',
				text: 'a second run, clock moved and randomness reseeded, gave byte-identical output',
			},
		],
	};
}

// Bytes and the outcome only: measured times vary between builds, and the report is a build output.
function costText(cost: SetupCostDecision, bytes: number): string {
	const outcome = cost.store ? 'stored' : 'declined';
	const saving = cost.store ? 'saves at least' : 'does not save';
	return `${outcome}: a ${bytes}-byte result; for the reference visitor, fetching it ${saving} ${SETUP_MIN_SAVING_MS} ms over running the call`;
}

function describeDifference(a: Uint8Array, b: Uint8Array): string {
	const { count, first } = valueDifference(
		unpackStoredValue(new Uint8Array(a).buffer),
		unpackStoredValue(new Uint8Array(b).buffer),
	);
	return `result changes between runs: ${count} values differ, first at ${first}`;
}
