// The one file here that needs more than web standards: it starts the process build-time calls run in, and keeps its files.
import { spawn } from 'node:child_process';
import { promises } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'pathe';
import { sha256Hex } from '../content-hash.ts';
import { filePathFrom } from '../file-url.ts';
import type { SetupRunInput, SetupRunLimits, SetupRunOutput } from './evaluate.ts';

const { mkdir, mkdtemp, readFile, rm, writeFile } = promises;

/** Why a process ended without a report of every call. */
export type RunEnding =
	| { readonly kind: 'time' | 'waiting' | 'memory' }
	| { readonly kind: 'failed'; readonly text: string };

/** What the child is started with. */
export type RunRequest = Omit<SetupRunInput, 'tell' | 'limits'> & { readonly outDir: string };

/** What the child reports of a call; its packed value is the file `resultFileName` names. */
export type RunReport = SetupRunOutput extends infer Output
	? Output extends { ok: true }
		? Omit<Output, 'result'>
		: Output
	: never;

/** What the child says while it runs: the call it starts, or the error that ends it. */
export type RunNote = { readonly starts: number } | { readonly failed: string };

export const RUN_REPORT_FILE = 'report.json';
export const RUN_NOTES_FD = 3;
export const resultFileName = (index: number) => `${index}.bin`;

// Node's own code for a module that waits on a promise when nothing is left that could settle it.
const UNSETTLED_EXIT = 13;
const ABORTED_EXIT = 134;

// The published package bundles this module into `dist/vite.js` and ships the child beside it.
const CHILD = filePathFrom(
	new URL(
		import.meta.url.endsWith('.ts') ? './evaluate-child.ts' : './build-time-setup-child.js',
		import.meta.url,
	).href,
);

/** Runs the calls in one process, which can write only its own results. */
export async function runInProcess(
	{ tell: _tell, limits: _limits, ...input }: SetupRunInput,
	limits: SetupRunLimits,
	slow: { readonly afterMs: number; readonly tell: (index: number) => void },
): Promise<{ readonly outputs: SetupRunOutput[] } | { readonly ended: RunEnding }> {
	const release = await takeRunSlot();
	try {
		await mkdir(input.workDir, { recursive: true });
		const outDir = await mkdtemp(join(input.workDir, 'run-'));
		try {
			const ended = await runChild({ ...input, outDir }, limits, slow);
			return ended ? { ended } : { outputs: await outputsIn(outDir) };
		} finally {
			await rm(outDir, { recursive: true, force: true });
		}
	} finally {
		release();
	}
}

async function outputsIn(outDir: string): Promise<SetupRunOutput[]> {
	const reports = JSON.parse(await readFile(join(outDir, RUN_REPORT_FILE), 'utf8')) as RunReport[];
	return Promise.all(
		reports.map(async (report, index) =>
			report.ok ? { ...report, result: await bytesOf(join(outDir, resultFileName(index))) } : report,
		),
	);
}

const bytesOf = async (file: string) => new Uint8Array(await readFile(file));

