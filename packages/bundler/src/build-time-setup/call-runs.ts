import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { LinkResolveContext } from '../link-driver.ts';
import { sha256, type PlannedCall } from './call-plan.ts';
import { runSetupCalls, type SetupRunOutput } from './evaluate.ts';
import { bundleRunFile } from './run-file.ts';

export type CallRunsOptions = {
	readonly publicDir: string;
	readonly workDir: string;
	/** `import.meta.env` as the app's build fills it in. */
	readonly env?: Readonly<Record<string, unknown>>;
};

/** Both runs of a call, and whether an earlier build made them. */
export type CallRuns = { readonly runs: readonly SetupRunOutput[]; readonly reused: boolean };

/** The two runs' results of a call, as files in the work folder. */
export const runResultFiles = (workDir: string, codeKey: string): [string, string] => [
	join(workDir, `${codeKey}.a.bin`),
	join(workDir, `${codeKey}.b.bin`),
];

/**
 * The runs of each planned call, by its key: an earlier build's when nothing they depend on changed, otherwise new
 * ones. One module's new calls share a bundle and a pair of processes; each call still gets fresh module state.
 */
export async function callRuns(
	context: LinkResolveContext,
	importer: string,
	planned: readonly PlannedCall[],
	options: CallRunsOptions,
): Promise<Map<string, CallRuns>> {
	mkdirSync(options.workDir, { recursive: true });
	const byKey = new Map<string, CallRuns>();
	const fresh = new Map<string, PlannedCall>();
	for (const plan of planned) {
		const cached = cachedRuns(options.workDir, plan.codeKey);
		if (cached) byKey.set(plan.codeKey, { runs: cached, reused: true });
		else fresh.set(plan.codeKey, plan);
	}
	if (fresh.size === 0) return byKey;
	const runs = await runTogether(context, importer, [...fresh.values()], options);
	for (const [index, plan] of [...fresh.values()].entries()) {
		const both = [runs[0][index]!, runs[1][index]!];
		rememberRuns(options.workDir, plan.codeKey, both);
		byKey.set(plan.codeKey, { runs: both, reused: false });
	}
	return byKey;
}

const CALL_EXPORT = '__marklessCall';

// The second run moves the clock by 2.5 hours and seeds randomness differently: a result that depends on either changes.
async function runTogether(
	context: LinkResolveContext,
	importer: string,
	plans: readonly PlannedCall[],
	options: CallRunsOptions,
): Promise<[SetupRunOutput[], SetupRunOutput[]]> {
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
		const all = plans.map(() => failed);
		return [all, all];
	}
	const calls = plans.map((plan, index) => ({
		exportName: `${CALL_EXPORT}${index}`,
		args: plan.call.args,
		resultFile: `${plan.codeKey}.bin`,
		writesModuleState: plan.reach.moduleWrites.length > 0,
	}));
	const run = async (seed: number, clockOffsetMs: number, side: 'a' | 'b') => {
		const outDir = join(options.workDir, `${batch}.${side}`);
		mkdirSync(outDir, { recursive: true });
		try {
			const outputs = await runSetupCalls({
				file,
				calls,
				publicDir: options.publicDir,
				seed,
				clockOffsetMs,
				outDir,
			});
			for (const [index, output] of outputs.entries()) {
				if (!output.ok) continue;
				const codeKey = plans[index]!.codeKey;
				renameSync(join(outDir, `${codeKey}.bin`), join(options.workDir, `${codeKey}.${side}.bin`));
			}
			return outputs;
		} finally {
			rmSync(outDir, { recursive: true, force: true });
		}
	};
	return Promise.all([run(1, 0, 'a'), run(2, 9_000_000, 'b')]);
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
	return {
		entry,
		virtualSources: new Map([
			...plans.flatMap((plan) => [...plan.target.virtualSources]),
			[entry, exports.join('\n')],
		]),
	};
}

type RunRecord = { readonly runs: SetupRunOutput[]; readonly fileHashes: [string, string][] };

// The key: every module the call's import graph evaluates (in `codeKey`), then the bytes of every file the run read.
function cachedRuns(workDir: string, codeKey: string): SetupRunOutput[] | null {
	const recordFile = join(workDir, `${codeKey}.json`);
	if (!existsSync(recordFile)) return null;
	const record = JSON.parse(readFileSync(recordFile, 'utf8')) as RunRecord;
	for (const [path, hash] of record.fileHashes) {
		if (!existsSync(path) || sha256(readFileSync(path)) !== hash) return null;
	}
	return record.runs;
}

function rememberRuns(workDir: string, codeKey: string, runs: SetupRunOutput[]) {
	const [first] = runs;
	if (!first?.ok) return;
	const fileHashes = first.reads.flatMap((read): [string, string][] =>
		read.file ? [[read.file, sha256(readFileSync(read.file))]] : [],
	);
	const record: RunRecord = { runs, fileHashes };
	writeFileSync(join(workDir, `${codeKey}.json`), JSON.stringify(record));
}
