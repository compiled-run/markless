import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/** Each run's limits: a call that runs longer or needs more memory is declined. */
export const SETUP_RUN_LIMITS = { milliseconds: 60_000, megabytes: 4096 } as const;

export type SetupRunInput = {
	readonly file: string;
	readonly exportName: string;
	readonly args: readonly unknown[];
	readonly publicDir: string;
	readonly seed: number;
	readonly clockOffsetMs: number;
	readonly outFile: string;
	readonly limits?: { readonly milliseconds: number; readonly megabytes: number };
};

export type SetupFileRead = {
	readonly path: string;
	readonly file: string | null;
	readonly bytes: number;
};

export type SetupRunOutput =
	| {
			readonly ok: true;
			readonly isPromise: boolean;
			readonly computeMs: number;
			readonly decodeMs: number;
			readonly bytes: number;
			readonly sha: string;
			readonly reads: readonly SetupFileRead[];
	  }
	| { readonly ok: false; readonly reason: string; readonly reads: readonly SetupFileRead[] };

// The published package bundles this module into `dist/vite.js` and ships the child beside it.
const CHILD = fileURLToPath(
	new URL(
		import.meta.url.endsWith('.ts') ? './evaluate-child.ts' : './build-time-setup-child.js',
		import.meta.url,
	),
);

/** Runs one call in a child process with no page and no GPU, where fetch answers only with the app's own files. */
export async function runSetupCall(input: SetupRunInput): Promise<SetupRunOutput> {
	const limits = input.limits ?? SETUP_RUN_LIMITS;
	const child = spawn(
		process.execPath,
		[
			'--experimental-transform-types',
			'--no-warnings',
			// No writes but the result, no child processes, workers or native addons (Node 22.13+; Node 20 spells it --experimental-permission).
			'--permission',
			'--allow-fs-read=*',
			`--allow-fs-write=${input.outFile}`,
			`--max-old-space-size=${limits.megabytes}`,
			CHILD,
			JSON.stringify(input),
		],
		{ stdio: ['ignore', 'pipe', 'pipe'] },
	);
	let stdout = '';
	child.stdout.on('data', (chunk: Buffer) => (stdout += chunk));
	const timer = setTimeout(() => child.kill('SIGKILL'), limits.milliseconds);
	const code = await new Promise<number | null>((resolve) => child.on('close', resolve));
	clearTimeout(timer);
	if (code !== 0)
		return {
			ok: false,
			reason: `the run stopped (exit ${code}) within ${limits.milliseconds} ms and ${limits.megabytes} MB`,
			reads: [],
		};
	try {
		return JSON.parse(stdout) as SetupRunOutput;
	} catch {
		return { ok: false, reason: 'the run printed no result', reads: [] };
	}
}
