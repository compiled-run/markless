// The speed budget: an app rung's `speed-budget.json` holds, per phone and per step of its journey, the most work the host may
// do for that step (Dragon calls, style entries built). The host counts its own work and writes the running totals; the flow
// reads them after every step, and a step that does more work than recorded fails the rung. Counts, never times.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { exec } from '../exec.ts';
import type { ProofFlowStep } from '../flow.ts';
import type { FlowFailure } from '../maestro.ts';
import { PROOF_APP_ID, PROOF_PLATFORMS, type ProofPlatform } from '../proof-app.ts';
import type { ProofReport } from '../report.ts';

export const SPEED_BUDGET_FILE = 'speed-budget.json';
/** The launch argument (iOS `-markless-counts`, an Android extra) that has the host write its running totals. */
export const COUNTS_ARGUMENT = 'markless-counts';
/** The file the host writes them to: in the app's Documents on iOS, its external files folder on Android. */
export const COUNTS_FILE = 'markless-counts.json';
/** The Maestro env variable the flow reads the harness's counts reader at. */
export const COUNTS_URL_VARIABLE = 'COUNTS_URL';
/** The planted fault: every layout of a page at its size calls Dragon twice. The speed budget must fail with it. */
export const RELAYOUT_FAULT_ARGUMENT = 'markless-fault-relayout';

/**
 * What a host writes: the process it counts in, its work since that process started (what a budget limits) and the events
 * it saw (screens built, data arriving), which name what a step did.
 */
export type HostCounts = {
	readonly process: number;
	readonly work: Readonly<Record<string, number>>;
	readonly events: Readonly<Record<string, number>>;
};

/** One step's work and events: the difference between the totals read after it and after the step before. */
export type StepCounts = {
	readonly step: string;
	readonly work: Readonly<Record<string, number>>;
	readonly events: Readonly<Record<string, number>>;
};

/** One step's budget: its name (`03-tap`) and the most of each kind of work it may do. */
export type StepBudget = { readonly step: string } & Readonly<Record<string, number | string>>;

export type SpeedBudget = Readonly<Partial<Record<ProofPlatform, ReadonlyArray<StepBudget>>>>;

const stepName = (index: number, step: ProofFlowStep) => `${String(index).padStart(2, '0')}-${step.action}`;

function isCountMap(value: unknown): value is Record<string, number> {
	return (
		typeof value === 'object' &&
		value !== null &&
		Object.values(value).every((count) => Number.isInteger(count) && (count as number) >= 0)
	);
}

/** Reads a host's counts file, refusing a shape the guard cannot check. */
export function parseHostCounts(text: string): HostCounts {
	const value = JSON.parse(text) as unknown;
	if (
		typeof value !== 'object' ||
		value === null ||
		!Number.isInteger((value as HostCounts).process) ||
		!isCountMap((value as HostCounts).work) ||
		!isCountMap((value as HostCounts).events)
	)
		throw new Error(`not a host's counts: ${text.slice(0, 200)}`);
	return value as HostCounts;
}

function difference(now: Readonly<Record<string, number>>, before: Readonly<Record<string, number>>) {
	return Object.fromEntries(Object.entries(now).map(([name, count]) => [name, count - (before[name] ?? 0)]));
}

/**
 * Each step's counts from the totals read after it. A step after which another process counts (the app was relaunched) did
 * all of that process's work.
 */
export function stepCounts(
	steps: ReadonlyArray<ProofFlowStep>,
	reads: ReadonlyArray<HostCounts | string | undefined>,
): { readonly steps: StepCounts[]; readonly problems: string[] } {
	const out: StepCounts[] = [];
	const problems: string[] = [];
	let before: HostCounts | undefined;
	for (const [index, step] of steps.entries()) {
		const name = stepName(index, step);
		const read = reads[index];
		if (read === undefined || typeof read === 'string') {
			problems.push(`${name}: the host's counts were not read (${read ?? 'no read after this step'})`);
			continue;
		}
		const same = before !== undefined && before.process === read.process;
		out.push({
			step: name,
			work: same ? difference(read.work, before!.work) : read.work,
			events: same ? difference(read.events, before!.events) : read.events,
		});
		before = read;
	}
	return { steps: out, problems };
}

/** The failures of one run's steps against the platform's budget, and the steps that did less work than recorded. */
export function checkSpeedBudget(
	budget: SpeedBudget,
	platform: ProofPlatform,
	steps: ReadonlyArray<StepCounts>,
): { readonly failures: string[]; readonly under: string[] } {
	const failures: string[] = [];
	const under: string[] = [];
	const limits = budget[platform];
	if (limits === undefined) return { failures: [`${SPEED_BUDGET_FILE} has no budget for ${platform}`], under };
	if (limits.length !== steps.length || limits.some((limit, index) => limit.step !== steps[index]!.step))
		return {
			failures: [
				`${SPEED_BUDGET_FILE} budgets the steps ${limits.map((limit) => limit.step).join(', ')} on ${platform}, the journey has ${steps.map((step) => step.step).join(', ')}`,
			],
			under,
		};
	for (const [index, step] of steps.entries()) {
		for (const [name, most] of Object.entries(limits[index]!)) {
			if (name === 'step') continue;
			const did = step.work[name];
			if (did === undefined) failures.push(`${step.step}: the host counts no ${name}, which the budget limits`);
			else if (did > (most as number)) failures.push(`${step.step}: ${did} ${name}, the budget is ${most}`);
			else if (did < (most as number)) under.push(`${step.step}: ${did} ${name}, the budget is ${most}`);
		}
	}
	return { failures, under };
}

