import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page, type Route } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { RESUME_MODULE_ATTRIBUTE } from '@markless/web/fns/container-region';
import {
	MARKLESS_DEV_PRELOAD_EVENT,
	MARKLESS_DEV_PRELOAD_PATH,
	PLAN_PENDING,
} from '@markless/web/fns/dev-preload';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

// A dev server preloads at idle what the page's production build would preload, so the first press does not wait
// on it, and runs none of it before the press, as a production build's modulepreload links do.

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const SYMBOL_FILES = ['pages/index', 'src/score', 'src/meter', 'src/badge', 'src/hint'];
const roots: string[] = [];
const servers: FixtureDevServer[] = [];
let manyReaders: FixtureDevServer;
let idlePreload: FixtureDevServer;
let edited: { server: FixtureDevServer; root: string };
let browser: Browser | undefined;

async function copyFixture(name: string): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), `markless-${name}-`)));
	roots.push(root);
	await cp(resolve(import.meta.dirname, '../fixtures', name), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	return root;
}

async function startFixture(name: string, watch = false) {
	const root = await copyFixture(name);
	const server = await startFixtureDev(root, { watch });
	servers.push(server);
	return { server, root };
}

beforeAll(async () => {
	let readers: { server: FixtureDevServer };
	let idle: { server: FixtureDevServer };
	[readers, idle, edited] = await Promise.all([
		startFixture('many-readers-app'),
		startFixture('idle-preload-app'),
		startFixture('many-readers-app', true),
	]);
	manyReaders = readers.server;
	idlePreload = idle.server;
	browser = await launchBrowser(chromium);
});

afterAll(async () => {
	await browser?.close();
	await Promise.all(servers.map((server) => server.close()));
	await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
});


// The source file a symbol module was compiled from, when the URL is one.
function symbolFile(url: string): string | undefined {
	const id = decodeURIComponent(new URL(url, 'http://localhost').pathname);
	if (!id.includes('virtual:markless:symbol:')) return undefined;
	return SYMBOL_FILES.find((file) => id.includes(`/${file}.tsrx:`));
}

async function newPage(): Promise<{ page: Page; errors: string[] }> {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.addInitScript(() => performance.setResourceTimingBufferSize(10_000));
	return { page, errors };
}

// The page's plan, read over plain HTTP: the server works out one plan per page, whoever asks for it.
async function planOf(page: Page): Promise<string[]> {
	await page.waitForLoadState('domcontentloaded');
	const entry = await page.getAttribute(`script[${RESUME_MODULE_ATTRIBUTE}]`, RESUME_MODULE_ATTRIBUTE);
	const endpoint = new URL(MARKLESS_DEV_PRELOAD_PATH, page.url());
	endpoint.search = new URLSearchParams({ entry: new URL(entry!, page.url()).href, page: page.url() }).toString();
	for (;;) {
		const response = await fetch(endpoint);
		if (response.status !== PLAN_PENDING) return (await response.json()) as string[];
		await new Promise((resume) => setTimeout(resume, 100));
	}
}

// Resolves with the plan once every module it names has arrived in the page.
async function warmedUp(page: Page, origin: string, path = '/'): Promise<string[]> {
	await page.goto(`${origin}${path}`);
	return allArrived(page, await planOf(page));
}

async function allArrived(page: Page, urls: string[]): Promise<string[]> {
	await page.waitForFunction((hrefs) => {
		const loaded = new Set(performance.getEntriesByType('resource').map((entry) => entry.name));
		return hrefs.every((href) => loaded.has(new URL(href, location.href).href));
	}, urls);
	return urls;
}

function recordRequests(page: Page): string[] {
	const asked: string[] = [];
	page.on('request', (request) => asked.push(request.url()));
	return asked;
}

test('an idle page preloads its press handler and the module of every reader the press writes to', async () => {
	const { page, errors } = await newPage();
	const urls = await warmedUp(page, manyReaders.origin);
	expect(new Set(urls.flatMap((url) => symbolFile(url) ?? []))).toEqual(new Set(SYMBOL_FILES));
	expect(await page.textContent('[data-score]')).toBe('0');
	expect(errors).toEqual([]);
	await page.close();
});

test('once the idle page has loaded what it asked for, a press asks the server for nothing', async () => {
	const { page, errors } = await newPage();
	await warmedUp(page, manyReaders.origin);
	const asked = recordRequests(page);
	await page.click('[data-add]');
	await page.waitForFunction(() => document.querySelector('[data-score]')?.textContent === '1');
	expect(asked).toEqual([]);
	expect(errors).toEqual([]);
	await page.close();
});

