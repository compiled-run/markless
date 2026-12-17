import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import {
	ANSWERS_PATH_PREFIX,
	CHANGES_META_NAME,
	CHANGES_PATH,
	CHANGES_VIEWER_HEADER,
	HELD_HEADER,
	type ChangesStamp,
} from '@markless/web/fns/changes-protocol';
import { buildFixture } from '../support/fixture-build.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';

// A viewer is only ever sent what a fresh request of its own for that page would be given now: the changes connection
// carries only "something changed", and each page asks for its loaded values again as itself, through every gate.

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

function openChanges(viewer: string, headers: Record<string, string> = {}, query = ''): Promise<Connection> {
	const url = `${built!.origin}${CHANGES_PATH}?viewer=${viewer}${query}`;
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

/** The page's own ask for its loaded values, as the opener sends it. */
async function ask(page: string, headers: Record<string, string> = {}, held: Record<string, string> = {}) {
	const response = await fetch(`${built!.origin}${ANSWERS_PATH_PREFIX}${page}`, {
		headers: { 'sec-fetch-site': 'same-origin', [HELD_HEADER]: JSON.stringify(held), ...headers },
		redirect: 'manual',
	});
	return { status: response.status, headers: response.headers, body: await response.text() };
}

async function stampOf(page: string, headers: Record<string, string> = {}): Promise<ChangesStamp | undefined> {
	const html = await (await fetch(`${built!.origin}${page}`, { headers, redirect: 'manual' })).text();
	const content = new RegExp(`<meta name="${CHANGES_META_NAME}" content="([^"]*)"`).exec(html)?.[1];
	return content === undefined ? undefined : (JSON.parse(content.replace(/&quot;/g, '"').replace(/&amp;/g, '&')) as ChangesStamp);
}

const post = (path: string, headers: Record<string, string> = {}) =>
	fetch(`${built!.origin}${path}`, { method: 'POST', headers, redirect: 'manual' });

const settle = () => new Promise((resolveWait) => setTimeout(resolveWait, 600));
const signalsOnly = (text: string) => text.replace(/^retry: \d+\n/gm, '').replace(/^: keep-alive\n\n/gm, '');
// Nothing but opaque versions: no value, no identity, no count.
const ONLY_SIGNALS = /^(data: \{"v":"[\da-f]{8}"\}\n\n)+$/;

test('a page an auth middleware guards sends its loaded values to no one the guard turns away', async () => {
	expect((await fetch(`${built!.origin}/admin`, { redirect: 'manual' })).status).toBe(302);
	const probe = await openChanges('probe', {}, '&page=%2Fadmin');
	await settle();
	await post('/api/write');
	await settle();
	probe.close();
	expect(signalsOnly(probe.text())).toMatch(ONLY_SIGNALS);
	const asked = await ask('/admin');
	expect(asked.status).toBe(302);
	expect(asked.body).not.toMatch(/9\d{3}/);
	expect((await ask('/admin', { cookie: 'role=admin' })).body).toMatch(/9\d{3}/);
});

test('a page that redirects everyone but the record’s owner sends the record to no one else', async () => {
	const visit = await fetch(`${built!.origin}/jobs/7`, { headers: { cookie: 'user=mallory' }, redirect: 'manual' });
	expect(visit.status).toBe(303);
	expect(await stampOf('/jobs/7', { cookie: 'user=mallory' })).toBeUndefined();
	const asked = await ask('/jobs/7', { cookie: 'user=mallory' });
	expect(asked.status).toBe(303);
	expect(asked.body).not.toContain('private-notes');
});

test('a write by one account never sends another viewer answers loaded as the writer', async () => {
	const alice = await openChanges('alice-tab', { cookie: 'user=alice' });
	await settle();
	await post('/api/write', { cookie: 'user=bob' });
	await settle();
	alice.close();
	expect(alice.text()).not.toContain('bob');
	expect(signalsOnly(alice.text())).toMatch(ONLY_SIGNALS);
	const asked = await ask('/me', { cookie: 'user=alice' });
	expect(asked.body).toContain('alice');
	expect(asked.body).not.toContain('bob');
});

test('a viewer’s own save does not stop the signal another viewer of the same page is owed', async () => {
	const first = await openChanges('carol-tab-1', { cookie: 'user=carol' });
	const second = await openChanges('carol-tab-2', { cookie: 'user=carol' });
	await settle();
	const [firstBefore, secondBefore] = [first.text().length, second.text().length];
	await post('/api/write', { cookie: 'user=carol', [CHANGES_VIEWER_HEADER]: 'carol-tab-1' });
	await settle();
	first.close();
	second.close();
	expect(second.text().slice(secondBefore)).toMatch(/data: \{"v":/);
	expect(first.text().slice(firstBefore)).not.toMatch(/data: /);
});

test('a browser on another site is refused a changes connection and an ask, as it is refused a write', async () => {
	const crossSite = { cookie: 'user=alice', origin: 'https://elsewhere.example', 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'cors' };
	const connection = await openChanges('cross-site', crossSite);
	connection.close();
	expect(connection.status).toBe(403);
	const asked = await ask('/me', crossSite);
	expect(asked.status).toBe(403);
	expect(asked.body).not.toContain('alice');
});

test('a viewer that signs out while connected is answered as signed out at its next ask, even with the old cookie', async () => {
	const dave = { cookie: 'session=dave-session' };
	expect((await ask('/admin', dave)).status).toBe(200);
	const signal = await openChanges('dave-tab', dave);
	await settle();
	const out = await post('/api/logout', dave);
	expect(out.headers.getSetCookie().join()).toContain('session=;');
	await settle();
	signal.close();
	expect(signalsOnly(signal.text())).toMatch(ONLY_SIGNALS);
	const asked = await ask('/admin', dave);
	expect(asked.status).toBe(302);
	expect(asked.body).not.toMatch(/9\d{3}/);
});

test('a viewer whose role is taken away while connected is refused at its next ask', async () => {
	const erin = { cookie: 'session=erin-session' };
	expect((await ask('/admin', erin)).status).toBe(200);
	await post('/api/role?user=erin&role=none');
	await settle();
	const asked = await ask('/admin', erin);
	expect(asked.status).toBe(302);
	expect(asked.body).not.toMatch(/9\d{3}/);
});

test('an ask whose page now redirects this viewer sends no values', async () => {
	const alice = { cookie: 'user=alice' };
	const before = await ask('/jobs/7', alice);
	expect(before.status).toBe(200);
	expect(before.body).toContain('alice-private-notes');
	await post('/api/reassign?id=7&owner=bob');
	await settle();
	const after = await ask('/jobs/7', alice);
	expect(after.status).toBe(303);
	expect(after.body).toBe('');
});

test('the connection names no page, so naming one gains nothing, and an ask for any page is that page’s own answer to the asker', async () => {
	const named = await openChanges('namer', { cookie: 'user=mallory' }, '&page=%2Fjobs%2F7&token=forged');
	await settle();
	await post('/api/write');
	await settle();
	named.close();
	expect(signalsOnly(named.text())).toMatch(ONLY_SIGNALS);
	expect((await ask('/me', { cookie: 'user=mallory' })).body).not.toMatch(/alice|bob|carol/);
});

test('an ask holding every current answer is answered 204, and a changed one is sent alone with its new digest', async () => {
	const alice = { cookie: 'user=alice' };
	const stamp = await stampOf('/me', alice);
	expect(stamp?.held && Object.keys(stamp.held).length).toBeGreaterThan(0);
	expect((await ask('/me', alice, stamp!.held)).status).toBe(204);
	await post('/api/write');
	const changed = await ask('/me', alice, stamp!.held);
	expect(changed.status).toBe(200);
	const body = JSON.parse(changed.body) as { held: Record<string, string>; values: unknown[] };
	expect(body.values).toHaveLength(1);
	expect((await ask('/me', alice, { ...stamp!.held, ...body.held })).status).toBe(204);
});

test('cookies an ask’s middleware or page sets reach the browser like any response’s', async () => {
	const asked = await ask('/me', { cookie: 'user=alice' });
	expect(asked.headers.getSetCookie().join()).toContain('visited=1');
	expect(asked.headers.get('cache-control')).toContain('no-store');
});

test('a page that shows no loaded value carries no changes tag and no opener', async () => {
	const html = await (await fetch(`${built!.origin}/`)).text();
	expect(html).not.toContain(CHANGES_META_NAME);
	expect(html).not.toContain(CHANGES_PATH);
	expect(html).not.toContain(ANSWERS_PATH_PREFIX);
});
