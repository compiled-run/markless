import { spawn } from 'node:child_process';
import { resolve } from 'pathe';
import type { markless } from '@markless/bundler/vite';
import type { MarklessRouterOptions } from '../../src/vite/index.ts';
import { takeBuildSlot } from './build-slots.ts';

export { holdBuildSlot, waitForBuildSlotBeforeEachTest } from './build-slots.ts';

/** The JSON-serializable part of a fixture's `createBuilder` config. */
export type FixtureBuild = {
	readonly root: string;
	/** The fixture's own Vite config; without it the plugins are `markless()` and `router()`. */
	readonly configFile?: string;
	readonly markless?: Parameters<typeof markless>[0];
	/** Puts `@markless/ui`'s `ui()` before `markless()`, as an app that uses its icons does. */
	readonly ui?: true;
	readonly router?: MarklessRouterOptions;
	readonly nitro?: Record<string, unknown>;
	readonly build?: Record<string, unknown>;
	/** Vite's `resolve` options, such as `alias` or `tsconfigPaths`. */
	readonly resolve?: Record<string, unknown>;
	/** Vite's `base`: the URL prefix every page and asset of the app lives under. */
	readonly base?: string;
	/** Vite's log level for the build; silent unless a test reads what the build printed. */
	readonly logLevel?: 'warn' | 'info';
	/** Kills the build and rejects with a `stalled` error once it runs this long. */
	readonly stallMs?: number;
};

/** A failed fixture build: the build's own message, and each message of an aggregate. */
export type FixtureBuildError = Error & { readonly errors?: readonly Error[] };

/** Keeps V8's young generation small: a fixture build then peaks about 14% lower for the same CPU time. */
export const SMALL_YOUNG_HEAP = '--max-semi-space-size=4';

const child = resolve(import.meta.dirname, 'fixture-build-child.ts');
const failure = (build: FixtureBuild, report: string, output: string, exit: string) => {
	if (!report) return new Error(`fixture build of ${build.root} failed (${exit}):\n${output}`);
	const { message, errors } = JSON.parse(report) as { message: string; errors?: string[] };
	const printed = output.trim() && new Error(`the build printed:\n${output.trim()}`);
	return Object.assign(new Error(message, printed ? { cause: printed } : undefined), {
		...(errors && { errors: errors.map((entry) => new Error(entry)) }),
	}) as FixtureBuildError;
};

/** Runs `run`, a production build in another process, in a build slot unless this file holds one. */
export async function withBuildSlot<T>(run: () => Promise<T>): Promise<T> {
	const release = await takeBuildSlot();
	try {
		return await run();
	} finally {
		await release();
	}
}

/**
 * Runs `createBuilder(...).buildApp()` in a child process that exits once the app is built, so the
 * test worker does not hold the build's memory for the rest of the file. The child inherits the
 * caller's current environment, NODE_ENV included. A failed build rejects with the build's message.
 */
export async function buildFixture(build: FixtureBuild): Promise<void> {
	await buildFixtureOutput(build);
}

/** As {@link buildFixture}, resolving with everything the build printed. */
export async function buildFixtureOutput(build: FixtureBuild): Promise<string> {
	const config = JSON.stringify(build, (key, value: unknown) => {
		if (typeof value === 'function')
			throw new TypeError(
				`buildFixture options cross a process boundary as JSON; "${key}" is a function`,
			);
		return value;
	});
	const release = await takeBuildSlot();
	try {
		return await new Promise<string>((done, fail) => {
			const proc = spawn(process.execPath, [SMALL_YOUNG_HEAP, child, config], {
				stdio: ['ignore', 'pipe', 'pipe', 'pipe'],
			});
			let output = '';
			let report = '';
			proc.stdout!.on('data', (chunk: Buffer) => (output += chunk));
			proc.stderr!.on('data', (chunk: Buffer) => (output += chunk));
			(proc.stdio[3] as NodeJS.ReadableStream).on(
				'data',
				(chunk: Buffer) => (report += chunk),
			);
			const stall =
				build.stallMs === undefined
					? undefined
					: setTimeout(() => {
							proc.kill('SIGKILL');
							fail(new Error(`fixture build of ${build.root} stalled`));
						}, build.stallMs);
			proc.once('error', fail);
			proc.once('close', (code, signal) => {
				clearTimeout(stall);
				if (code === 0) done(output);
				else fail(failure(build, report, output, String(code ?? signal)));
			});
		});
	} finally {
		await release();
	}
}
