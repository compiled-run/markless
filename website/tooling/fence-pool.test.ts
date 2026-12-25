import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { expect, test } from 'vitest';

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