/** The budget that records each step's most work over the runs given, per platform: today's counts as the limit. */
export function recordSpeedBudget(runs: ReadonlyArray<{ readonly platform: ProofPlatform; readonly steps: ReadonlyArray<StepCounts> }>): SpeedBudget {
	if (runs.length === 0) throw new Error('no run to record a speed budget from');
	const budget: Partial<Record<ProofPlatform, StepBudget[]>> = {};
	for (const platform of PROOF_PLATFORMS) {
		const own = runs.filter((run) => run.platform === platform);
		if (own.length === 0) continue;
		const names = own[0]!.steps.map((step) => step.step);
		for (const run of own)
			if (run.steps.map((step) => step.step).join() !== names.join())
				throw new Error(`two ${platform} runs have different steps: ${names.join(', ')} and ${run.steps.map((step) => step.step).join(', ')}`);
		budget[platform] = names.map((step, index) => {
			const most: Record<string, number> = {};
			for (const run of own)
				for (const [name, count] of Object.entries(run.steps[index]!.work)) most[name] = Math.max(most[name] ?? 0, count);
			return { step, ...Object.fromEntries(Object.entries(most).sort(([a], [b]) => a.localeCompare(b))) };
		});
	}
	return budget;
}

/**
 * The speed guard's verdict on a flow that passed: each step's counts, and a failure when a read is missing or (with a
 * budget) a step did more work than it allows. `under` names the steps that did less, whose limit can come down.
 */
export function speedVerdict(input: {
	readonly steps: ReadonlyArray<ProofFlowStep>;
	readonly reads: ReadonlyArray<HostCounts | string | undefined>;
	readonly platform: ProofPlatform;
	readonly budget?: SpeedBudget;
}): { readonly steps: StepCounts[]; readonly failure: FlowFailure | null; readonly under: string[] } {
	const counted = stepCounts(input.steps, input.reads);
	const checked = input.budget ? checkSpeedBudget(input.budget, input.platform, counted.steps) : { failures: [], under: [] };
	const failures = [...counted.problems, ...checked.failures];
	return {
		steps: counted.steps,
		failure: failures.length > 0 ? { step: -1, action: 'speed-budget', role: 'unknown', message: failures.join('\n') } : null,
		under: checked.under,
	};
}

export function readSpeedBudget(rungDir: string): SpeedBudget | undefined {
	const file = join(rungDir, SPEED_BUDGET_FILE);
	return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as SpeedBudget) : undefined;
}

/** Reads the running totals the app on `device` wrote, after removing any an earlier install left. */
export async function hostCountsReader(input: {
	readonly platform: ProofPlatform;
	readonly device: string;
	readonly adb?: string;
}): Promise<() => Promise<HostCounts>> {
	if (input.platform === 'ios') {
		const container = (await exec('xcrun', ['simctl', 'get_app_container', input.device, PROOF_APP_ID, 'data'])).stdout.trim();
		const file = join(container, 'Documents', COUNTS_FILE);
		rmSync(file, { force: true });
		return async () => {
			if (!existsSync(file)) throw new Error(`the app wrote no ${COUNTS_FILE}`);
			return parseHostCounts(readFileSync(file, 'utf8'));
		};
	}
	const adb = input.adb ?? 'adb';
	const remote = `/sdcard/Android/data/${PROOF_APP_ID}/files/${COUNTS_FILE}`;
	await exec(adb, ['-s', input.device, 'shell', 'rm', '-f', remote]);
	return async () => {
		const out = await exec(adb, ['-s', input.device, 'shell', 'cat', remote], { allowFailure: true });
		if (out.code !== 0 || out.stdout.trim() === '') throw new Error(`the app wrote no ${COUNTS_FILE}`);
		return parseHostCounts(out.stdout);
	};
}

if (import.meta.main) {
	// node src/harness/checks/speed-budget.ts record <rung folder> <report.json>...: writes the rung's budget from passing reports.
	const { positionals } = parseArgs({ allowPositionals: true });
	const [command, rungDir, ...reports] = positionals;
	if (command !== 'record' || rungDir === undefined || reports.length === 0) {
		console.error('usage: speed-budget.ts record <rung folder> <report.json>...');
		process.exit(2);
	}
	const name = basename(resolve(rungDir));
	const runs = reports.flatMap((file) => {
		const report = JSON.parse(readFileSync(file, 'utf8')) as ProofReport;
		return report.rungs
			.filter((rung) => rung.name === name)
			.map((rung) => {
				if (rung.failure || rung.steps === undefined) throw new Error(`${file}: ${name} did not pass with its counts read`);
				return { platform: report.platform, steps: rung.steps };
			});
	});
	const budget = recordSpeedBudget(runs);
	writeFileSync(join(rungDir, SPEED_BUDGET_FILE), `${JSON.stringify(budget, null, '\t')}\n`);
	for (const run of runs)
		for (const step of run.steps)
			console.log(`${run.platform} ${step.step} work ${JSON.stringify(step.work)} events ${JSON.stringify(step.events)}`);
}