async function runChild(
	request: RunRequest,
	limits: SetupRunLimits,
	slow: { readonly afterMs: number; readonly tell: (index: number) => void },
): Promise<RunEnding | null> {
	const child = spawn(
		process.execPath,
		[
			'--no-warnings',
			// No writes but the results, no child processes, workers or native addons (Node 22.13+; Node 20 spells it --experimental-permission).
			'--permission',
			'--allow-fs-read=*',
			`--allow-fs-write=${request.outDir}`,
			`--max-old-space-size=${limits.megabytes}`,
			CHILD,
			JSON.stringify(request),
		],
		{ stdio: ['ignore', 'ignore', 'ignore', 'pipe'] },
	);
	let timedOut = false;
	let failed: string | undefined;
	let slowTimer: ReturnType<typeof setTimeout> | undefined;
	const timer = setTimeout(() => {
		timedOut = true;
		child.kill('SIGKILL');
	}, limits.milliseconds);
	let unread = '';
	const notes = child.stdio[RUN_NOTES_FD];
	if (!notes || !('setEncoding' in notes)) throw new Error('The process for build-time calls has no notes pipe.');
	notes.setEncoding('utf8').on('data', (text: string) => {
		const lines = (unread + text).split('\n');
		unread = lines.pop()!;
		for (const line of lines) {
			const note = JSON.parse(line) as RunNote;
			if ('failed' in note) failed = note.failed;
			else {
				clearTimeout(slowTimer);
				slowTimer = setTimeout(slow.tell, slow.afterMs, note.starts);
			}
		}
	});
	try {
		const [code, signal] = await new Promise<[number | null, string | null]>((resolve, reject) => {
			child.once('error', reject);
			child.once('close', (...end) => resolve(end));
		});
		if (code === 0) return null;
		if (timedOut) return { kind: 'time' };
		if (failed !== undefined) return { kind: 'failed', text: failed };
		if (code === UNSETTLED_EXIT) return { kind: 'waiting' };
		if (signal === 'SIGABRT' || code === ABORTED_EXIT) return { kind: 'memory' };
		return { kind: 'failed', text: `it ended its process (${signal ?? `exit code ${code}`})` };
	} finally {
		clearTimeout(timer);
		clearTimeout(slowTimer);
	}
}

// At most this many run processes at once in one build, however many modules decide together.
const RUN_PROCESSES = Math.max(2, Math.min(4, Math.floor(availableParallelism() / 2)));
let running = 0;
const waiting: (() => void)[] = [];

async function takeRunSlot(): Promise<() => void> {
	if (running >= RUN_PROCESSES) await new Promise<void>((start) => waiting.push(start));
	running++;
	return () => {
		running--;
		waiting.shift()?.();
	};
}

/** Writes a file into the build's work folder, and gives its path. */
export async function writeWorkFile(
	workDir: string,
	name: string,
	content: string | Uint8Array,
): Promise<string> {
	await mkdir(workDir, { recursive: true });
	const file = join(workDir, name);
	await writeFile(file, content);
	return file;
}

// Runs kept in an earlier form say less than this build needs, so they are made again.
const KEPT_RUNS_VERSION = 2;

type KeptRuns = { readonly version: number; readonly runs: readonly RunReport[] };

const keptResultFile = (codeKey: string, index: number) => `${codeKey}.${index}.bin`;

/** An earlier build's runs of a call, or null when there are none or a file they read has changed since. */
export async function keptRuns(
	workDir: string,
	codeKey: string,
): Promise<readonly SetupRunOutput[] | null> {
	try {
		const kept = JSON.parse(await readFile(join(workDir, `${codeKey}.json`), 'utf8')) as KeptRuns;
		if (kept.version !== KEPT_RUNS_VERSION) return null;
		for (const { file, sha } of kept.runs[0]!.reads)
			if (file && (await sha256Hex(await bytesOf(file))) !== sha) return null;
		return await Promise.all(
			kept.runs.map(async (run, index) =>
				run.ok
					? { ...run, result: await bytesOf(join(workDir, keptResultFile(codeKey, index))) }
					: run,
			),
		);
	} catch {
		return null;
	}
}

export async function keepRuns(
	workDir: string,
	codeKey: string,
	runs: readonly SetupRunOutput[],
): Promise<void> {
	const reports: RunReport[] = [];
	for (const [index, run] of runs.entries()) {
		if (!run.ok) {
			reports.push(run);
			continue;
		}
		const { result, ...report } = run;
		await writeWorkFile(workDir, keptResultFile(codeKey, index), result);
		reports.push(report);
	}
	const kept: KeptRuns = { version: KEPT_RUNS_VERSION, runs: reports };
	await writeWorkFile(workDir, `${codeKey}.json`, JSON.stringify(kept));
}
