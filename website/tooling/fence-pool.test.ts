import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, expect, test } from 'vitest';
import { createFencePool } from './fence-pool.ts';

const unhandled: unknown[] = [];
const record = (reason: unknown) => unhandled.push(reason);
afterEach(() => {
	process.off('unhandledRejection', record);
	unhandled.length = 0;
});

test('closing the pool with fences waiting lets them render and leaves no rejection unhandled', async () => {
	process.on('unhandledRejection', record);
	const pool = createFencePool({ cacheDir: false, workers: 1 });
	const first = pool.render('const a: number = 1;', 'ts');
	const second = pool.render('a { color: red; }', 'css');
	const closed = pool.close();
	// Awaited one at a time, as a page's transform may: the second has no handler while the first is awaited.
	const html = [await first, await second];
	await closed;
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(unhandled).toEqual([]);
	expect(html[0]).toContain('shiki');
	expect(html[1]).toContain('red');
	expect(await pool.render('a { color: blue; }', 'css')).toContain('blue');
	await pool.close();
}, 60000);

// Threads of one process that load Node's own modules under its CPU profiler can wait for a lock for good.
test('fences render under the CPU profiler without a thread in the process that asks for them', async () => {
	const profiles = await mkdtemp(join(tmpdir(), 'markless-fence-profile-'));
	const pool = JSON.stringify(new URL('./fence-pool.ts', import.meta.url).href);
	const script = `
		let threads = 0;
		process.on('worker', () => threads++);
		const { sharedFencePool, closeSharedFencePool } = await import(${pool});
		const pool = sharedFencePool();
		const html = await Promise.all(['a', 'b', 'c', 'd', 'e'].map((text) => pool.render(text, 'text')));
		await closeSharedFencePool();
		console.log(threads, html.length);
	`;
	try {
		const { stdout } = await promisify(execFile)(
			process.execPath,
			['--cpu-prof', '--cpu-prof-dir', profiles, '--input-type=module', '--eval', script],
			{ timeout: 45_000 },
		);
		expect(stdout.trim()).toBe('0 5');
	} finally {
		await rm(profiles, { force: true, recursive: true });
	}
}, 60_000);
