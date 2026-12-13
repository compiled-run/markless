import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { LinkResolveContext } from '../link-driver.ts';
import { sha256, type PlannedCall } from './call-plan.ts';
import { runSetupCalls, type SetupRunOutput } from './evaluate.ts';
import { bundleRunFile } from './run-file.ts';
import { WORK_COUNT_EXPORT, workCountExport } from './work-count.ts';
import { isDataModule } from '../hooks/call-reach.ts';

export type CallRunsOptions = {
	readonly publicDir: string;
	readonly workDir: string;
	/** `import.meta.env` as the app's build fills it in. */
	readonly env?: Readonly<Record<string, unknown>>;
};

/** A call's runs, one or both, and whether an earlier build made them. */
export type CallRuns = { readonly runs: readonly SetupRunOutput[]; readonly reused: boolean };

/** Whether a call's first run earns it a second: a call the first run already declines needs no check. */
export type WorthSecondRun = (plan: PlannedCall, first: SetupRunOutput) => boolean;

/** The two runs' results of a call, as files in the work folder. */
export const runResultFiles = (workDir: string, codeKey: string): [string, string] => [
	join(workDir, `${codeKey}.a.bin`),
	join(workDir, `${codeKey}.b.bin`),
];

/**
 * The runs of each planned call, by its key: an earlier build's when nothing they depend on changed, otherwise new
 * ones. One module's new calls share a bundle and a process per run.
 */
export async function callRuns(
	context: LinkResolveContext,
	importer: string,
	planned: readonly PlannedCall[],
	options: CallRunsOptions,
	worthSecondRun: WorthSecondRun,
): Promise<Map<string, CallRuns>> {
	mkdirSync(options.workDir, { recursive: true });
	const byKey = new Map<string, CallRuns>();
	const fresh = new Map<string, PlannedCall>();
	for (const plan of planned) {
		const cached = cachedRuns(options.workDir, plan.codeKey);
		// A build that wanted no second run kept one; this build may want it, for a result another call takes.
		const complete = cached && (cached.length > 1 || !worthSecondRun(plan, cached[0]!));
		if (complete) byKey.set(plan.codeKey, { runs: cached, reused: true });
		else fresh.set(plan.codeKey, plan);
	}
	if (fresh.size === 0) return byKey;
	const runs = await runInTwoSteps(context, importer, [...fresh.values()], options, worthSecondRun);
	for (const [codeKey, outputs] of runs) {
		rememberRuns(options.workDir, codeKey, outputs);
		byKey.set(codeKey, { runs: outputs, reused: false });
	}
	return byKey;
}

const CALL_EXPORT = '__marklessCall';

// The second run moves the clock by 2.5 hours and seeds randomness differently: a result that depends on either changes.
async function runInTwoSteps(
	context: LinkResolveContext,
	importer: string,
	plans: readonly PlannedCall[],
	options: CallRunsOptions,
	worthSecondRun: WorthSecondRun,
): Promise<Map<string, SetupRunOutput[]>> {
	const batch = sha256(plans.map((plan) => plan.codeKey).join('\n')).slice(0, 16);
	const file = join(options.workDir, `${batch}.run.mjs`);
	try {
		await bundleRunFile(context, {
			...runEntry(importer, plans),
			env: options.env ?? {},
			outFile: file,
		});
	} catch (error) {
		const failed: SetupRunOutput = {
			ok: false,
			reason: `its code could not be bundled for the run: ${String(error)}`,
			reads: [],
		};
		return new Map(plans.map((plan) => [plan.codeKey, [failed]]));
	}
	const run = { file, batch, options, freeze: dataExports(plans) };
	const indexed = plans.map((plan, index) => ({ plan, index }));
	const first = await runSide(run, indexed, 1, 0, 'a');
	const second = indexed.filter(({ plan }, at) => worthSecondRun(plan, first[at]!));
	const secondOutputs = second.length > 0 ? await runSide(run, second, 2, 9_000_000, 'b') : [];
	const outputs = new Map(plans.map((plan, at) => [plan.codeKey, [first[at]!]]));
	second.forEach(({ plan }, at) => outputs.get(plan.codeKey)!.push(secondOutputs[at]!));
	return outputs;
}

