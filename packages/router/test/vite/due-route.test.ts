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
import { buildFixture, type FixtureBuildError } from '../support/fixture-build.ts';
import { startDeadlineStore, type DeadlineStore } from '../support/deadline-store.ts';
import { startFixtureDev } from '../support/fixture-dev.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';

// A built Node server calls the app's own due route at the time the route last said work is next due: no task, no schedule.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
// A timer fires a few ms late on an idle machine; a busy test machine runs late by more, never early.
const ON_TIME_MS = 500;
const router = { dueRoute: '/api/due' };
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

async function copyFixture(prefix: string): Promise<string> {
	const dir = await realpath(await mkdtemp(join(tmpdir(), prefix)));
	await cp(resolve(import.meta.dirname, '../fixtures/due-route-app'), dir, { recursive: true });
	await writeFile(
		join(dir, 'server/store-url.ts'),
		`export const storeUrl = ${JSON.stringify(store.url)};\n`,
	);
	await mkdir(join(dir, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(dir, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(dir, 'node_modules/nitro'),
		'dir',
	);
	return dir;
}

async function serverSources(dir: string): Promise<string[]> {
	const serverDir = join(dir, '.output/server');
	const files = (await readdir(serverDir, { recursive: true })).filter((file) =>
		file.endsWith('.mjs'),
	);
	return Promise.all(files.map((file) => readFile(join(serverDir, file), 'utf8')));
}

beforeAll(async () => {
	store = await startDeadlineStore();
	root = await copyFixture('markless-due-route-');
	await buildFixture({ root, router });
	requestsAfterBuild = store.requests();
}, 240_000);

afterAll(async () => {
	await Promise.all(servers.map((server) => server.close()));
	await store?.close();
	if (root) await rm(root, { recursive: true, force: true });
	console.log(`due-route (node) late ms: ${JSON.stringify(lates)}`);
});

test('the build runs no due work', () => {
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

test('a deadline earlier than the armed one moves the wake earlier', async () => {
	const [server] = servers;
	const later = await addDeadline(server!.origin, Date.now() + 60_000);
	const earlier = await addDeadline(server!.origin, Date.now() + 1_200);
	const late = await store.ran(earlier);
	record('earlier re-arms', late);
	expect(late).toBeLessThan(ON_TIME_MS);
	expect(store.rows.find((row) => row.id === later)?.status).toBe('pending');
});

test('an outside request to the due route is refused, a forged wake header too, and runs nothing', async () => {
	const [server] = servers;
	// A run still going would take a row added now; wait until it has read the next due time.
	await vi.waitFor(() => expect(store.readAfterLastRun()).toBe(true));
	const row = store.add(Date.now() - 1);
	for (const headers of [{}, { 'x-markless-wake': 'guess' }, { 'x-markless-wake': '' }]) {
		const response = await fetch(`${server!.origin}/api/due`, { method: 'POST', headers });
		expect(response.status).toBe(404);
		expect(row.status, JSON.stringify(headers)).toBe('pending');
	}
	const get = await fetch(`${server!.origin}/api/due`);
	expect(get.status, await get.text()).not.toBe(200);
	expect(row.status).toBe('pending');
	// The row was added behind the server's back; the next write it runs takes it.
	await fetch(`${server!.origin}/api/notes`, { method: 'POST' });
	await store.ran(row.id);
});

test('a row a separate program adds waits for the next write the app runs, which runs it at once', async () => {
	const [server] = servers;
	await vi.waitFor(() => expect(store.readAfterLastRun()).toBe(true));
	const row = store.add(Date.now() + 200);
	await new Promise((wait) => setTimeout(wait, 1_200));
	expect(row.status).toBe('pending');
	const wrote = Date.now();
	await fetch(`${server!.origin}/api/notes`, { method: 'POST' });
	await store.ran(row.id);
	record('next write after an outside row', row.ranAt! - wrote);
	expect(row.ranAt! - wrote).toBeLessThan(ON_TIME_MS);
});

test('an open changes connection hears that a wake ran, since the due route is an ordinary write', async () => {
	const [server] = servers;
	const abort = new AbortController();
	const response = await fetch(`${server!.origin}/_markless/changes?viewer=wake-test`, {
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
	// The write and the call it causes are heard well before the deadline; what follows the deadline is the wake.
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

test('a deadline that came due while the server was down runs as it starts, and the next one on time with no request', async () => {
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
	record(
		'missed while down, after start',
		store.rows.find((row) => row.id === missed)!.ranAt! - started,
	);
	expect(store.rows.find((row) => row.id === missed)!.ranAt! - started).toBeLessThan(ON_TIME_MS);
	const late = await store.ran(after);
	record('next after restart', late);
	expect(late).toBeGreaterThanOrEqual(0);
	expect(late).toBeLessThan(ON_TIME_MS);
});

test('two servers on one table run each due row once, on time', async () => {
	const [first] = servers;
	const second = await start();
	const due = Date.now() + 1_500;
	const ids = await Promise.all(
		Array.from({ length: 10 }, (_, index) =>
			addDeadline((index % 2 ? second : first!).origin, due + index),
		),
	);
	const late = await Promise.all(ids.map((id) => store.ran(id)));
	for (const id of ids) expect(store.rows.find((row) => row.id === id)?.runs).toBe(1);
	record('two servers', Math.max(...late));
	expect(Math.max(...late)).toBeLessThan(ON_TIME_MS);
});

test('the server carries the due route guard and waker only because the app names a route', async () => {
	const sources = (await serverSources(root)).join('\n');
	expect(sources).toContain('x-markless-wake');
});

test('the dev server calls the due route at its time too', async () => {
	await Promise.all(servers.splice(0).map((server) => server.close()));
	const dev = await startFixtureDev(root, { router });
	try {
		const id = await addDeadline(dev.origin, Date.now() + 2_000);
		const late = await store.ran(id);
		record('dev', late);
		expect(late).toBeGreaterThanOrEqual(0);
		expect(late).toBeLessThan(ON_TIME_MS);
		expect((await fetch(`${dev.origin}/api/due`, { method: 'POST' })).status).toBe(404);
	} finally {
		await dev.close();
	}
}, 60_000);

test('a dueRoute with no POST api/ file fails the build and says what to add', async () => {
	const dir = await copyFixture('markless-due-route-missing-');
	try {
		await rm(join(dir, 'api/due.post.ts'));
		await writeFile(join(dir, 'api/due.ts'), 'export default () => ({ nextDue: null });\n');
		const failed = await buildFixture({ root: dir, router }).then(
			() => undefined,
			(error: FixtureBuildError) => error,
		);
		expect(failed?.message).toContain(
			'dueRoute is /api/due, and api/due.ts answers every method. The due route is a POST route: name it api/due.post.ts.',
		);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}, 240_000);

test('an app that names no due route carries none of it', async () => {
	const dir = await copyFixture('markless-due-route-none-');
	try {
		await buildFixture({ root: dir });
		const sources = (await serverSources(dir)).join('\n');
		expect(sources).not.toContain('x-markless-wake');
		expect(sources).not.toContain('MarklessCoordinator');
		// Without the option the file is an ordinary route anyone may call.
		const server = await startBuiltServer(join(dir, '.output/server/index.mjs'), {
			env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
		});
		try {
			expect((await fetch(`${server.origin}/api/due`, { method: 'POST' })).status).toBe(200);
		} finally {
			await server.close();
		}
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}, 240_000);
