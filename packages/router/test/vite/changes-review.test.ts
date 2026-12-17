import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { ANSWERS_NONE, ANSWERS_PATH_PREFIX, CHANGES_META_NAME, CHANGES_PATH } from '@markless/web/fns/changes-protocol';
import { buildFixture } from '../support/fixture-build.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';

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
			routeRules: {
				'/ruled/**': { redirect: { to: '/', status: 307 } },
				'/cached/**': { cache: { maxAge: 60 } },
				'/headed': { headers: { 'cache-control': 'public, s-maxage=60' } },
			},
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

/** The page's own ask, at the address the opener builds: the version it heard, the values it holds, then the page. */
function ask(page: string, headers: Record<string, string> = {}, version = ANSWERS_NONE) {
	return new Promise<{ status: number; headers: Headers; body: string }>((done, fail) => {
		const url = `${built!.origin}${ANSWERS_PATH_PREFIX}/${version}/${ANSWERS_NONE}${page}`;
		const req = request(url, { headers: { 'sec-fetch-site': 'same-origin', ...headers } }, (response) => {
			let body = '';
			response.on('data', (chunk: Buffer) => (body += chunk.toString()));
			response.on('end', () => {
				const sent = new Headers();
				for (const [name, value] of Object.entries(response.headers))
					for (const one of [value ?? []].flat()) sent.append(name, String(one));
				done({ status: response.statusCode ?? 0, headers: sent, body });
			});
		});
		req.on('error', fail);
		req.end();
	});
}

async function versionOf(page: string): Promise<string> {
	const html = await (await fetch(`${built!.origin}${page}`)).text();
	const content = new RegExp(`<meta name="${CHANGES_META_NAME}" content="([^"]*)"`).exec(html)![1]!;
	return (JSON.parse(content.replace(/&quot;/g, '"').replace(/&amp;/g, '&')) as { v: string }).v;
}

const visit = (page: string, headers: Record<string, string> = {}) =>
	fetch(`${built!.origin}${page}`, { headers, redirect: 'manual' });
const settle = () => new Promise((resolveWait) => setTimeout(resolveWait, 600));
const signalCount = (text: string) => text.split('data: ').length - 1;

test('a signed-in viewer’s ask is private, even on a page whose middleware says a shared cache may keep it', async () => {
	expect((await visit('/board')).headers.get('cache-control')).toContain('public');
	const asked = await ask('/board', { cookie: 'user=alice' });
	expect(asked.status).toBe(200);
	expect(asked.headers.get('cache-control')).toBe('private, no-store');
});

test.fails('a signed-in viewer’s ask is private, even under a route rule that marks the page public', async () => {
	const asked = await ask('/headed', { cookie: 'user=alice' });
	expect(asked.body).toContain('alice');
	expect(asked.headers.get('cache-control') ?? '').not.toMatch(/public|s-maxage/);
});

test.fails('one ask with a forged Host header does not decide what every anonymous viewer of a public page is answered', async () => {
	const version = await versionOf('/share');
	const forged = await ask('/share', { host: 'evil.example' }, version);
	expect(forged.body).toContain('evil.example');
	// Any other anonymous viewer at the same version, within the page's s-maxage, on the same server.
	const honest = await ask('/share', {}, version);
	expect(honest.body).not.toContain('evil.example');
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

test.fails('a viewer signed in by a cookie scoped to the page’s path keeps their own values after a write', async () => {
	const browser = await launchBrowser(chromium);
	try {
		const context = await browser.newContext();
		const { hostname } = new URL(built!.origin);
		// A session cookie the app scopes to the part of the site that uses it.
		await context.addCookies([{ name: 'user', value: 'alice', domain: hostname, path: '/me' }]);
		const page = await context.newPage();
		await page.goto(`${built!.origin}/me`);
		await expect.poll(() => page.locator('[data-balance]').innerText()).toContain('alice');
		const asked = page.waitForRequest((sent) => sent.url().includes(ANSWERS_PATH_PREFIX), { timeout: 10_000 });
		await page.waitForTimeout(1_000);
		await fetch(`${built!.origin}/api/write`, { method: 'POST' });
		const cookie = (await (await asked).allHeaders()).cookie ?? '';
		await page.waitForTimeout(1_000);
		const shown = await page.locator('[data-balance]').innerText();
		await context.close();
		expect(cookie).toContain('user=alice');
		expect(shown).toContain('alice');
	} finally {
		await browser.close();
	}
});
