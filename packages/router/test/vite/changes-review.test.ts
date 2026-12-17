import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { ANSWERS_NONE, ANSWERS_PARAM, CHANGES_META_NAME, CHANGES_PATH, type ChangesSignal } from '@markless/web/fns/changes-protocol';
import { ASKS_PER_SECOND, MERGE_MS } from '../../src/changes.ts';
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

/** The page's own ask, at the address the opener builds: the page itself, with the version it heard and the values it holds. */
function ask(page: string, headers: Record<string, string> = {}, version = ANSWERS_NONE) {
	return new Promise<{ status: number; headers: Headers; body: string }>((done, fail) => {
		const url = `${built!.origin}${page}${page.includes('?') ? '&' : '?'}${ANSWERS_PARAM}=${version}.${ANSWERS_NONE}`;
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
const signals = (text: string) =>
	text
		.split('\n')
		.filter((line) => line.startsWith('data: '))
		.map((line) => JSON.parse(line.slice(6)) as ChangesSignal);

test('a signed-in viewer’s ask is private, even on a page whose middleware says a shared cache may keep it', async () => {
	expect((await visit('/board')).headers.get('cache-control')).toContain('public');
	const asked = await ask('/board', { cookie: 'user=alice' });
	expect(asked.status).toBe(200);
	expect(asked.headers.get('cache-control')).toBe('private, no-store');
});

test('a signed-in viewer’s ask is private, even under a route rule that marks the page public', async () => {
	const asked = await ask('/headed', { cookie: 'user=alice' });
	expect(asked.body).toContain('alice');
	expect(asked.headers.get('cache-control') ?? '').not.toMatch(/public|s-maxage/);
});

test('one ask with a forged Host header does not decide what every anonymous viewer of a public page is answered', async () => {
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

test('an ask under a route rule that caches the page is answered with values, not with the cached page', async () => {
	// A visitor loads the page, which the rule keeps for a minute; the page's own ask then gets that HTML, and the page
	// takes any 200 that is not JSON as "no longer yours" and stops following.
	expect((await visit('/cached/second')).status).toBe(200);
	const asked = await ask('/cached/second');
	expect(asked.headers.get('content-type') ?? '').toContain('application/json');
});

test('one outside POST makes each open page ask at most once, spread over the window its signal names, and a flood of them no more often', async () => {
	// The build cannot show this app's middleware touches nothing, so a POST it cannot describe is a write. What one
	// outside request can cost is bounded instead: one signal to each open page, whose asks spread over `w`.
	const pages = await Promise.all(Array.from({ length: 20 }, (_, index) => openChanges(`amplified-${index}`, { cookie: `user=viewer${index}` })));
	await settle();
	const before = pages.map((page) => signals(page.text()).length);
	expect((await fetch(`${built!.origin}/api/noop`, { method: 'POST' })).status).toBe(200);
	await settle();
	const once = pages.map((page, index) => signals(page.text()).slice(before[index]));
	expect(once.every((heard) => heard.length === 1)).toBe(true);
	expect(once[0]![0]!.w).toBeGreaterThanOrEqual(Math.ceil((20 * 1000) / ASKS_PER_SECOND));
	// Forty POSTs in a second: each page still hears at most one signal per merge window.
	const floodStart = pages.map((page) => signals(page.text()).length);
	const started = Date.now();
	for (let post = 0; post < 40; post++) {
		await fetch(`${built!.origin}/api/noop`, { method: 'POST' });
		await new Promise((resolveWait) => setTimeout(resolveWait, 25));
	}
	await settle();
	const windows = Math.ceil((Date.now() - started) / MERGE_MS) + 1;
	for (const page of pages) page.close();
	for (const [index, page] of pages.entries()) expect(signals(page.text()).length - floodStart[index]!).toBeLessThanOrEqual(windows);
});

test('an outsider with no cookie learns only that something changed, to the quarter second: no page, no person, no count', async () => {
	const outsider = await openChanges('outsider');
	await settle();
	const before = signals(outsider.text()).length;
	await fetch(`${built!.origin}/api/role?user=erin&role=admin`, { method: 'POST', headers: { cookie: 'session=erin-session' } });
	await fetch(`${built!.origin}/api/role?user=erin&role=admin`, { method: 'POST', headers: { cookie: 'session=erin-session' } });
	await settle();
	outsider.close();
	const heard = signals(outsider.text()).slice(before);
	// Two writes in one window are one signal, carrying a version and the spread of asks, nothing else.
	expect(heard).toHaveLength(1);
	expect(Object.keys(heard[0]!).sort()).toEqual(['v', 'w']);
	expect(parseInt(heard[0]!.v, 36) % 250).toBe(0);
});

test('one visitor is not refused a changes connection because other visitors share its address', async () => {
	// Every visitor behind one reverse proxy, a corporate NAT or a carrier NAT arrives from the same address.
	const others = await Promise.all(Array.from({ length: 64 }, (_, index) => openChanges(`neighbour-${index}`, { cookie: `user=neighbour${index}` })));
	const visitor = await openChanges('the-visitor', { cookie: 'user=alice' });
	for (const page of [...others, visitor]) page.close();
	expect(others.every((page) => page.status === 200)).toBe(true);
	expect(visitor.status).toBe(200);
});

test('a viewer signed in by a cookie scoped to the page’s path keeps their own values after a write', async () => {
	const browser = await launchBrowser(chromium);
	try {
		const context = await browser.newContext();
		const { hostname } = new URL(built!.origin);
		// A session cookie the app scopes to the part of the site that uses it.
		await context.addCookies([{ name: 'user', value: 'alice', domain: hostname, path: '/me' }]);
		const page = await context.newPage();
		await page.goto(`${built!.origin}/me`);
		await expect.poll(() => page.locator('[data-balance]').innerText()).toContain('alice');
		const asked = page.waitForRequest((sent) => sent.url().includes(ANSWERS_PARAM), { timeout: 10_000 });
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

const runsSoFar = async () => ((await (await fetch(`${built!.origin}/api/runs`)).json()) as { runs: number }).runs;

test('anonymous viewers of a public page whose loads cannot read the request still share one run', async () => {
	const version = await versionOf('/plain');
	const before = await runsSoFar();
	const [first, second] = await Promise.all([ask('/plain', {}, version), ask('/plain', {}, version)]);
	expect(first.body).toBe(second.body);
	expect(await runsSoFar()).toBe(before + 1);
});

test('a forged Host header makes its own shared run, never the one honest viewers are given', async () => {
	const version = await versionOf('/plain');
	const forged = await ask('/plain', { host: 'evil.example' }, version);
	expect(forged.body).toContain('evil.example');
	const honest = await ask('/plain', {}, version);
	expect(honest.body).not.toContain('evil.example');
});

test('a forged X-Forwarded-Host header does not decide what honest viewers of a public page are answered', async () => {
	const version = await versionOf('/plain');
	await ask('/plain', { 'x-forwarded-host': 'evil.example' }, version);
	const honest = await ask('/plain', {}, version);
	expect(honest.body).not.toContain('evil.example');
	expect(honest.body).toContain(new URL(built!.origin).host);
});

test('a forged X-Forwarded-Proto header does not decide what honest viewers of a public page are answered', async () => {
	const version = await versionOf('/plain');
	await ask('/plain', { 'x-forwarded-proto': 'https' }, version);
	const honest = await ask('/plain', {}, version);
	expect(honest.body).not.toContain('https://');
	expect(honest.body).toContain(`${built!.origin}/board`);
});

test('a page whose loads can read the request, such as its language, is answered for each viewer by their own run', async () => {
	const version = await versionOf('/greeting');
	const french = await ask('/greeting', { 'accept-language': 'fr-FR,fr;q=0.9' }, version);
	expect(french.body).toContain('bonjour');
	const english = await ask('/greeting', { 'accept-language': 'en-GB' }, version);
	expect(english.body).toContain('hello');
	expect(english.headers.get('cache-control')).toBe('private, no-store');
});

test.each([
	['its middleware', '/board'],
	['a route rule’s headers', '/headed'],
	['the page itself', '/share'],
	['a route rule that caches it', '/cached/third'],
	['the page, when its loads cannot read the request', '/plain'],
])('a signed-in viewer’s ask is private whatever %s says', async (_by, page) => {
	const asked = await ask(page, { cookie: 'user=alice' });
	expect(asked.headers.get('cache-control')).toBe('private, no-store');
	expect([...asked.headers.keys()].some((name) => name.startsWith('x-markless'))).toBe(false);
});

test.each([
	['a route rule’s redirect', '/ruled/'],
	['a missing page', '/nowhere'],
	['a guard’s redirect', '/admin'],
])('an ask that is not answered with values is private: %s', async (_by, page) => {
	const asked = await ask(page, { cookie: 'user=alice' });
	expect(asked.status).not.toBe(200);
	expect(asked.headers.get('cache-control')).toBe('private, no-store');
});
