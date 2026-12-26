import { spawn, type ChildProcess } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { PassThrough } from 'node:stream';
import { join } from 'pathe';
import { expect, test } from 'vitest';
import { waitForClientBuildProcess } from '../src/vite/separate-client-build.ts';

const fixture = join(import.meta.dirname, 'fixtures/client-build-stall');

const running = (pid: number) => {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
};

const exited = async (child: ChildProcess) => {
	if (child.exitCode === null && child.signalCode === null) await once(child, 'exit');
};

test('a client build process blocked without working is killed, fails the build as stalled, and is gone', async () => {
	const child = spawn(process.execPath, [join(fixture, 'child.ts'), 'blocked'], {
		stdio: ['ignore', 'inherit', 'inherit', 'pipe'],
	});
	try {
		await expect(waitForClientBuildProcess(child)).rejects.toThrow(
			/MARKLESS_CLIENT_BUILD_STALLED: .* used no processor time.* held its event loop/,
		);
		await exited(child);
		expect(child.signalCode).toBe('SIGKILL');
		expect(running(child.pid!)).toBe(false);
	} finally {
		if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
	}
}, 30_000);

// Each report is a turn of the event loop ("t") or none ("-"), all without processor time after the first.
test.each([
	['t----', 'held its event loop for the last 20 s'],
	['tttt-', 'its event loop ran'],
	['ttttt', 'its event loop ran'],
])('a stall seen as %s says that %s', async (reports, says) => {
	const progress = new PassThrough();
	const child = Object.assign(new EventEmitter(), {
		stdio: [null, null, null, progress],
		kill: () => true,
	}) as unknown as ChildProcess;
	const stalled = expect(waitForClientBuildProcess(child, 5)).rejects.toThrow(says);
	for (const report of `t${reports}`)
		progress.write(
			`${JSON.stringify({ cpuMicros: 1_000_000, loopTurned: report === 't', waitingOn: 0, intervalMs: 5_000 })}\n`,
		);
	await stalled;
});

test.each(['SIGTERM', 'SIGINT', 'SIGHUP', 'exit'] as const)(
	'a build process that ends by %s takes its blocked client build process with it',
	async (ending) => {
		const parent = spawn(process.execPath, [join(fixture, 'parent.ts'), ending], {
			stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
		});
		let child: number | undefined;
		try {
			const [report] = (await once(parent, 'message')) as [
				{ child: number; signalListeners: number },
			];
			child = report.child;
			expect(running(child)).toBe(true);
			if (ending !== 'exit') {
				expect(report.signalListeners).toBeGreaterThan(0);
				parent.kill(ending);
			}
			await exited(parent);
			if (ending === 'exit') expect(parent.exitCode).toBe(3);
			else expect(parent.signalCode).toBe(ending);
			await expect.poll(() => running(child!), { timeout: 5_000 }).toBe(false);
		} finally {
			if (parent.exitCode === null && parent.signalCode === null) parent.kill('SIGKILL');
			if (child !== undefined && running(child)) process.kill(child, 'SIGKILL');
		}
	},
	30_000,
);
