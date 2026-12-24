import { spawn } from 'node:child_process';
import { request } from 'node:http';
import { resolve } from 'pathe';
import { endIdleBuilders, takeBuildSlot } from './build-slots.ts';
import { BUILD_POOL_ENV, type PoolAnswer, type PoolRequest } from './fixture-build-pool.ts';
import type { FixtureBuild, FixtureBuildReport } from './fixture-build-types.ts';

export { holdBuildSlot, waitForBuildSlotBeforeEachTest } from './build-slots.ts';
export type { FixtureBuild } from './fixture-build-types.ts';

/** A failed fixture build: the build's own message, and each message of an aggregate. */
export type FixtureBuildError = Error & { readonly errors?: readonly Error[] };

const child = resolve(import.meta.dirname, 'fixture-build-child.ts');
const crash = (build: FixtureBuild, printed: string) =>
	new Error(`fixture build of ${build.root} failed ${printed}`);
const failure = ({ message, errors }: FixtureBuildReport) =>
	Object.assign(new Error(message), {
		...(errors && { errors: errors.map((entry) => new Error(entry)) }),
	}) as FixtureBuildError;

const requestText = (build: FixtureBuild): string =>
	JSON.stringify(build, (key, value: unknown) => {
		if (typeof value === 'function')
			throw new TypeError(
				`buildFixture options cross a process boundary as JSON; "${key}" is a function`,
			);
		return value;
	});

// Not `fetch`, which gives up on an answer after five minutes and which a test may replace.
const askPool = (pool: string, asked: PoolRequest) =>
	new Promise<PoolAnswer>((done, fail) => {
		const sent = request(pool, { method: 'POST' }, (response) => {
			let body = '';
			response.setEncoding('utf8').on('data', (chunk: string) => (body += chunk));
			response.on('error', fail);
			response.on('end', () =>
				response.statusCode === 200
					? done(JSON.parse(body) as PoolAnswer)
					: fail(new Error(`the fixture build pool failed: ${body}`)),
			);
		});
		sent.on('error', fail);
		sent.end(JSON.stringify(asked));
	});

/** Runs `run`, a production build in another process, in a build slot unless this file holds one. */
export async function withBuildSlot<T>(run: () => Promise<T>): Promise<T> {
	const release = await takeBuildSlot();
	try {
		await endIdleBuilders();
		return await run();
	} finally {
		await release();
	}
}

/**
 * Runs `createBuilder(...).buildApp()` in another process, so the test worker does not hold the
 * build's memory for the rest of the file. The process has the caller's current environment,
 * NODE_ENV included, and may have built other fixtures of the run before (fixture-build-pool.ts).
 * A failed build rejects with the build's message.
 */
export async function buildFixture(build: FixtureBuild): Promise<void> {
	const pool = process.env[BUILD_POOL_ENV];
	if (!pool || build.stallMs !== undefined) {
		await buildFixtureOutput(build);
		return;
	}
	const text = requestText(build);
	const release = await takeBuildSlot();
	try {
		const { failed, crashed } = await askPool(pool, {
			build: JSON.parse(text) as FixtureBuild,
			env: { ...process.env } as Record<string, string>,
			cwd: process.cwd(),
		});
		if (crashed !== undefined) throw crash(build, crashed);
		if (failed) throw failure(failed);
	} finally {
		await release();
	}
}

/** Builds in a process of its own, as an app's build command does, and resolves with everything the build printed. */
export async function buildFixtureOutput(build: FixtureBuild): Promise<string> {
	const config = requestText(build);
	const release = await takeBuildSlot();
	try {
		await endIdleBuilders();
		return await new Promise<string>((done, fail) => {
			const proc = spawn(process.execPath, [child, config], {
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
				else if (report) fail(failure(JSON.parse(report) as FixtureBuildReport));
				else fail(crash(build, `(${code ?? signal}):\n${output}`));
			});
		});
	} finally {
		await release();
	}
}
