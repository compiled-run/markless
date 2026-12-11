import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page, type Route } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { MARKLESS_DEV_WARM_PATH } from '@markless/web/fns/dev-warm';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

// A dev server preloads the code a press needs while the page sits idle, so the first press does not wait on it,
// and runs none of it before the press, as a production build's modulepreload links do.

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const SYMBOL_FILES = ['pages/index', 'src/score', 'src/meter', 'src/badge', 'src/hint'];
const roots: string[] = [];
const servers: FixtureDevServer[] = [];
let manyReaders: FixtureDevServer;
let idlePreload: FixtureDevServer;
let browser: Browser | undefined;

async function startFixture(name: string): Promise<FixtureDevServer> {
	const root = await realpath(await mkdtemp(join(tmpdir(), `markless-${name}-`)));
	roots.push(root);
	await cp(resolve(import.meta.dirname, '../fixtures', name), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	const server = await startFixtureDev(root);
	servers.push(server);
	return server;
}

beforeAll(async () => {
	[manyReaders, idlePreload] = await Promise.all([
		startFixture('many-readers-app'),
		startFixture('idle-preload-app'),
	]);
	browser = await launchBrowser(chromium);
});

afterAll(async () => {
	await browser?.close();
	await Promise.all(servers.map((server) => server.close()));
	await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
});

// The source file a symbol module was compiled from, when the URL is one.
function symbolFile(url: string): string | undefined {
	const id = decodeURIComponent(new URL(url).pathname);
	if (!id.includes('virtual:markless:symbol:')) return undefined;
	return SYMBOL_FILES.find((file) => id.includes(`/${file}.tsrx:`));
}

// Resolves once the warm-up has answered and every module it preloads has arrived.
async function warmedUp(page: Page, origin: string, path = '/'): Promise<void> {
	const warmed = page.waitForResponse(
		(response) => new URL(response.url()).pathname === MARKLESS_DEV_WARM_PATH,
	);
	await page.goto(`${origin}${path}`);
	await warmed;
	await page.waitForFunction(() => {
		const loaded = new Set(performance.getEntriesByType('resource').map((entry) => entry.name));
		const preloads = [...document.querySelectorAll<HTMLLinkElement>('link[rel=modulepreload]')];
		return preloads.length > 0 && preloads.every((link) => loaded.has(link.href));
	});
}

function recordRequests(page: Page): string[] {
	const asked: string[] = [];
	void page.route('**', async (route) => {
		asked.push(route.request().url());
		await route.continue();
	});
	return asked;
}

test('an idle page asks for its press handler and readers before any press, and a press shares those loads', async () => {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	const held: Route[] = [];
	const asked: string[] = [];
	await page.route(
		(url) => symbolFile(url.href) !== undefined,
		(route) => {
			asked.push(symbolFile(route.request().url())!);
			held.push(route);
		},
	);
	try {
		await page.goto(`${manyReaders.origin}/`);
		await expect
			.poll(() => [...asked].sort(), { timeout: 15_000 })
			.toEqual([...SYMBOL_FILES].sort());
		expect(await page.textContent('[data-score]')).toBe('0');
		await page.click('[data-add]');
	} finally {
		await page.unroute('**');
		for (const route of held.splice(0)) await route.continue();
	}
	await page.waitForFunction(() => document.querySelector('[data-score]')?.textContent === '1');
	expect(asked.sort()).toEqual([...SYMBOL_FILES].sort());
	expect(errors).toEqual([]);
	await page.close();
});

test('once the idle page has loaded what it asked for, a press asks the server for nothing', async () => {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await warmedUp(page, manyReaders.origin);
	const asked = recordRequests(page);
	await page.click('[data-add]');
	await page.waitForFunction(() => document.querySelector('[data-score]')?.textContent === '1');
	expect(asked).toEqual([]);
	expect(errors).toEqual([]);
	await page.close();
});

test('a module the press handler imports is preloaded at idle but runs only when the press does', async () => {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await warmedUp(page, idlePreload.origin);
	const ran = () =>
		page.evaluate(() => document.documentElement.hasAttribute('data-greeting-module-ran'));
	expect(await ran()).toBe(false);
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
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await warmedUp(page, idlePreload.origin, '/buttons');
	const asked = recordRequests(page);
	await page.click('[data-b9]');
	await page.waitForFunction(() => document.querySelector('[data-out-9]')?.textContent === '1');
	expect(asked).toEqual([]);
	expect(errors).toEqual([]);
	await page.close();
});
