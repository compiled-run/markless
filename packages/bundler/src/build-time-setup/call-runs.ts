import type { LinkResolveContext } from '../link-driver.ts';
import { sha256Hex } from '../content-hash.ts';
import type { PlannedCall } from './call-plan.ts';
import { runSetupCalls, type SetupRunOutput } from './evaluate.ts';
import { bundleRunFile } from './run-file.ts';
import { keepRuns, keptRuns, writeWorkFile } from './run-process.ts';
import { WORK_COUNT_EXPORT, workCountExport } from './work-count.ts';
import { isDataModule } from '../hooks/call-reach.ts';

export type CallRunsOptions = {
	readonly publicDir: string;
	readonly workDir: string;
	/** `import.meta.env` as the app's build fills it in. */
	readonly env?: Readonly<Record<string, unknown>>;
	/** Prints a line the person building should see while calls run. */
	readonly tell?: (message: string) => void;
};

/** A call's runs, one or both, and whether an earlier build made them. */
export type CallRuns = { readonly runs: readonly SetupRunOutput[]; readonly reused: boolean };

/** Whether a call's first run earns it a second: a call the first run already declines needs no check. */
export type WorthSecondRun = (plan: PlannedCall, first: SetupRunOutput) => Promise<boolean>;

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
	const byKey = new Map<string, CallRuns>();
	const fresh = new Map<string, PlannedCall>();
	for (const plan of planned) {
		const kept = await keptRuns(options.workDir, plan.codeKey);
		if (kept) byKey.set(plan.codeKey, { runs: kept, reused: true });
		else fresh.set(plan.codeKey, plan);
	}
	if (fresh.size === 0) return byKey;
	const runs = await runInTwoSteps(context, importer, [...fresh.values()], options, worthSecondRun);
	for (const [codeKey, outputs] of runs) {
		if (outputs[0]!.ok) await keepRuns(options.workDir, codeKey, outputs);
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
	let code: string;
	try {
		code = await bundleRunFile(context, { ...runEntry(importer, plans), env: options.env ?? {} });
	} catch (error) {
		const failed: SetupRunOutput = {
			ok: false,
			reason: `its code could not be bundled for the run: ${String(error)}`,
			reads: [],
		};
		return new Map(plans.map((plan) => [plan.codeKey, [failed]]));
	}
	const batch = (await sha256Hex(plans.map((plan) => plan.codeKey).join('\n'))).slice(0, 16);
	const run: RunFile = {
		file: await writeWorkFile(options.workDir, `${batch}.run.mjs`, code),
		publicDir: options.publicDir,
		workDir: options.workDir,
		freeze: dataExports(plans),
		...(options.tell ? { tell: options.tell } : {}),
	};
	const indexed = plans.map((plan, index) => ({ plan, index }));
	const first = await runSide(run, indexed, { seed: 1, clockOffsetMs: 0, repeat: false });
	const worth = await Promise.all(plans.map((plan, at) => worthSecondRun(plan, first[at]!)));
	const second = indexed.filter(({ index }) => worth[index]);
	const secondOutputs =
		second.length > 0
			? await runSide(run, second, { seed: 2, clockOffsetMs: 9_000_000, repeat: true })
			: [];
	const outputs = new Map(plans.map((plan, at) => [plan.codeKey, [first[at]!]]));
	second.forEach(({ plan }, at) => outputs.get(plan.codeKey)!.push(secondOutputs[at]!));
	return outputs;
}

type RunFile = {
	readonly file: string;
	readonly publicDir: string;
	readonly workDir: string;
	readonly freeze: readonly string[];
	readonly tell?: (message: string) => void;
};

const runSide = (
	run: RunFile,
	calls: readonly { readonly plan: PlannedCall; readonly index: number }[],
	side: { readonly seed: number; readonly clockOffsetMs: number; readonly repeat: boolean },
): Promise<SetupRunOutput[]> =>
	runSetupCalls({
		...run,
		...side,
		calls: calls.map(({ plan, index }) => ({
			exportName: `${CALL_EXPORT}${index}`,
			args: plan.call.args,
			label: plan.label,
			writesModuleState: plan.reach.moduleWrites.length > 0,
		})),
		workCount: WORK_COUNT_EXPORT,
	});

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
