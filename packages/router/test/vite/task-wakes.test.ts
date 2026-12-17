import {
	cp,
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	realpath,
	rm,
	symlink,
	writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';
import { startDeadlineStore, type DeadlineStore } from '../support/deadline-store.ts';
import { startFixtureDev } from '../support/fixture-dev.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';

// A built Node server wakes a task at the time its nextRun reads from the app's own table, with no schedule.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
// A timer fires a few ms late on an idle machine; a busy test machine runs late by more, never early.
const ON_TIME_MS = 500;
let root = '';
let store: DeadlineStore;
const servers: BuiltServer[] = [];

const start = async () => {
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	servers.push(server);
	return server;
};

const addDeadline = async (server: BuiltServer, runAt: number) =>
	(
		(await (
			await fetch(`${server.origin}/api/deadlines`, {
				method: 'POST',
				body: JSON.stringify({ runAt }),
			})
		).json()) as { id: number }
	).id;

beforeAll(async () => {
	store = await startDeadlineStore();
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-task-wakes-')));
	await cp(resolve(import.meta.dirname, '../fixtures/task-wakes-app'), root, { recursive: true });
	await writeFile(
		join(root, 'server/store-url.ts'),
		`export const storeUrl = ${JSON.stringify(store.url)};\n`,
	);
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	await buildFixture({ root, nitro: { experimental: { tasks: true } } });
}, 240_000);

afterAll(async () => {
	await Promise.all(servers.map((server) => server.close()));
	await store?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

test('a deadline written through an api route runs at its time, never before', async () => {
	const server = await start();
	const id = await addDeadline(server, Date.now() + 1_500);
	const late = await store.ran(id);
	expect(late).toBeGreaterThanOrEqual(0);
	expect(late).toBeLessThan(ON_TIME_MS);
	expect(store.rows.find((row) => row.id === id)?.runs).toBe(1);
});

test('a deadline earlier than the armed one moves the wake earlier', async () => {
	const [server] = servers;
	const later = await addDeadline(server!, Date.now() + 60_000);
	const earlier = await addDeadline(server!, Date.now() + 1_200);
	const late = await store.ran(earlier);
	expect(late).toBeLessThan(ON_TIME_MS);
	expect(store.rows.find((row) => row.id === later)?.status).toBe('pending');
});

test('a row a separate program adds waits for the next write the app runs, which wakes it at once', async () => {
	const [server] = servers;
	// The last run reads its next row once it has finished; a row added before that read is one the run heard of.
	await vi.waitFor(() => expect(store.readAfterLastRun()).toBe(true));
	const row = store.add(Date.now() + 200);
	await new Promise((wait) => setTimeout(wait, 1_200));
	expect(row.status).toBe('pending');
	const wrote = Date.now();
	await fetch(`${server!.origin}/api/notes`, { method: 'POST' });
	await store.ran(row.id);
	expect(row.ranAt! - wrote).toBeLessThan(ON_TIME_MS);
});

test('a deadline that came due while the server was down runs as it starts, and the next one on time with no request', async () => {
	const [server] = servers;
	const missed = await addDeadline(server!, Date.now() + 500);
	const after = await addDeadline(server!, Date.now() + 4_000);
	await server!.close();
	servers.length = 0;
	await new Promise((wait) => setTimeout(wait, 1_000));
	expect(store.rows.find((row) => row.id === missed)?.status).toBe('pending');
	const started = Date.now();
	await start();
	await store.ran(missed);
	expect(store.rows.find((row) => row.id === missed)!.ranAt! - started).toBeLessThan(ON_TIME_MS);
	const late = await store.ran(after);
	expect(late).toBeGreaterThanOrEqual(0);
	expect(late).toBeLessThan(ON_TIME_MS);
});

test('two servers on one table run each due row once, on time', async () => {
	const [first] = servers;
	const second = await start();
	const due = Date.now() + 1_500;
	const ids = await Promise.all(
		Array.from({ length: 10 }, (_, index) =>
			addDeadline(index % 2 ? second : first!, due + index),
		),
	);
	const late = await Promise.all(ids.map((id) => store.ran(id)));
	for (const id of ids) expect(store.rows.find((row) => row.id === id)?.runs).toBe(1);
	expect(Math.max(...late)).toBeLessThan(ON_TIME_MS);
});

test('the dev server wakes the task at its time too', async () => {
	await Promise.all(servers.splice(0).map((server) => server.close()));
	const dev = await startFixtureDev(root, { nitro: { experimental: { tasks: true } } });
	try {
		const due = Date.now() + 2_000;
		const id = (
			(await (
				await fetch(`${dev.origin}/api/deadlines`, {
					method: 'POST',
					body: JSON.stringify({ runAt: due }),
				})
			).json()) as { id: number }
		).id;
		const late = await store.ran(id);
		expect(late).toBeGreaterThanOrEqual(0);
		expect(late).toBeLessThan(ON_TIME_MS);
	} finally {
		await dev.close();
	}
}, 60_000);

test('only the task that exports nextRun is woken, and the server carries the wakes', async () => {
	const serverDir = join(root, '.output/server');
	const files = (await readdir(serverDir, { recursive: true })).filter((file) =>
		file.endsWith('.mjs'),
	);
	const sources = await Promise.all(files.map((file) => readFile(join(serverDir, file), 'utf8')));
	const plugin = sources.find((source) => source.includes('function marklessTaskWakes'));
	expect(plugin).toContain('startProcessWakes({ "deadlines": () => import(');
	expect(plugin).not.toContain('"report": () => import(');
});