type RunFile = {
	readonly file: string;
	readonly batch: string;
	readonly options: CallRunsOptions;
	readonly freeze: readonly string[];
};

async function runSide(
	{ file, batch, options, freeze }: RunFile,
	calls: readonly { readonly plan: PlannedCall; readonly index: number }[],
	seed: number,
	clockOffsetMs: number,
	side: 'a' | 'b',
): Promise<SetupRunOutput[]> {
	const outDir = join(options.workDir, `${batch}.${side}`);
	mkdirSync(outDir, { recursive: true });
	try {
		const outputs = await runSetupCalls({
			file,
			calls: calls.map(({ plan, index }) => ({
				exportName: `${CALL_EXPORT}${index}`,
				args: plan.call.args,
				...(plan.resultFiles ? { resultArgs: plan.resultFiles } : {}),
				resultFile: `${plan.codeKey}.bin`,
				writesModuleState: plan.reach.moduleWrites.length > 0,
			})),
			publicDir: options.publicDir,
			seed,
			clockOffsetMs,
			outDir,
			repeat: side === 'b',
			workCount: WORK_COUNT_EXPORT,
			...(freeze.length > 0 ? { freeze } : {}),
		});
		for (const [at, output] of outputs.entries()) {
			if (!output.ok) continue;
			const codeKey = calls[at]!.plan.codeKey;
			renameSync(join(outDir, `${codeKey}.bin`), join(options.workDir, `${codeKey}.${side}.bin`));
		}
		return outputs;
	} finally {
		rmSync(outDir, { recursive: true, force: true });
	}
}

// One module the runs import: each call's function, under a name of its own.
function runEntry(
	importer: string,
	plans: readonly PlannedCall[],
): { readonly entry: string; readonly virtualSources: ReadonlyMap<string, string> } {
	const entry = `${importer}.markless-build-calls.ts`;
	const exports = plans.map(
		(plan, index) =>
			`export { ${plan.target.exportName} as ${CALL_EXPORT}${index} } from ${JSON.stringify(plan.target.entry)};`,
	);
	for (const [index, module] of dataModules(plans).entries())
		exports.push(`export { default as ${DATA_EXPORT}${index} } from ${JSON.stringify(module)};`);
	return {
		entry,
		virtualSources: new Map([
			...plans.flatMap((plan) => [...plan.target.virtualSources]),
			[entry, [...exports, workCountExport].join('\n')],
		]),
	};
}

const DATA_EXPORT = '__marklessData';

// The data modules the calls read: the runs freeze them, so a call that writes its own input fails.
const dataModules = (plans: readonly PlannedCall[]) => [
	...new Set(plans.flatMap((plan) => plan.reach.modules.filter(isDataModule))),
];

const dataExports = (plans: readonly PlannedCall[]) =>
	dataModules(plans).map((_, index) => `${DATA_EXPORT}${index}`);

type RunRecord = { readonly runs: readonly SetupRunOutput[]; readonly fileHashes: [string, string][] };

// The key: every module the call's import graph evaluates (in `codeKey`), then the bytes of every file the run read.
function cachedRuns(workDir: string, codeKey: string): readonly SetupRunOutput[] | null {
	const recordFile = join(workDir, `${codeKey}.json`);
	if (!existsSync(recordFile)) return null;
	const record = JSON.parse(readFileSync(recordFile, 'utf8')) as RunRecord;
	// Runs kept by a build that did not count work would report a different decision than this build makes.
	if (record.runs.some((run) => run.ok && run.work === undefined)) return null;
	for (const [path, hash] of record.fileHashes) {
		if (!existsSync(path) || sha256(readFileSync(path)) !== hash) return null;
	}
	return record.runs;
}

function rememberRuns(workDir: string, codeKey: string, runs: readonly SetupRunOutput[]) {
	const [first] = runs;
	if (!first?.ok) return;
	const fileHashes = first.reads.flatMap((read): [string, string][] =>
		read.file ? [[read.file, sha256(readFileSync(read.file))]] : [],
	);
	const record: RunRecord = { runs, fileHashes };
	writeFileSync(join(workDir, `${codeKey}.json`), JSON.stringify(record));
}
