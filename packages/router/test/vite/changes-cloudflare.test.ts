import { spawn, type ChildProcess } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { ANSWERS_NONE, ANSWERS_PATH_PREFIX, CHANGES_PATH } from '@markless/web/fns/changes-protocol';
import { buildFixture } from '../support/fixture-build.ts';

// A Worker build of an app that shows loaded values: one changes coordinator object holds every page's connection, so a
// write any Worker instance runs reaches every open page, and each page then asks for its own values as itself.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const wrangler = resolve(import.meta.dirname, '../../node_modules/.bin/wrangler');
let root = '';
let worker: { child: ChildProcess; origin: string } | undefined;

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-changes-cf-')));
	await cp(resolve(import.meta.dirname, '../fixtures/changes-isolation-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	await buildFixture({
		root,
		nitro: {
			preset: 'cloudflare-module',
			// Nitro defaults to today's date, which the pinned wrangler's workerd refuses once UTC passes its release day.
			compatibilityDate: '2026-10-01',
			experimental: { asyncContext: true },
		},
	});
	worker = await startWrangler();
}, 240_000);

afterAll(async () => {
	const child = worker?.child;
	if (child && child.exitCode === null && child.signalCode === null) {
		const exited = new Promise((done) => child.once('exit', done));
		child.kill();
		await exited;
	}
	if (root) await rm(root, { recursive: true, force: true });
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
			if (listening) ready({ child, origin: listening[1]! });
		};
		child.stdout!.on('data', read);
		child.stderr!.on('data', read);
		child.once('exit', (code) => fail(new Error(`wrangler dev exited (${code}):\n${output}`)));
	});
}

type Connection = { readonly status: number; readonly text: () => string; close(): void };

function openChanges(viewer: string): Promise<Connection> {
	return new Promise((done, fail) => {
		const req = request(`${worker!.origin}${CHANGES_PATH}?viewer=${viewer}`, { headers: { accept: 'text/event-stream' } }, (response) => {
			let text = '';
			response.on('data', (chunk: Buffer) => (text += chunk.toString()));
			done({ status: response.statusCode ?? 0, text: () => text, close: () => req.destroy() });
		});
		req.on('error', fail);
		req.end();
	});
}

const versions = (text: string) => [...text.matchAll(/^data: (.*)$/gm)].map((match) => match[1]!);

test('the build declares the changes coordinator object beside the app', async () => {
	const config = JSON.parse(await readFile(join(root, '.output/server/wrangler.json'), 'utf8')) as {
		durable_objects?: { bindings?: { name: string; class_name: string }[] };
	};
	expect(config.durable_objects?.bindings).toEqual([
		{ name: 'MARKLESS_COORDINATOR_CHANGES', class_name: 'MarklessCoordinatorChanges' },
	]);
});

test('two open pages hear a third request’s write as one opaque version each, and nothing else', async () => {
	const [first, second] = await Promise.all([openChanges('first'), openChanges('second')]);
	try {
		expect([first.status, second.status]).toEqual([200, 200]);
		await vi.waitFor(() => expect(versions(first.text())).toHaveLength(1));
		await vi.waitFor(() => expect(versions(second.text())).toHaveLength(1));
		const write = await fetch(`${worker!.origin}/api/write`, { method: 'POST', headers: { 'sec-fetch-site': 'same-origin' } });
		expect(write.status).toBe(200);
		await vi.waitFor(() => expect(versions(first.text())).toHaveLength(2));
		await vi.waitFor(() => expect(versions(second.text())).toHaveLength(2));
		for (const text of [first.text(), second.text()])
			for (const data of versions(text)) expect(data).toMatch(/^\{"v":"[0-9a-f]{8}","at":\d+\}$/);
		expect(versions(first.text())[1]).toBe(versions(second.text())[1]);
		expect(versions(first.text())[1]).not.toBe(versions(first.text())[0]);
	} finally {
		first.close();
		second.close();
	}
});

test('a page asks for its own values through the Worker, gated as a visit is', async () => {
	const ask = `${worker!.origin}${ANSWERS_PATH_PREFIX}/${ANSWERS_NONE}/${ANSWERS_NONE}/admin`;
	const asked = await fetch(ask, {
		headers: { 'sec-fetch-site': 'same-origin' },
		redirect: 'manual',
	});
	expect(asked.status).toBe(302);
	const admin = await fetch(ask, {
		headers: { 'sec-fetch-site': 'same-origin', cookie: 'role=admin' },
		redirect: 'manual',
	});
	expect(admin.status).toBe(200);
	expect(await admin.text()).toContain('"held"');
});
