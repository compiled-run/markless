import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { unpackStoredValue } from './stored-setup-runtime.ts';
import { callReachOf, moduleCallReachOf } from '../hooks/call-reach.ts';
import type { LinkResolveContext } from '../link-driver.ts';
import type { SetupCall } from './candidates.ts';
import {
	INLINE_SETUP_MAX_BYTES,
	SETUP_MIN_SAVING_MS,
	storingSetupPays,
	type SetupCostDecision,
} from './cost-model.ts';
import { valueDifference } from './differences.ts';
import { runSetupCall, type SetupRunOutput } from './evaluate.ts';
import { provenRefusals, readsNeedingRuns, type SetupReason } from './policy.ts';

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

const sha256 = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');

export async function decideSetupCall(
	context: LinkResolveContext,
	importer: string,
	call: SetupCall,
	options: {
		readonly publicDir: string;
		readonly workDir: string;
		readonly display: (path: string) => string;
	},
): Promise<SetupDecision> {
	const label = `${call.exportName}(${call.args.map((arg) => JSON.stringify(arg)).join(', ')}) in ${options.display(importer)}@${call.start}`;
	const declined = (
		reasons: SetupReason[],
		extra: Partial<SetupDecision> = {},
	): SetupDecision => ({ call: label, chosen: false, reasons, ...extra });
	const file = await resolvedModule(context, importer, call.specifier);
	if (!file)
		return declined([
			{ basis: 'proven', text: `${call.specifier} does not resolve to a module file` },
		]);
	const reach = await callReachOf(context, file, call.exportName);
	const refusals = provenRefusals(reach, moduleCallReachOf, options.display);
	if (refusals.length > 0) return declined(refusals);
	const needs = readsNeedingRuns(reach);
	const reasons: SetupReason[] = [
		{
			basis: 'proven',
			text: `reaches ${reach.unitsReached} functions in ${reach.modules.length} modules and reads nothing of the page${needs.length ? `; ${needs.join(', ')} left to the runs` : ''}`,
		},
	];
	const codeKey = sha256(
		JSON.stringify([
			call.exportName,
			call.args,
			reach.modules.map((module) => [module, sha256(readFileSync(module))]),
		]),
	);
	mkdirSync(options.workDir, { recursive: true });
	const cached = cachedRuns(options.workDir, codeKey);
	const runs = cached ?? (await runTwice(file, call, options, codeKey));
	if (!cached) rememberRuns(options.workDir, codeKey, runs);
	const checked = checkRuns(runs, [
		join(options.workDir, `${codeKey}.a.bin`),
		join(options.workDir, `${codeKey}.b.bin`),
	]);
	if (checked.refusal) return declined([...reasons, checked.refusal]);
	const [first] = runs as [Extract<SetupRunOutput, { ok: true }>, SetupRunOutput];
	reasons.push(...checked.passed);
	const stored = readFileSync(join(options.workDir, `${codeKey}.a.bin`));
	const files = first.reads.map((read) => read.file!);
	const key = sha256(
		JSON.stringify([codeKey, files.map((path) => sha256(readFileSync(path)))]),
	).slice(0, 16);
	const inputs = {
		modules: reach.modules.map(options.display),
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
		call: label,
		chosen: carried,
		reasons,
		key,
		cost,
		stored,
		inputs,
		...(cached ? { runsReused: true as const } : {}),
	};
}

/** As `decideSetupCall`, but anything that goes wrong while deciding declines the call instead of failing the build. */
export async function decideSetupCallSafely(
	...args: Parameters<typeof decideSetupCall>
): Promise<SetupDecision> {
	try {
		return await decideSetupCall(...args);
	} catch (error) {
		const [, importer, call] = args;
		return {
			call: `${call.exportName}(...) in ${args[3].display(importer)}@${call.start}`,
			chosen: false,
			reasons: [
				{
					basis: 'checked',
					text: `the build could not decide, so the call runs in the browser: ${String(error)}`,
				},
			],
		};
	}
}

async function resolvedModule(
	context: LinkResolveContext,
	importer: string,
	specifier: string,
): Promise<string | null> {
	const result = await context.resolve(specifier, importer, { skipSelf: true });
	if (!result) return null;
	const id = typeof result === 'string' ? result : result.external ? null : result.id;
	if (!id || id.startsWith('\0') || id.includes('?')) return null;
	return id;
}

// The second run moves the clock by 2.5 hours and seeds randomness differently: a result that depends on either changes.
async function runTwice(
	file: string,
	call: SetupCall,
	options: { publicDir: string; workDir: string },
	codeKey: string,
) {
	const base = {
		file,
		exportName: call.exportName,
		args: call.args,
		publicDir: options.publicDir,
	};
	return Promise.all([
		runSetupCall({
			...base,
			seed: 1,
			clockOffsetMs: 0,
			outFile: join(options.workDir, `${codeKey}.a.bin`),
		}),
		runSetupCall({
			...base,
			seed: 2,
			clockOffsetMs: 9_000_000,
			outFile: join(options.workDir, `${codeKey}.b.bin`),
		}),
	]);
}

function checkRuns(
	runs: SetupRunOutput[],
	outFiles: [string, string],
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
				text: describeDifference(readFileSync(outFiles[0]), readFileSync(outFiles[1])),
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
