import { runInProcess, type RunEnding } from './run-process.ts';

/** Each run's limits: a call that runs longer or needs more memory is declined. */
export const SETUP_RUN_LIMITS = { milliseconds: 60_000, megabytes: 4096 } as const;

export type SetupRunLimits = { readonly milliseconds: number; readonly megabytes: number };

const SLOW_MS = 3_000;

/** One call a run makes. */
export type SetupRunCall = {
	readonly exportName: string;
	readonly args: readonly unknown[];
	/** The call and its file, for what the build prints about it. */
	readonly label: string;
	/** The call writes module state, so it runs on a fresh copy of the modules; other calls share one copy. */
	readonly writesModuleState?: boolean;
};

export type SetupRunInput = {
	readonly file: string;
	readonly calls: readonly SetupRunCall[];
	readonly publicDir: string;
	/** A folder of the build's own, for what a run leaves while it is under way. */
	readonly workDir: string;
	readonly seed: number;
	readonly clockOffsetMs: number;
	/** Make each call a second time in the same module instance, to catch a result that depends on earlier calls. */
	readonly repeat?: boolean;
	/** The file's export that counts the work each call does; a file without one reports no count. */
	readonly workCount?: string;
	/** Exports frozen, deeply, before each call: the data modules the calls read, so a call writing one fails. */
	readonly freeze?: readonly string[];
	readonly limits?: SetupRunLimits;
	/** Where the build says that a call is slow or was stopped. */
	readonly tell?: (message: string) => void;
};

export type SetupFileRead = {
	readonly path: string;
	readonly file: string | null;
	/** The sha256 and the gzipped size of what the call was given; left out when there is no such file. */
	readonly sha?: string;
	readonly gzipBytes?: number;
};

export type SetupRunOutput =
	| {
			readonly ok: true;
			readonly isPromise: boolean;
			/** The call's value, packed as it would be stored. */
			readonly result: Uint8Array;
			readonly sha: string;
			readonly reads: readonly SetupFileRead[];
			/** The same call made again in the same module instance, when the run asked for it. */
			readonly repeatSha?: string;
			/** Function bodies entered, loop iterations started and objects made in the call's own code. */
			readonly work?: number;
	  }
	| { readonly ok: false; readonly reason: string; readonly reads: readonly SetupFileRead[] };

/**
 * Runs each call in one process of its own with no page and no GPU, where fetch answers only with the app's own files.
 * When the process itself fails (a crash, a timeout, running out of memory, a promise nobody waited for), each call runs
 * again in a process of its own, so a failing call declines only itself.
 */
export async function runSetupCalls(input: SetupRunInput): Promise<SetupRunOutput[]> {
	const limits = input.limits ?? SETUP_RUN_LIMITS;
	const run = await runInProcess(input, limits, {
		afterMs: SLOW_MS,
		tell: (index) =>
			input.tell?.(
				`${input.calls[index]!.label} is still running at build time after ${SLOW_MS / 1_000} seconds`,
			),
	});
	if ('outputs' in run) return run.outputs;
	if (input.calls.length > 1) {
		const alone: SetupRunOutput[] = [];
		for (const call of input.calls) alone.push(...(await runSetupCalls({ ...input, calls: [call] })));
		return alone;
	}
	const reason = endingText(run.ended, limits);
	if (run.ended.kind !== 'failed')
		input.tell?.(
			`stopped ${input.calls[0]!.label} at build time: ${reason}. It runs in the browser instead`,
		);
	return [{ ok: false, reason, reads: [] }];
}

function endingText(ended: RunEnding, limits: SetupRunLimits): string {
	switch (ended.kind) {
		case 'time':
			return `it was still running after ${limits.milliseconds / 1_000} seconds`;
		case 'waiting':
			return 'it waits on a promise that nothing settles';
		case 'memory':
			return `its process was aborted, as happens when it needs more than ${limits.megabytes} MB of memory`;
		case 'failed':
			return ended.text;
	}
}
