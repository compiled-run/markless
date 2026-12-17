import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { CHANGES_PATH, LOADS_HELD_PARAM, LOADS_PATH_PREFIX } from '@markless/web/fns/changes-protocol';
import { buildFixture } from '../support/fixture-build.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';

// A page's loaded values reach a viewer only through that viewer's own request for them, so each case below holds
// because the request is the page's: its middleware, its redirects and its request context. No case has a check of its own.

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

type Signals = { readonly status: number; readonly text: () => string; close(): void };

function openSignals(headers: Record<string, string> = {}): Promise<Signals> {
	return new Promise((done, fail) => {
		const req = request(`${built!.origin}${CHANGES_PATH}`, { headers: { accept: 'text/event-stream', ...headers } }, (response) => {
			let text = '';
			response.on('data', (chunk: Buffer) => (text += chunk.toString()));
			done({ status: response.statusCode ?? 0, text: () => text, close: () => req.destroy() });
		});
		req.on('error', fail);
		req.end();
	});
}

/** What the page at `path` is sent when it asks for its loads, as the browser would ask: its own cookies, no redirects followed. */
async function loads(path: string, headers: Record<string, string> = {}, held = '') {
	const response = await fetch(`${built!.origin}${LOADS_PATH_PREFIX}${path}?${LOADS_HELD_PARAM}=${held}`, {
		headers,
		redirect: 'manual',
	});
	const text = await response.text();
	return { status: response.status, text, headers: response.headers };
}

const post = (path: string, headers: Record<string, string> = {}) =>
	fetch(`${built!.origin}${path}`, { method: 'POST', headers, redirect: 'manual' });

const settle = () => new Promise((resolveWait) => setTimeout(resolveWait, 400));

test('a page an auth middleware guards sends its loaded values to no one the guard turns away', async () => {
	expect((await fetch(`${built!.origin}/admin`, { redirect: 'manual' })).status).toBe(302);
	await post('/api/write');
	const probe = await loads('/admin');
	expect(probe.status).toBe(302);
	expect(probe.text).not.toMatch(/total/);
	const admin = await loads('/admin', { cookie: 'role=admin' });
	expect(admin.status).toBe(200);
	expect(admin.text).toMatch(/\["total",9\d{3}\]/);
});

test('a page that redirects everyone but the record’s owner sends the record to no one else', async () => {
	const visit = await fetch(`${built!.origin}/jobs/7`, { headers: { cookie: 'user=mallory' }, redirect: 'manual' });
	expect(visit.status).toBe(303);
	const probe = await loads('/jobs/7', { cookie: 'user=mallory' });
	expect(probe.status).toBe(303);
	expect(probe.text).not.toContain('alice-private-notes');
	const owner = await loads('/jobs/7', { cookie: 'user=alice' });
	expect(owner.status).toBe(200);
	expect(owner.text).toContain('alice-private-notes');
});

test('a write by one account never sends another viewer answers loaded as the writer', async () => {
	const signals = await openSignals({ cookie: 'user=alice' });
	await settle();
	await post('/api/write', { cookie: 'user=bob' });
	await settle();
	signals.close();
	expect(signals.text()).not.toContain('bob');
	const alice = await loads('/me', { cookie: 'user=alice' });
	expect(alice.text).toContain('["user","alice"]');
	expect(alice.text).not.toContain('bob');
});

test('signing out while a page is open: its next ask answers as no one, as a fresh load would', async () => {
	expect((await loads('/me', { cookie: 'user=carol' })).text).toContain('["user","carol"]');
	await post('/api/write', { cookie: 'user=carol' });
	const after = await loads('/me');
	expect(after.text).toContain('["user","guest"]');
	expect(after.text).not.toContain('carol');
});

test('a role taken away while a page is open: its next ask is turned away by the guard', async () => {
	expect((await loads('/admin', { cookie: 'role=admin' })).status).toBe(200);
	await post('/api/write');
	const after = await loads('/admin', { cookie: 'role=member' });
	expect(after.status).toBe(302);
	expect(after.text).toBe('');
});

test('a signal from another site, or with no cookie, carries a mark and nothing else', async () => {
	const signals = await openSignals({
		origin: 'https://elsewhere.example',
		'sec-fetch-site': 'cross-site',
		'sec-fetch-mode': 'cors',
	});
	await settle();
	await post('/api/write', { cookie: 'user=alice' });
	await settle();
	signals.close();
	const events = signals
		.text()
		.split('\n')
		.filter((line) => line.startsWith('data: '))
		.map((line) => JSON.parse(line.slice(6)) as Record<string, unknown>);
	expect(events.length).toBeGreaterThanOrEqual(2);
	for (const event of events) expect(Object.keys(event).sort()).toEqual(['at', 'spread']);
	// Another site may connect, but the answer carries no CORS header, so its script can read neither the signal nor the loads.
	const asked = await loads('/me', { cookie: 'user=alice', origin: 'https://elsewhere.example', 'sec-fetch-site': 'cross-site' });
	expect(asked.headers.get('access-control-allow-origin')).toBeNull();
});

test('a page that holds every answer is answered 204 with no body; one that holds an old answer gets only that value', async () => {
	const first = await loads('/me', { cookie: 'user=dana' });
	const digests = (JSON.parse(first.text) as Array<{ digest: string }>).map((answer) => answer.digest).join('.');
	const unchanged = await loads('/me', { cookie: 'user=dana' }, digests);
	expect(unchanged.status).toBe(204);
	expect(unchanged.text).toBe('');
	await post('/api/write');
	const changed = await loads('/me', { cookie: 'user=dana' }, digests);
	expect(changed.status).toBe(200);
	expect(changed.text).toContain('["user","dana"]');
	expect(changed.headers.get('cache-control')).toContain('no-store');
});

test('a page’s document carries its signal and the digests of the answers it was served', async () => {
	const html = await (await fetch(`${built!.origin}/me`, { headers: { cookie: 'user=erin' } })).text();
	const meta = /<meta name="markless-changes" content="([^"]+)">/.exec(html)?.[1];
	expect(meta).toMatch(/^[a-z0-9]+ [a-z0-9.]+$/);
	const held = meta!.split(' ')[1]!;
	expect((await loads('/me', { cookie: 'user=erin' }, held)).status).toBe(204);
});
