import { execFile } from 'node:child_process';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify, stripVTControlCharacters } from 'node:util';
import { afterAll, expect, test } from 'vitest';

const run = promisify(execFile);
const project = resolve(import.meta.dirname, '../browser/module-cache-rerun');
const repoRoot = resolve(import.meta.dirname, '../../..');
let cacheDir: string | undefined;

afterAll(async () => {
	if (cacheDir) await rm(cacheDir, { recursive: true, force: true });
});

// Vitest's cross-run module cache once served a .tsui without running its compile, and the
// second run's renderSSR then waited forever on the registrations that compile makes.
test('a renderSSR browser test passes again on a warm Vitest module cache', async () => {
	cacheDir = await mkdtemp(join(tmpdir(), 'markless-ssr-module-cache-'));
	const env = Object.fromEntries(
		Object.entries(process.env).filter(([name]) => !name.startsWith('VITEST')),
	);
	const once = () =>
		run(
			process.execPath,
			[
				join(repoRoot, 'node_modules/vitest/vitest.mjs'),
				'run',
				'--fsModuleCachePath',
				cacheDir!,
				'--testTimeout',
				'20000',
				'served-counter.test.ts',
			],
			{ cwd: project, env, timeout: 120_000 },
		);

	await once();
	expect((await readdir(cacheDir)).length).toBeGreaterThan(1);
	const warm = await once();
	expect(stripVTControlCharacters(warm.stdout)).toMatch(/Tests\s+1 passed/);
}, 300_000);
