import { execFile, spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { rm } from 'node:fs/promises';
import { promisify } from 'node:util';
import { resolve } from 'pathe';
import { expect, test } from 'vitest';
import { BENCH_APP_DIR } from '../../../../scripts/benchmarks/perf-guards/config.mjs';
import { buildDigests, differingFiles } from './build-digests.ts';

const exec = promisify(execFile);

// The benchmark app makes a call the build runs (its records); whether its result ships must not depend on how fast
// the build machine is, so a cold build on a machine kept busy and a warm build on an idle one write the same bytes.
test('the benchmark app builds the same bytes cold under CPU load and warm without it', async () => {
	const first = await withBusyMachine(() => build({ cold: true }));
	const second = await build({ cold: false });
	expect(differingFiles(first, second)).toEqual([]);
	expect(first.size).toBeGreaterThan(0);
}, 900_000);

async function build(options: { cold: boolean }): Promise<Map<string, string>> {
	const output = resolve(BENCH_APP_DIR, '.output');
	await rm(output, { force: true, recursive: true });
	if (options.cold)
		await rm(resolve(BENCH_APP_DIR, 'node_modules/.vite'), { force: true, recursive: true });
	await exec('pnpm', ['--dir', BENCH_APP_DIR, 'build'], { maxBuffer: 256 * 1024 * 1024 });
	return buildDigests(output);
}

async function withBusyMachine<T>(work: () => Promise<T>): Promise<T> {
	const spinners = Array.from({ length: availableParallelism() }, () =>
		spawn(process.execPath, ['-e', 'for (;;) {}'], { stdio: 'ignore' }),
	);
	try {
		return await work();
	} finally {
		for (const spinner of spinners) spinner.kill('SIGKILL');
	}
}
