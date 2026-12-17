import { spawn, type ChildProcess } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';
import { startDeadlineStore, type DeadlineStore } from '../support/deadline-store.ts';

// A Worker app declares its own Durable Object in exports.cloudflare.ts and its own wrangler.json, beside the object the
// build generates for a framework coordinator; the app's object keeps an alarm that calls the app back.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const wrangler = resolve(import.meta.dirname, '../../node_modules/.bin/wrangler');
const ON_TIME_MS = 500;
let root = '';
let store: DeadlineStore;
let worker: { child: ChildProcess; origin: string; output: () => string } | undefined;
const lates: Record<string, number[]> = {};
const record = (name: string, late: number) => (lates[name] ??= []).push(late);

const COUNTER = `export default class Counter {
	constructor(place) {
		this.place = place;
	}
	async bump() {
		const count = ((await this.place.storage.get('count')) ?? 0) + 1;
		await this.place.storage.put('count', count);
		return count;
	}
}
`;

async function copyApp(prefix: string): Promise<string> {
	const dir = await realpath(await mkdtemp(join(tmpdir(), prefix)));
	await cp(resolve(import.meta.dirname, '../fixtures/own-timer-app'), dir, { recursive: true });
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

beforeAll(async () => {
	store = await startDeadlineStore();
	root = await copyApp('markless-own-object-cf-');
	await writeFile(join(root, 'counter.js'), COUNTER);
	await writeFile(
		join(root, 'api/count.post.ts'),
		"import { coordinator } from 'virtual:markless-router/coordinators';\n\nexport default async function count() {\n\treturn { count: await coordinator('counter').call('bump') };\n}\n",
	);
	await writeFile(
		join(root, 'vite.config.ts'),
		[
			"import { markless } from '@markless/core/vite';",
			"import { router } from '@markless/router/vite';",
			'',
			'export default {',
			'\tplugins: [',
			'\t\tmarkless(),',
			'\t\trouter(),',
			'\t\t{',
			"\t\t\tname: 'counter-feature',",
			'\t\t\tconfigResolved(config) {',
			"\t\t\t\tconst coordinators = config.plugins.find((plugin) => plugin.name === 'markless-router:coordinators');",
			`\t\t\t\tcoordinators.api.add({ name: 'counter', module: ${JSON.stringify(join(root, 'counter.js'))} });`,
			'\t\t\t},',
			'\t\t},',
			'\t],',
			'};',
			'',
		].join('\n'),
	);
	await buildFixture({
		root,
		configFile: join(root, 'vite.config.ts'),
		// Nitro defaults to today's date, which the pinned wrangler's workerd refuses once UTC passes its release day.
		nitro: { preset: 'cloudflare-module', compatibilityDate: '2026-10-01' },
	});
	worker = await startWrangler();
}, 240_000);

afterAll(async () => {
	worker?.child.kill();
	await store?.close();
	if (root) await rm(root, { recursive: true, force: true });
	console.log(`own Durable Object (workerd) late ms: ${JSON.stringify(lates)}`);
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

const addDeadline = async (runAt: number) => {
	const response = await fetch(`${worker!.origin}/api/deadlines`, {
		method: 'POST',
		body: JSON.stringify({ runAt }),
	});
	expect(response.status, worker!.output()).toBe(200);
	return ((await response.json()) as { id: number }).id;
};

test("the built wrangler.json keeps the app's own object beside the generated coordinator's, and the Worker exports both", async () => {
	const config = JSON.parse(await readFile(join(root, '.output/server/wrangler.json'), 'utf8'));
	expect(config.durable_objects.bindings).toEqual([
		{ name: 'TASK_CLOCK', class_name: 'TaskClock' },
		{ name: 'MARKLESS_COORDINATOR_COUNTER', class_name: 'MarklessCoordinatorCounter' },
	]);
	expect(config.migrations).toEqual([
		{ tag: 'task-clock-v1', new_sqlite_classes: ['TaskClock'] },
		{ tag: 'markless-counter-v1', new_sqlite_classes: ['MarklessCoordinatorCounter'] },
	]);
	const entry = await readFile(join(root, '.output/server', config.main), 'utf8');
	expect(entry).toMatch(/export \{[^}]*\bTaskClock\b/);
	expect(entry).toMatch(/export \{[^}]*\bMarklessCoordinatorCounter\b/);
});

test('an app with no framework coordinator keeps its own object, binding and migration as it wrote them', async () => {
	const alone = await copyApp('markless-own-object-alone-');
	try {
		await buildFixture({
			root: alone,
			nitro: { preset: 'cloudflare-module', compatibilityDate: '2026-10-01' },
		});
		const config = JSON.parse(
			await readFile(join(alone, '.output/server/wrangler.json'), 'utf8'),
		);
		expect(config.durable_objects).toEqual({
			bindings: [{ name: 'TASK_CLOCK', class_name: 'TaskClock' }],
		});
		expect(config.migrations).toEqual([
			{ tag: 'task-clock-v1', new_sqlite_classes: ['TaskClock'] },
		]);
		const entry = await readFile(join(alone, '.output/server', config.main), 'utf8');
		expect(entry).toMatch(/export \{[^}]*\bTaskClock\b/);
		expect(entry).not.toContain('MarklessCoordinator');
	} finally {
		await rm(alone, { recursive: true, force: true });
	}
}, 240_000);

test("the generated coordinator still answers beside the app's object", async () => {
	const count = async () =>
		(
			(await (await fetch(`${worker!.origin}/api/count`, { method: 'POST' })).json()) as {
				count: number;
			}
		).count;
	expect([await count(), await count()]).toEqual([1, 2]);
});

test("a deadline written through an api route runs at its time from the app's own alarm, never before", async () => {
	const id = await addDeadline(Date.now() + 1_500);
	const late = await store.ran(id, 10_000);
	record('on time', late);
	expect(late).toBeGreaterThanOrEqual(0);
	expect(late).toBeLessThan(ON_TIME_MS);
	expect(store.rows.find((row) => row.id === id)?.runs).toBe(1);
});

test('a deadline earlier than the set alarm moves it earlier', async () => {
	const later = await addDeadline(Date.now() + 60_000);
	const earlier = await addDeadline(Date.now() + 1_200);
	const late = await store.ran(earlier, 10_000);
	record('earlier moves the alarm', late);
	expect(late).toBeLessThan(ON_TIME_MS);
	expect(store.rows.find((row) => row.id === later)?.status).toBe('pending');
});

test('an outside request to the run route is refused and runs nothing', async () => {
	await vi.waitFor(() => expect(store.readAfterLastRun()).toBe(true));
	const row = store.add(Date.now() - 1);
	for (const headers of [{}, { authorization: 'Bearer guess' }]) {
		const response = await fetch(`${worker!.origin}/api/tasks/run`, {
			method: 'POST',
			headers,
		});
		expect(response.status).toBe(404);
		expect(row.status, JSON.stringify(headers)).toBe('pending');
	}
	// The row was added behind the app's back; the next write the app runs takes it.
	await fetch(`${worker!.origin}/api/notes`, { method: 'POST' });
	await store.ran(row.id, 10_000);
});

test('a deadline whose time passed while the Worker was stopped runs when it starts again, from the stored alarm', async () => {
	const missed = await addDeadline(Date.now() + 1_000);
	worker!.child.kill();
	await new Promise((exited) => worker!.child.once('exit', exited));
	await new Promise((wait) => setTimeout(wait, 1_500));
	expect(store.rows.find((row) => row.id === missed)?.status).toBe('pending');
	const started = Date.now();
	worker = await startWrangler();
	await store.ran(missed, 15_000);
	record(
		'missed while stopped, after start',
		store.rows.find((row) => row.id === missed)!.ranAt! - started,
	);
}, 60_000);
