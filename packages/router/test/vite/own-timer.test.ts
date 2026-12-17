import { cp, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';
import { startDeadlineStore, type DeadlineStore } from '../support/deadline-store.ts';
import { startFixtureDev } from '../support/fixture-dev.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';

// An app that owns its timed work in plain code: a timer module started from its own Nitro plugin calls its own api
// route, which the framework treats as any other write.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
// A timer fires a few ms late on an idle machine; a busy test machine runs late by more, never early.
const ON_TIME_MS = 500;
let root = '';
let store: DeadlineStore;
let requestsAfterBuild = 0;
const servers: BuiltServer[] = [];
const lates: Record<string, number[]> = {};
const record = (name: string, late: number) => (lates[name] ??= []).push(late);

const start = async () => {
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	servers.push(server);
	return server;
};

const addDeadline = async (origin: string, runAt: number) =>
	(
		(await (
			await fetch(`${origin}/api/deadlines`, {
				method: 'POST',
				body: JSON.stringify({ runAt }),
			})
		).json()) as { id: number }
	).id;

beforeAll(async () => {
	store = await startDeadlineStore();
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-own-timer-')));
	await cp(resolve(import.meta.dirname, '../fixtures/own-timer-app'), root, { recursive: true });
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
	await buildFixture({ root });
	requestsAfterBuild = store.requests();
}, 240_000);

afterAll(async () => {
	await Promise.all(servers.map((server) => server.close()));
	await store?.close();
	if (root) await rm(root, { recursive: true, force: true });
	console.log(`own timer (node) late ms: ${JSON.stringify(lates)}`);
});

test('the build runs no task, prerender included', () => {
	expect(requestsAfterBuild).toBe(0);
});

test('a deadline written through an api route runs at its time, never before', async () => {
	const server = await start();
	const id = await addDeadline(server.origin, Date.now() + 1_500);
	const late = await store.ran(id);
	record('on time', late);
	expect(late).toBeGreaterThanOrEqual(0);
	expect(late).toBeLessThan(ON_TIME_MS);
	expect(store.rows.find((row) => row.id === id)?.runs).toBe(1);
});

test('a deadline earlier than the one the timer sleeps for moves the timer earlier', async () => {
	const [server] = servers;
	const later = await addDeadline(server!.origin, Date.now() + 60_000);
	const earlier = await addDeadline(server!.origin, Date.now() + 1_200);
	const late = await store.ran(earlier);
	record('earlier moves the timer', late);
	expect(late).toBeLessThan(ON_TIME_MS);
	expect(store.rows.find((row) => row.id === later)?.status).toBe('pending');
});

test('an outside request to the run route is refused and runs nothing', async () => {
	const [server] = servers;
	await vi.waitFor(() => expect(store.readAfterLastRun()).toBe(true));
	const row = store.add(Date.now() - 1);
	for (const headers of [{}, { authorization: 'Bearer guess' }, { authorization: '' }]) {
		const response = await fetch(`${server!.origin}/api/tasks/run`, {
			method: 'POST',
			headers,
		});
		expect(response.status).toBe(404);
		expect(row.status, JSON.stringify(headers)).toBe('pending');
	}
	// The row was added behind the server's back; the next write the app runs takes it.
	await fetch(`${server!.origin}/api/notes`, { method: 'POST' });
	await store.ran(row.id);
});

test("an open changes connection hears that the timer ran tasks, since the app's run route is an ordinary write", async () => {
	const [server] = servers;
	const abort = new AbortController();
	const response = await fetch(`${server!.origin}/_markless/changes?viewer=timer-test`, {
		signal: abort.signal,
	});
	expect(response.status).toBe(200);
	const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
	const versions: string[] = [];
	const reading = (async () => {
		let text = '';
		for (;;) {
			const { value, done } = await reader.read();
			if (done) return;
			text += value;
			for (const match of text.matchAll(/data: \{"v":"(\w+)"\}/g))
				if (!versions.includes(match[1]!)) versions.push(match[1]!);
		}
	})().catch(() => {});
	await vi.waitFor(() => expect(versions.length).toBe(1));
	const id = await addDeadline(server!.origin, Date.now() + 1_500);
	// The write and the run it causes are heard well before the deadline; what follows the deadline is the timer's run.
	await new Promise((wait) => setTimeout(wait, 1_000));
	const heardBefore = versions.length;
	expect(heardBefore).toBeGreaterThanOrEqual(2);
	await store.ran(id);
	await vi.waitFor(() => expect(versions.length).toBeGreaterThan(heardBefore), {
		timeout: 2_000,
	});
	abort.abort();
	await reading;
});

test('a deadline whose time passed while the server was down runs as it starts, and the next one on time with no request', async () => {
	const [server] = servers;
	const missed = await addDeadline(server!.origin, Date.now() + 500);
	const after = await addDeadline(server!.origin, Date.now() + 4_000);
	// Killed, as a crash or a deploy would stop it, so the missed deadline cannot run during a graceful close.
	await server!.close('SIGKILL');
	servers.length = 0;
	await new Promise((wait) => setTimeout(wait, 1_000));
	expect(store.rows.find((row) => row.id === missed)?.status).toBe('pending');
	const started = Date.now();
	await start();
	await store.ran(missed);
	const ranAfterStart = store.rows.find((row) => row.id === missed)!.ranAt! - started;
	record('missed while down, after start', ranAfterStart);
	expect(ranAfterStart).toBeLessThan(ON_TIME_MS);
	const late = await store.ran(after);
	record('next after restart', late);
	expect(late).toBeGreaterThanOrEqual(0);
	expect(late).toBeLessThan(ON_TIME_MS);
});

test('two servers on one table run each row once, on time', async () => {
	const [first] = servers;
	const second = await start();
	const at = Date.now() + 1_500;
	const ids = await Promise.all(
		Array.from({ length: 10 }, (_, index) =>
			addDeadline((index % 2 ? second : first!).origin, at + index),
		),
	);
	const late = await Promise.all(ids.map((id) => store.ran(id)));
	for (const id of ids) expect(store.rows.find((row) => row.id === id)?.runs).toBe(1);
	record('two servers', Math.max(...late));
	expect(Math.max(...late)).toBeLessThan(ON_TIME_MS);
});

test("the dev server runs the app's timer too", async () => {
	await Promise.all(servers.splice(0).map((server) => server.close()));
	const dev = await startFixtureDev(root);
	try {
		const id = await addDeadline(dev.origin, Date.now() + 2_000);
		const late = await store.ran(id);
		record('dev', late);
		expect(late).toBeGreaterThanOrEqual(0);
		expect(late).toBeLessThan(ON_TIME_MS);
		expect((await fetch(`${dev.origin}/api/tasks/run`, { method: 'POST' })).status).toBe(404);
	} finally {
		await dev.close();
	}
}, 60_000);
