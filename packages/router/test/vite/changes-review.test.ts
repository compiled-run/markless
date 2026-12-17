import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { ANSWERS_PATH_PREFIX, CHANGES_PATH, HELD_HEADER } from '@markless/web/fns/changes-protocol';
import { buildFixture } from '../support/fixture-build.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';

// Review of signal-then-fetch: each test states what a viewer or an outsider must not receive, learn or cause.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let built: BuiltServer | undefined;

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-changes-review-app-')));
	await cp(resolve(import.meta.dirname, '../fixtures/changes-review-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	await buildFixture({
		root,
		nitro: {
			experimental: { asyncContext: true },
			routeRules: { '/ruled/**': { redirect: { to: '/', status: 307 } }, '/cached/**': { cache: { maxAge: 60 } } },
		},
	});
	built = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}, 240_000);

afterAll(async () => {
	await built?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

type Connection = { readonly status: number; readonly text: () => string; close(): void };

function openChanges(viewer: string, headers: Record<string, string> = {}): Promise<Connection> {
	return new Promise((done, fail) => {
		const url = `${built!.origin}${CHANGES_PATH}?viewer=${viewer}`;
		const req = request(url, { headers: { accept: 'text/event-stream', ...headers } }, (response) => {
			let text = '';
			response.on('data', (chunk: Buffer) => (text += chunk.toString()));
			done({ status: response.statusCode ?? 0, text: () => text, close: () => req.destroy() });
		});
		req.on('error', fail);
		req.end();
	});
}

async function ask(page: string, headers: Record<string, string> = {}, held: Record<string, string> = {}) {
	const response = await fetch(`${built!.origin}${ANSWERS_PATH_PREFIX}${page}`, {
		headers: { 'sec-fetch-site': 'same-origin', [HELD_HEADER]: JSON.stringify(held), ...headers },
		redirect: 'manual',
	});
	return { status: response.status, headers: response.headers, body: await response.text() };
}

const visit = (page: string, headers: Record<string, string> = {}) =>
	fetch(`${built!.origin}${page}`, { headers, redirect: 'manual' });
const settle = () => new Promise((resolveWait) => setTimeout(resolveWait, 600));
const signalCount = (text: string) => text.split('data: ').length - 1;

test.fails('an ask is never cacheable by a shared cache, even when the page’s own response is', async () => {
	// The board's middleware lets a shared cache keep the page itself; the ask's body depends on the asker's held digests.
	expect((await visit('/board')).headers.get('cache-control')).toContain('public');
	const asked = await ask('/board');
	expect(asked.status).toBe(200);
	expect(asked.headers.get('cache-control')).not.toMatch(/public|s-maxage|max-age=[1-9]/);
	expect(asked.headers.get('cache-control')).toContain('no-store');
});

test('an ask under a route rule that caches the page does not poison the page', async () => {
	const asked = await ask('/cached/first');
	expect(asked.headers.get('content-type') ?? '').not.toContain('text/html');
	const page = await visit('/cached/first');
	expect(page.headers.get('content-type')).toContain('text/html');
	expect(await page.text()).toContain('data-page="payroll"');
});

test.fails('an ask under a route rule that caches the page is answered with values, not with the cached page', async () => {
	// A visitor loads the page, which the rule keeps for a minute; the page's own ask then gets that HTML, and the page
	// takes any 200 that is not JSON as "no longer yours" and stops following.
	expect((await visit('/cached/second')).status).toBe(200);
	const asked = await ask('/cached/second');
	expect(asked.headers.get('content-type') ?? '').toContain('application/json');
});

test.fails('a POST that changes nothing, from an anonymous caller that is not a browser, makes no open page ask again', async () => {
	const pages = await Promise.all(Array.from({ length: 20 }, (_, index) => openChanges(`amplified-${index}`, { cookie: `user=viewer${index}` })));
	await settle();
	const before = pages.map((page) => signalCount(page.text()));
	// No cookie, no origin, no fetch metadata: curl, from anywhere. Four of these a second keep every open page rendering.
	expect((await fetch(`${built!.origin}/api/noop`, { method: 'POST' })).status).toBe(200);
	await settle();
	for (const page of pages) page.close();
	const signalled = pages.filter((page, index) => signalCount(page.text()) > before[index]!).length;
	expect(signalled).toBe(0);
});

test.fails('an outsider with no cookie learns nothing about when a signed-in viewer changes their own data', async () => {
	const outsider = await openChanges('outsider');
	await settle();
	const before = signalCount(outsider.text());
	await fetch(`${built!.origin}/api/role?user=erin&role=admin`, { method: 'POST', headers: { cookie: 'session=erin-session' } });
	await settle();
	outsider.close();
	expect(signalCount(outsider.text())).toBe(before);
});

test.fails('one visitor is not refused a changes connection because other visitors share its address', async () => {
	// Every visitor behind one reverse proxy, a corporate NAT or a carrier NAT arrives from the same address.
	const others = await Promise.all(Array.from({ length: 64 }, (_, index) => openChanges(`neighbour-${index}`, { cookie: `user=neighbour${index}` })));
	const visitor = await openChanges('the-visitor', { cookie: 'user=alice' });
	for (const page of [...others, visitor]) page.close();
	expect(others.every((page) => page.status === 200)).toBe(true);
	expect(visitor.status).toBe(200);
});
