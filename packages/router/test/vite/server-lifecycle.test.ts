import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, describe, expect, test, vi } from 'vitest';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture, waitForBuildSlotBeforeEachTest } from '../support/fixture-build.ts';
import { startFixtureDev } from '../support/fixture-dev.ts';

// plugins/pool.ts is the app's start and stop code; server/pool.ts is a stand-in pool whose open timer keeps the
// process alive until it is closed. Each evaluation of server/pool.ts takes the next instance number, so the stop
// code closing the instance api/pool.ts reports proves the two share one copy of the module.

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const roots: string[] = [];
const EXIT_WAIT_MS = 10_000;

async function app(): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-server-lifecycle-')));
	roots.push(root);
	await cp(resolve(import.meta.dirname, '../fixtures/server-lifecycle-app'), root, {
		recursive: true,
	});
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	return root;
}

afterAll(async () => {
	await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
});

const lines = async (log: string) =>
	(await readFile(log, 'utf8').catch(() => '')).split('\n').filter(Boolean);

async function linesOnceExited(log: string): Promise<string[]> {
	const until = Date.now() + EXIT_WAIT_MS;
	while (Date.now() < until) {
		const seen = await lines(log);
		if (seen.includes('exit')) return seen;
		await new Promise((done) => setTimeout(done, 100));
	}
	return lines(log);
}

async function stopBuiltServer(): Promise<{ used: number; log: string[] }> {
	const root = await app();
	const log = join(root, 'lifecycle.log');
	await buildFixture({ root });
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1', LIFECYCLE_LOG: log },
	});
	try {
		const { instance } = (await (await fetch(`${server.origin}/api/pool`)).json()) as {
			instance: number;
		};
		process.kill(server.pid, 'SIGTERM');
		return { used: instance, log: await linesOnceExited(log) };
	} finally {
		await server.close('SIGKILL');
	}
}

describe('app start and stop code', () => {
	waitForBuildSlotBeforeEachTest();

	test('built server: SIGTERM runs the stop code once, on the pool api routes use, and the process exits', async () => {
		const { used, log } = await stopBuiltServer();
		expect(log).toEqual(['start', 'stop', `closed pool ${used}`, 'exit']);
	});
});

describe('app start and stop code', () => {
	test('dev server: closing it runs the stop code once, on the pool api routes use', async () => {
		const root = await app();
		const log = join(root, 'lifecycle.log');
		const server = await startFixtureDev(root, { env: { LIFECYCLE_LOG: log } });
		const { instance } = (await (await fetch(`${server.origin}/api/pool`)).json()) as {
			instance: number;
		};
		await server.close();
		expect((await lines(log)).filter((line) => line !== 'exit')).toEqual([
			'start',
			'stop',
			`closed pool ${instance}`,
		]);
	});
});
