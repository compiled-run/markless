import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import {
	ANSWERS_NONE,
	ANSWERS_PATH_PREFIX,
	CHANGES_LATE_PROPERTY,
	CHANGES_META_NAME,
	CHANGES_PATH,
	CHANGES_VIEWER_HEADER,
	type ChangesStamp,
} from '@markless/web/fns/changes-protocol';
import { chromium } from '@playwright/test';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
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

/** The address the opener asks at: the version it heard and the digests it holds, sorted, then the page. */
function answersAddress(page: string, held: Record<string, string> = {}, version = ANSWERS_NONE): string {
	const names = Object.keys(held).sort();
	const digests = names.length
		? btoa(JSON.stringify(names.map((name) => [name, held[name]])))
				.replace(/\+/g, '-')
				.replace(/\//g, '_')
				.replace(/=+$/, '')
		: ANSWERS_NONE;
	return `${ANSWERS_PATH_PREFIX}/${version}/${digests}${page}`;
}

/** The page's own ask for its loaded values, as the opener sends it. */
async function ask(page: string, headers: Record<string, string> = {}, held: Record<string, string> = {}, version?: string) {
	const response = await fetch(`${built!.origin}${answersAddress(page, held, version)}`, {
		headers: { 'sec-fetch-site': 'same-origin', ...headers },
		redirect: 'manual',
	});
	return { status: response.status, headers: response.headers, body: await response.text() };
}

/** The version every open page has heard last. */
async function currentVersion(): Promise<string> {
	const connection = await openChanges('version-reader');
	for (let waited = 0; !/data: /.test(connection.text()) && waited < 2000; waited += 20) await new Promise((wait) => setTimeout(wait, 20));
	connection.close();
	return /data: \{"v":"([\da-f]{8})","at":\d+\}/.exec(connection.text())![1]!;
}

const runsOf = async (page: string) => ((await (await fetch(`${built!.origin}/api/runs?page=${page}`)).json()) as { runs: number }).runs;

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
const ONLY_SIGNALS = /^(data: \{"v":"[\da-f]{8}","at":\d+\}\n\n)+$/;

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

// A public page: its own cache-control says public, the build shows it never reads the visitor, and the ask carries no
// cookie and no authorization. One run then answers every such ask for its address at that version.

test('one run answers every viewer of a public page who carries no cookie and no authorization', async () => {
	const stamp = (await stampOf('/board'))!;
	await post('/api/write');
	await settle();
	const version = await currentVersion();
	const before = await runsOf('board');
	const asks = await Promise.all(Array.from({ length: 200 }, () => ask('/board', {}, stamp.held, version)));
	expect(await runsOf('board')).toBe(before + 1);
	expect(new Set(asks.map((asked) => asked.status))).toEqual(new Set([200]));
	expect(new Set(asks.map((asked) => asked.body)).size).toBe(1);
	expect(asks[0]!.body).toContain('guest');
	expect(asks[0]!.headers.get('cache-control')).toBe('public, s-maxage=60');
	expect(asks[0]!.headers.get('vary')).toMatch(/cookie.*authorization/);
	// Later asks at the same version take the same answers without a run.
	expect((await ask('/board', {}, stamp.held, version)).body).toBe(asks[0]!.body);
	expect(await runsOf('board')).toBe(before + 1);
});

test('a viewer with a cookie or an authorization header is never given the shared answers, at the same address', async () => {
	const version = await currentVersion();
	const shared = await ask('/board', {}, {}, version);
	expect(shared.body).toContain('guest');
	const before = await runsOf('board');
	const alice = await ask('/board', { cookie: 'user=alice' }, {}, version);
	expect(alice.body).toContain('alice');
	expect(alice.body).not.toContain('guest');
	expect(alice.headers.get('cache-control')).toBe('private, no-store');
	const bearer = await ask('/board', { authorization: 'Bearer token' }, {}, version);
	expect(bearer.headers.get('cache-control')).toBe('private, no-store');
	expect(await runsOf('board')).toBe(before + 2);
});

test('a viewer whose page turns personal mid-session (a cookie appears) is answered as itself from its next ask', async () => {
	const stamp = (await stampOf('/board'))!;
	await post('/api/write');
	await settle();
	const version = await currentVersion();
	const anonymous = await ask('/board', {}, stamp.held, version);
	expect(anonymous.body).toContain('guest');
	const held = { ...stamp.held, ...(JSON.parse(anonymous.body) as { held: Record<string, string> }).held };
	// Signed in now: the same page, the same version and the same digests.
	const signedIn = await ask('/board', { cookie: 'user=carol' }, held, version);
	expect(signedIn.status).toBe(200);
	expect(signedIn.body).toContain('carol');
	expect(signedIn.headers.get('cache-control')).toBe('private, no-store');
});

test('a public page’s ask holding every current answer is answered with nothing, which a shared cache may keep too', async () => {
	await post('/api/write');
	await settle();
	const version = await currentVersion();
	const first = await ask('/board', {}, {}, version);
	const held = (JSON.parse(first.body) as { held: Record<string, string> }).held;
	const unchanged = await ask('/board', {}, held, version);
	expect(unchanged.status).toBe(200);
	expect(unchanged.body).toBe('{}');
	expect(unchanged.headers.get('cache-control')).toBe('public, s-maxage=60');
});

test('a write starts one new run for the next version, never the answers kept for the last one', async () => {
	const stamp = (await stampOf('/board'))!;
	const version = await currentVersion();
	const before = (await ask('/board', {}, stamp.held, version)).body;
	await post('/api/write');
	await settle();
	const next = await currentVersion();
	expect(next).not.toBe(version);
	const runs = await runsOf('board');
	const after = await Promise.all(Array.from({ length: 50 }, () => ask('/board', {}, stamp.held, next)));
	expect(await runsOf('board')).toBe(runs + 1);
	expect(after[0]!.body).not.toBe(before);
	// Even an ask naming the old version runs again here: this server has signalled a change since.
	await ask('/board', {}, stamp.held, version);
	expect(await runsOf('board')).toBe(runs + 2);
});

test('a value that settles after the head is stamped at the document’s end, so a copy of the page asks for nothing it shows', async () => {
	const html = await (await fetch(`${built!.origin}/slow`)).text();
	const head = (await stampOf('/slow'))!;
	const closing = new RegExp(`<script>self\\.${CHANGES_LATE_PROPERTY}\\?\\.\\((.*?)\\);document\\.currentScript\\.remove\\(\\)</script>`).exec(html);
	const late = JSON.parse(closing![1]!) as ChangesStamp;
	expect(Object.keys(head.held)).toHaveLength(0);
	expect(late.page).toBe('/slow');
	expect(late.v).toBe(head.v);
	expect(Object.keys(late.held)).toHaveLength(1);
	expect(closing!.index).toBeGreaterThan(html.indexOf('data-board'));
	// A write that changes nothing the page shows moves the version; the page asks, and nothing comes back.
	await post('/api/touch');
	await settle();
	const version = await currentVersion();
	expect(version).not.toBe(head.v);
	const asked = await ask('/slow', {}, { ...head.held, ...late.held }, version);
	expect(asked.status).toBe(200);
	expect(asked.body).toBe('{}');
	expect((await ask('/slow', {}, head.held, version)).body).toContain('guest');
});

test('a page that does not say public, or that reads the visitor, runs once per ask', async () => {
	const version = await currentVersion();
	for (const page of ['plain', 'greeting']) {
		const before = await runsOf(page);
		const asks = await Promise.all(Array.from({ length: 20 }, () => ask(`/${page}`, {}, {}, version)));
		expect(await runsOf(page)).toBe(before + 20);
		for (const asked of asks) expect(asked.headers.get('cache-control')).toBe('private, no-store');
	}
});

test('a page that shows no loaded value carries no changes tag and no opener', async () => {
	const html = await (await fetch(`${built!.origin}/`)).text();
	expect(html).not.toContain(CHANGES_META_NAME);
	expect(html).not.toContain(CHANGES_PATH);
	expect(html).not.toContain(ANSWERS_PATH_PREFIX);
});

test('a page whose ask is now refused stays as it is and stops following: no update becomes a document load', async () => {
	const browser = await launchBrowser(chromium);
	try {
		const context = await browser.newContext();
		await context.addCookies([{ name: 'role', value: 'admin', url: built!.origin }]);
		const page = await context.newPage();
		const following = page.waitForRequest((sent) => sent.url().includes(CHANGES_PATH));
		await page.goto(`${built!.origin}/admin`);
		await page.locator('[data-total]').waitFor();
		await following;
		await page.evaluate(() => ((window as { stayed?: boolean }).stayed = true));
		const documents: string[] = [];
		page.on('request', (sent) => {
			if (sent.isNavigationRequest()) documents.push(sent.url());
		});
		await context.clearCookies();
		const refused = page.waitForResponse((answer) => answer.url().includes(ANSWERS_PATH_PREFIX));
		await post('/api/write', { 'sec-fetch-site': 'same-origin' });
		expect((await refused).status()).toBe(302);
		const asks: string[] = [];
		page.on('request', (sent) => {
			if (sent.url().includes(ANSWERS_PATH_PREFIX) || sent.url().includes(CHANGES_PATH)) asks.push(sent.url());
		});
		await post('/api/write', { 'sec-fetch-site': 'same-origin' });
		await settle();
		await page.waitForTimeout(500);
		expect(documents).toEqual([]);
		expect(asks).toEqual([]);
		expect(new URL(page.url()).pathname).toBe('/admin');
		expect(await page.evaluate(() => (window as { stayed?: boolean }).stayed)).toBe(true);
		await expect(page.locator('[data-total]').count()).resolves.toBe(1);
	} finally {
		await browser.close();
	}
});

test('a link back to a page this tab showed swaps in the kept copy at once and asks only whether its values changed', async () => {
	const browser = await launchBrowser(chromium);
	try {
		const page = await (await browser.newContext()).newPage();
		const follow = async (href: string) => {
			await page.evaluate((to) => {
				const link = document.createElement('a');
				link.href = to;
				link.textContent = to;
				document.querySelector('main')!.append(link);
				link.click();
			}, href);
			await page.waitForURL((url) => url.pathname === href);
		};
		await page.goto(`${built!.origin}/`);
		await follow('/board');
		const shown = await page.locator('[data-board]').innerText();
		await follow('/');
		await settle();
		const fetched: string[] = [];
		page.on('request', (sent) => {
			const path = new URL(sent.url()).pathname;
			if (path.startsWith('/_markless/fragment') || path.startsWith(ANSWERS_PATH_PREFIX)) fetched.push(path);
		});
		await follow('/board');
		await expect(page.locator('[data-board]').innerText()).resolves.toBe(shown);
		await settle();
		expect(fetched).toEqual([]);
		await follow('/');
		await post('/api/write', { 'sec-fetch-site': 'same-origin' });
		await settle();
		await follow('/board');
		await expect.poll(() => page.locator('[data-board]').innerText()).not.toBe(shown);
		expect(fetched.filter((path) => path.startsWith('/_markless/fragment/board'))).toEqual([]);
		expect(fetched.filter((path) => path.startsWith(ANSWERS_PATH_PREFIX))).toHaveLength(1);
	} finally {
		await browser.close();
	}
});

test('a page still streaming when it hears a change asks for its values only once its stream has ended', async () => {
	const browser = await launchBrowser(chromium);
	try {
		const page = await (await browser.newContext()).newPage();
		// Another server instance's version, as a Worker isolate other than the one that rendered the page sends it.
		await page.route(`**${CHANGES_PATH}?*`, (route) =>
			route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: 'data: {"v":"0badbeef"}\n\n' }),
		);
		const asked: number[] = [];
		page.on('request', (sent) => {
			if (sent.url().includes(ANSWERS_PATH_PREFIX)) asked.push(Date.now());
		});
		let parsed = 0;
		page.on('domcontentloaded', () => (parsed = Date.now()));
		await page.goto(`${built!.origin}/long`, { waitUntil: 'commit' });
		await page.locator('[data-board]').waitFor();
		await expect.poll(() => asked.length).toBeGreaterThan(0);
		expect(parsed).toBeGreaterThan(0);
		expect(asked[0]!).toBeGreaterThanOrEqual(parsed);
	} finally {
		await browser.close();
	}
});
