import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { CHANGES_PATH, CHANGES_VIEWER_HEADER } from '@markless/web/fns/changes-protocol';
import { buildFixture } from '../support/fixture-build.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';

// A changes connection must send a viewer only what the page itself would serve that viewer, now; a test.fails is an open defect.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let built: BuiltServer | undefined;

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-changes-isolation-app-')));
	await cp(resolve(import.meta.dirname, '../fixtures/changes-isolation-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	// The request context the router's data guide turns on so a load can see who is asking.
	await buildFixture({ root, nitro: { experimental: { asyncContext: true } } });
	built = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}, 240_000);

afterAll(async () => {
	await built?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

type Connection = { readonly status: number; readonly text: () => string; close(): void };

function openChanges(page: string, viewer: string, headers: Record<string, string> = {}): Promise<Connection> {
	const url = `${built!.origin}${CHANGES_PATH}?page=${encodeURIComponent(page)}&viewer=${viewer}`;
	return new Promise((done, fail) => {
		const req = request(url, { headers: { accept: 'text/event-stream', ...headers } }, (response) => {
			let text = '';
			response.on('data', (chunk: Buffer) => (text += chunk.toString()));
			done({ status: response.statusCode ?? 0, text: () => text, close: () => req.destroy() });
		});
		req.on('error', fail);
		req.end();
	});
}

const post = (path: string, headers: Record<string, string> = {}) =>
	fetch(`${built!.origin}${path}`, { method: 'POST', headers, redirect: 'manual' });

const settle = () => new Promise((resolveWait) => setTimeout(resolveWait, 600));

test.fails('a page an auth middleware guards sends its loaded values to no one the guard turns away', async () => {
	expect((await fetch(`${built!.origin}/admin`, { redirect: 'manual' })).status).toBe(302);
	const probe = await openChanges('/admin', 'probe');
	await settle();
	await post('/api/write');
	await settle();
	probe.close();
	expect(probe.text()).not.toMatch(/\["total",9\d{3}\]/);
});

test.fails('a page that redirects everyone but the record’s owner sends the record to no one else', async () => {
	const visit = await fetch(`${built!.origin}/jobs/7`, { headers: { cookie: 'user=mallory' }, redirect: 'manual' });
	expect(visit.status).toBe(303);
	const probe = await openChanges('/jobs/7', 'mallory-tab', { cookie: 'user=mallory' });
	await settle();
	probe.close();
	expect(probe.text()).not.toContain('alice-private-notes');
});

test.fails('a write by one account never sends another viewer answers loaded as the writer', async () => {
	const alice = await openChanges('/me', 'alice-tab', { cookie: 'user=alice' });
	await settle();
	expect(alice.text()).toContain('["user","alice"]');
	await post('/api/write', { cookie: 'user=bob' });
	await settle();
	alice.close();
	expect(alice.text()).not.toContain('["user","bob"]');
});

test('a viewer’s own save does not stop the answers another viewer of the same load is owed', async () => {
	const first = await openChanges('/me', 'carol-tab-1', { cookie: 'user=carol' });
	const second = await openChanges('/me', 'carol-tab-2', { cookie: 'user=carol' });
	await settle();
	const before = second.text().length;
	await post('/api/write', { cookie: 'user=carol', [CHANGES_VIEWER_HEADER]: 'carol-tab-1' });
	await settle();
	first.close();
	second.close();
	expect(second.text().slice(before)).toContain('["user","carol"]');
});

test.fails('a browser on another site is refused a changes connection, as it is refused a write', async () => {
	const connection = await openChanges('/me', 'cross-site', {
		cookie: 'user=alice',
		origin: 'https://elsewhere.example',
		'sec-fetch-site': 'cross-site',
		'sec-fetch-mode': 'cors',
	});
	connection.close();
	expect(connection.status).toBe(403);
});