// The fixture keeps its controls off the corner a fresh page's pointer rests on: a hovered control wakes its handler.
test('a module the press handler imports is preloaded at idle but runs only when the press does', async () => {
	const { page, errors } = await newPage();
	// What reached the page before the module ran, so a failure says what woke it.
	await page.addInitScript(() => {
		const seen: string[] = [];
		(window as unknown as { seen: string[] }).seen = seen;
		for (const type of ['pointerover', 'mouseover', 'focusin', 'pointerdown', 'keydown', 'click'])
			addEventListener(type, (event) => seen.push(`${type}${event.isTrusted ? '' : ' (untrusted)'} on ${(event.target as Element).tagName}`), true);
		new MutationObserver(() => {
			if (document.documentElement.hasAttribute('data-greeting-module-ran'))
				seen.push(`ran after ${performance.getEntriesByType('resource').slice(-3).map((entry) => entry.name.slice(-90)).join(' | ')}`);
		}).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-greeting-module-ran'] });
	});
	await warmedUp(page, idlePreload.origin);
	const ran = () =>
		page.evaluate(() => document.documentElement.hasAttribute('data-greeting-module-ran'));
	const seen = () => page.evaluate(() => (window as unknown as { seen: string[] }).seen.join('\n'));
	expect(await ran(), await seen()).toBe(false);
	const asked = recordRequests(page);
	await page.click('[data-press]');
	await page.waitForFunction(
		() => document.querySelector('[data-message]')?.textContent === 'pressed 1',
	);
	expect(await ran()).toBe(true);
	expect(asked).toEqual([]);
	expect(errors).toEqual([]);
	await page.close();
});

test('handlers a page loads through its symbol resolver are preloaded too', async () => {
	const { page, errors } = await newPage();
	await warmedUp(page, idlePreload.origin, '/buttons');
	const asked = recordRequests(page);
	await page.click('[data-b9]');
	await page.waitForFunction(() => document.querySelector('[data-out-9]')?.textContent === '1');
	expect(asked).toEqual([]);
	expect(errors).toEqual([]);
	await page.close();
});

test('a press before the plan arrives does not wait for it, and the page asks for the plan again once the press is done', async () => {
	const { page, errors } = await newPage();
	const failed: string[] = [];
	page.on('requestfailed', (request) => failed.push(request.url()));
	const heldAsks: Array<string | Buffer> = [];
	let holding = true;
	let asked!: () => void;
	const firstAsk = new Promise<void>((resolve) => (asked = resolve));
	await page.routeWebSocket(/./, (socket) => {
		const server = socket.connectToServer();
		socket.onMessage((message) => {
			if (holding && String(message).includes(MARKLESS_DEV_PRELOAD_EVENT)) {
				heldAsks.push(message);
				asked();
			} else server.send(message);
		});
		server.onMessage((message) => socket.send(message));
	});
	await page.goto(`${manyReaders.origin}/`);
	await firstAsk;
	await page.click('[data-add]');
	await page.waitForFunction(() => document.querySelector('[data-score]')?.textContent === '1');
	holding = false;
	await allArrived(page, await planOf(page));
	expect(failed).toEqual([]);
	expect(errors).toEqual([]);
	await page.close();
});

test('the page keeps six preloads in flight at most, so a first press waits on no more than those', async () => {
	const first = await newPage();
	await first.page.goto(`${manyReaders.origin}/`);
	const planned = new Set((await planOf(first.page)).map((href) => new URL(href, manyReaders.origin).href));
	await first.page.close();
	const { page, errors } = await newPage();
	await page.addInitScript(() => {
		const tracked = new WeakSet<Element>();
		let pending = 0;
		const scope = window as unknown as { maxPending: number };
		scope.maxPending = 0;
		const settle = (event: Event) => {
			if (tracked.has(event.target as Element)) pending--;
		};
		document.addEventListener('load', settle, true);
		document.addEventListener('error', settle, true);
		new MutationObserver((records) => {
			for (const node of records.flatMap((record) => [...record.addedNodes]))
				if (node instanceof HTMLLinkElement && node.rel === 'modulepreload' && document.readyState === 'complete') {
					tracked.add(node);
					scope.maxPending = Math.max(scope.maxPending, ++pending);
				}
		}).observe(document, { childList: true, subtree: true });
	});
	const held: Route[] = [];
	let loaded = false;
	await page.route('**', async (route) => {
		if (loaded && planned.has(route.request().url()) && held.length < 6) held.push(route);
		else await route.continue();
	});
	await page.goto(`${manyReaders.origin}/`);
	loaded = true;
	await expect.poll(() => held.length, { timeout: 30_000 }).toBe(6);
	for (const route of held) await route.continue();
	await allArrived(page, [...planned]);
	expect(await page.evaluate(() => (window as unknown as { maxPending: number }).maxPending)).toBe(6);
	expect(errors).toEqual([]);
	await page.close();
});

test('after an edit the reloaded page preloads the edited module as it now is, and a press still asks for nothing', async () => {
	const { page, errors } = await newPage();
	const before = await warmedUp(page, edited.server.origin);
	const reloaded = page.waitForEvent('framenavigated');
	const scoreFile = join(edited.root, 'src/score.tsrx');
	await writeFile(
		scoreFile,
		(await readFile(scoreFile, 'utf8')).replace('data-score', 'data-score data-edited'),
	);
	await reloaded;
	const after = await allArrived(page, await planOf(page));
	expect(await page.locator('[data-edited]').count()).toBe(1);
	const changed = after.filter((url) => !before.includes(url));
	expect(changed.some((url) => decodeURIComponent(url).includes('src/score.tsrx'))).toBe(true);
	const asked = recordRequests(page);
	await page.click('[data-add]');
	await page.waitForFunction(() => document.querySelector('[data-score]')?.textContent === '1');
	expect(asked).toEqual([]);
	expect(errors).toEqual([]);
	await page.close();
});
