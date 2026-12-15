import { spawn } from 'node:child_process';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Each run's limits: a call that runs longer or needs more memory is declined. */
export const SETUP_RUN_LIMITS = { milliseconds: 60_000, megabytes: 4096 } as const;

type Limits = { readonly milliseconds: number; readonly megabytes: number };

/** One call a run makes, and the name of the file in the run's folder its result goes to. */
export type SetupRunCall = {
	readonly exportName: string;
	readonly args: readonly unknown[];
	/** Arguments read from stored result files, each checked unchanged after the call. */
	readonly resultArgs?: readonly { readonly index: number; readonly file: string }[];
	readonly resultFile: string;
	/** The call writes module state, so it runs on a fresh copy of the modules; other calls share one copy. */
	readonly writesModuleState?: boolean;
};

export type SetupRunInput = {
	readonly file: string;
	readonly calls: readonly SetupRunCall[];
	readonly publicDir: string;
	readonly seed: number;
	readonly clockOffsetMs: number;
	/** The one folder the process may write to: each call's result goes there. */
	readonly outDir: string;
	/** Make each call a second time in the same module instance, to catch a result that depends on earlier calls. */
	readonly repeat?: boolean;
	/** The file's export that counts the work each call does; a file without one reports no count. */
	readonly workCount?: string;
	/** The file's export that records calls inside each call (spec 16, "Calls inside a chosen call"). */
	readonly insideRecord?: string;
	/** Exports frozen, deeply, before each call: the data modules the calls read, so a call writing one fails. */
	readonly freeze?: readonly string[];
	readonly limits?: Limits;
};

/** A call inside a run's call: its result file (`<result file>.in<site>`), or why it cannot be stored. */
export type InsideRun =
	| {
			readonly site: number;
			readonly ok: true;
			readonly sha: string;
			readonly bytes: number;
			readonly work: number;
			/** How many app files the outer call had read when it reached this one. */
			readonly readsBefore: number;
	  }
	| { readonly site: number; readonly ok: false; readonly reason: string; readonly work?: number };

export type SetupFileRead = {
	readonly path: string;
	readonly file: string | null;
	readonly bytes: number;
};

export type SetupRunOutput =
	| {
			readonly ok: true;
			readonly isPromise: boolean;
			readonly bytes: number;
			readonly sha: string;
			readonly reads: readonly SetupFileRead[];
			/** The same call made again in the same module instance, when the run asked for it. */
			readonly repeatSha?: string;
			/** Function bodies entered, loop iterations started and objects made in the call's own code. */
			readonly work?: number;
			/** What each call site inside this call recorded, by the site's number. */
			readonly inside?: readonly InsideRun[];
	  }
	| { readonly ok: false; readonly reason: string; readonly reads: readonly SetupFileRead[] };

// The published package bundles this module into `dist/vite.js` and ships the child beside it.
const CHILD = fileURLToPath(
	new URL(
		import.meta.url.endsWith('.ts') ? './evaluate-child.ts' : './build-time-setup-child.js',
		import.meta.url,
	),
);

/**
 * Runs each call in one child process with no page and no GPU, where fetch answers only with the app's own files.
 * Each call gets a fresh instance of the file's modules. When the process itself fails (a crash, a timeout, running
 * out of memory), each call runs again in a process of its own, so a failing call declines only itself.
 */
export async function runSetupCalls(input: SetupRunInput): Promise<SetupRunOutput[]> {
	const limits = input.limits ?? SETUP_RUN_LIMITS;
	const together = await runInChild(input, limits);
	if (together) return together;
	if (input.calls.length === 1) return [stoppedRun(limits)];
	const alone: SetupRunOutput[] = [];
	for (const call of input.calls) {
		const [output] = (await runInChild({ ...input, calls: [call] }, limits)) ?? [stoppedRun(limits)];
		alone.push(output!);
	}
	return alone;
}

/** One call in a process of its own, its result written to `outFile`. */
export async function runSetupCall(
	input: Omit<SetupRunInput, 'calls' | 'outDir'> & {
		readonly exportName: string;
		readonly args: readonly unknown[];
		readonly outFile: string;
	},
): Promise<SetupRunOutput> {
	const outDir = `${input.outFile}.run`;
	mkdirSync(outDir, { recursive: true });
	try {
		const [output] = await runSetupCalls({
			...input,
			calls: [{ exportName: input.exportName, args: input.args, resultFile: 'result.bin' }],
			outDir,
		});
		if (output!.ok) renameSync(join(outDir, 'result.bin'), input.outFile);
		return output!;
	} finally {
		rmSync(outDir, { recursive: true, force: true });
	}
}

function stoppedRun(limits: Limits): SetupRunOutput {
	return {
		ok: false,
		reason: `the run stopped within ${limits.milliseconds} ms and ${limits.megabytes} MB`,
		reads: [],
	};
}

// At most this many run processes at once in one build, however many modules decide together.
const RUN_PROCESSES = Math.max(2, Math.min(4, Math.floor(availableParallelism() / 2)));
let running = 0;
const waiting: (() => void)[] = [];

async function withRunSlot<T>(run: () => Promise<T>): Promise<T> {
	if (running >= RUN_PROCESSES) await new Promise<void>((start) => waiting.push(start));
	running++;
	try {
		return await run();
	} finally {
		running--;
		waiting.shift()?.();
	}
}

// Null when the process did not finish with a report of every call.
function runInChild(input: SetupRunInput, limits: Limits): Promise<SetupRunOutput[] | null> {
	return withRunSlot(() => runChildProcess(input, limits));
}

async function runChildProcess(input: SetupRunInput, limits: Limits): Promise<SetupRunOutput[] | null> {
	const child = spawn(
		process.execPath,
		[
			'--no-warnings',
			// No writes but the results, no child processes, workers or native addons (Node 22.13+; Node 20 spells it --experimental-permission).
			'--permission',
			'--allow-fs-read=*',
			`--allow-fs-write=${input.outDir}`,
			`--max-old-space-size=${limits.megabytes}`,
			CHILD,
			JSON.stringify({ ...input, limits }),
		],
		{ stdio: ['ignore', 'pipe', 'pipe'] },
	);
	let stdout = '';
	child.stdout.on('data', (chunk: Buffer) => (stdout += chunk));
	const timer = setTimeout(() => child.kill('SIGKILL'), limits.milliseconds);
	const code = await new Promise<number | null>((resolve) => child.on('close', resolve));
	clearTimeout(timer);
	if (code !== 0) return null;
	try {
		const outputs = JSON.parse(stdout) as SetupRunOutput[];
		return outputs.length === input.calls.length ? outputs : null;
	} catch {
		return null;
	}
}
