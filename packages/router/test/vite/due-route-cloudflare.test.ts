import { spawn, type ChildProcess } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';
import { startDeadlineStore, type DeadlineStore } from '../support/deadline-store.ts';

// A Worker build under wrangler's local workerd: the due coordinator's Durable Object alarm calls the app's due route.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const wrangler = resolve(import.meta.dirname, '../../node_modules/.bin/wrangler');
const ON_TIME_MS = 500;
let root = '';
let store: DeadlineStore;
let worker: { child: ChildProcess; origin: string; output: () => string } | undefined;
const lates: Record<string, number[]> = {};
const record = (name: string, late: number) => (lates[name] ??= []).push(late);

beforeAll(async () => {
	store = await startDeadlineStore();
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-due-route-cf-')));
	await cp(resolve(import.meta.dirname, '../fixtures/due-route-app'), root, { recursive: true });
	await writeFile(
		join(root, 'server/store-url.ts'),
		`export const storeUrl = ${JSON.stringify(store.url)};\n`,
	);
	await writeFile(
		join(root, 'package.json'),
		'{ "name": "markless-due-route-cf", "private": true }\n',
	);
	await writeFile(join(root, 'wrangler.json'), '{ "name": "markless-due-route-cf" }\n');
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	await buildFixture({
		root,
		router: { dueRoute: '/api/due' },
		// Nitro defaults to today's date, which the pinned wrangler's workerd refuses once UTC passes its release day.
		nitro: { preset: 'cloudflare-module', compatibilityDate: '2026-10-01' },
	});
	worker = await startWrangler();
}, 240_000);

afterAll(async () => {
	await stopWrangler();
	await store?.close();
	if (root) await rm(root, { recursive: true, force: true });
	console.log(`due-route (workerd) late ms: ${JSON.stringify(lates)}`);
});

function startWrangler(): Promise<NonNullable<typeof worker>> {
	const child = spawn(
		wrangler,
		[
			'dev',
			'--config',
			join(root, '.output/server/wrangler.json'),
			'--persist-to',
			join(root, '.wrangler-state'),
			'--ip',
			'127.0.0.1',
			'--port',
			'0',
			// wrangler probes 9229 upward for a free inspector port and binds it later, so two at once can pick the same one.
			'--inspector-port',
			'0',
			'--show-interactive-dev-session=false',
		],
		{
			cwd: root,
			env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' },
			stdio: ['ignore', 'pipe', 'pipe'],
		},
	);
	let output = '';
	return new Promise((ready, fail) => {
		const read = (chunk: Buffer) => {
			output += chunk.toString();
			const listening = /Ready on (http:\/\/\S+)/.exec(output);
			if (listening) ready({ child, origin: listening[1]!, output: () => output });
		};
		child.stdout!.on('data', read);
		child.stderr!.on('data', read);
		child.once('exit', (code) => fail(new Error(`wrangler dev exited (${code}):\n${output}`)));
	});
}

async function stopWrangler(): Promise<void> {
	const child = worker?.child;
	worker = undefined;
	if (!child || child.exitCode !== null || child.signalCode !== null) return;
	const exited = new Promise((done) => child.once('exit', done));
	child.kill();
	await exited;
}

const addDeadline = async (runAt: number) =>
	(
		(await (
			await fetch(`${worker!.origin}/api/deadlines`, {
				method: 'POST',
				body: JSON.stringify({ runAt }),
			})
		).json()) as { id: number }
	).id;

test('the Worker declares the due coordinator object and no schedule', async () => {
	const config = JSON.parse(
		await readFile(join(root, '.output/server/wrangler.json'), 'utf8'),
	) as {
		triggers?: { crons?: string[] };
		durable_objects?: { bindings?: { name: string; class_name: string }[] };
	};
	expect(config.triggers?.crons ?? []).toEqual([]);
	expect(config.durable_objects?.bindings).toEqual([
		{ name: 'MARKLESS_COORDINATOR_DUE', class_name: 'MarklessCoordinatorDue' },
	]);
});

test('a deadline written through an api route runs at its time, never before', async () => {
	const id = await addDeadline(Date.now() + 1_500);
	const late = await store.ran(id);
	record('on time', late);
	expect(late).toBeGreaterThanOrEqual(0);
	expect(late).toBeLessThan(ON_TIME_MS);
});

test('a deadline earlier than the armed one moves the alarm earlier', async () => {
	const later = await addDeadline(Date.now() + 60_000);
	const earlier = await addDeadline(Date.now() + 1_200);
	const late = await store.ran(earlier);
	record('earlier re-arms', late);
	expect(late).toBeLessThan(ON_TIME_MS);
	expect(store.rows.find((row) => row.id === later)?.status).toBe('pending');
});

test('an outside request to the due route is refused, a forged wake header too, and runs nothing', async () => {
	await vi.waitFor(() => expect(store.readAfterLastRun()).toBe(true));
	const row = store.add(Date.now() - 1);
	for (const headers of [{}, { 'x-markless-wake': 'guess' }]) {
		const response = await fetch(`${worker!.origin}/api/due`, { method: 'POST', headers });
		expect(response.status).toBe(404);
		expect(row.status, JSON.stringify(headers)).toBe('pending');
	}
	await fetch(`${worker!.origin}/api/notes`, { method: 'POST' });
	await store.ran(row.id);
});

test('many writes at once arm one alarm, and each due row runs once', async () => {
	const due = Date.now() + 1_500;
	const ids = await Promise.all(
		Array.from({ length: 10 }, (_, index) => addDeadline(due + index)),
	);
	const late = await Promise.all(ids.map((id) => store.ran(id)));
	for (const id of ids) expect(store.rows.find((row) => row.id === id)?.runs).toBe(1);
	record('ten writes at once', Math.max(...late));
	expect(Math.max(...late)).toBeLessThan(ON_TIME_MS);
});

test('a row a separate program adds waits for the next write the app runs, which runs it at once', async () => {
	await vi.waitFor(() => expect(store.readAfterLastRun()).toBe(true));
	const row = store.add(Date.now() + 200);
	await new Promise((wait) => setTimeout(wait, 1_200));
	expect(row.status).toBe('pending');
	const wrote = Date.now();
	await fetch(`${worker!.origin}/api/notes`, { method: 'POST' });
	await store.ran(row.id);
	record('next write after an outside row', row.ranAt! - wrote);
	expect(row.ranAt! - wrote).toBeLessThan(ON_TIME_MS);
});

test('after a restart the stored alarm runs what came due while it was down, then the next on time, with no request', async () => {
	const missed = await addDeadline(Date.now() + 500);
	const after = await addDeadline(Date.now() + 6_000);
	await stopWrangler();
	await new Promise((wait) => setTimeout(wait, 1_000));
	expect(store.rows.find((row) => row.id === missed)?.status).toBe('pending');
	const started = Date.now();
	worker = await startWrangler();
	await store.ran(missed);
	record(
		'missed while down, after start',
		store.rows.find((row) => row.id === missed)!.ranAt! - started,
	);
	expect(store.rows.find((row) => row.id === missed)!.ranAt! - started).toBeLessThan(5_000);
	const late = await store.ran(after);
	record('next after restart', late);
	expect(late).toBeGreaterThanOrEqual(0);
	expect(late).toBeLessThan(ON_TIME_MS);
}, 60_000);
