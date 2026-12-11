import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Route } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { MARKLESS_DEV_WARM_PATH } from '@markless/web/fns/dev-warm';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

// A dev server loads the code a press needs while the page sits idle, so the first press does not wait on it.

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const SYMBOL_FILES = ['pages/index', 'src/score', 'src/meter', 'src/badge', 'src/hint'];
let root = '';
let server: FixtureDevServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-many-readers-app-')));
	await cp(resolve(import.meta.dirname, '../fixtures/many-readers-app'), root, {
		recursive: true,
	});
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	server = await startFixtureDev(root);
	browser = await launchBrowser(chromium);
});

afterAll(async () => {
	await browser?.close();
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

// The source file a symbol module was compiled from, when the URL is one.
function symbolFile(url: string): string | undefined {
	const id = decodeURIComponent(new URL(url).pathname);
	if (!id.includes('virtual:markless:symbol:')) return undefined;
	return SYMBOL_FILES.find((file) => id.includes(`/${file}.tsrx:`));
}

test('an idle page asks for its press handler and reader before any press, and a press shares those loads', async () => {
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
		await page.goto(`${server!.origin}/`);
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
	const warmed = page.waitForResponse(
		(response) => new URL(response.url()).pathname === MARKLESS_DEV_WARM_PATH,
	);
	await page.goto(`${server!.origin}/`);
	await warmed;
	await page.waitForFunction(() => {
		const loaded = new Set(performance.getEntriesByType('resource').map((entry) => entry.name));
		const preloads = [...document.querySelectorAll<HTMLLinkElement>('link[rel=modulepreload]')];
		const symbols = [...loaded].filter((name) =>
			decodeURIComponent(name).includes('virtual:markless:symbol:'),
		);
		return (
			preloads.length > 0 &&
			preloads.every((link) => loaded.has(link.href)) &&
			symbols.length === 5
		);
	});
	const asked: string[] = [];
	await page.route('**', async (route) => {
		asked.push(route.request().url());
		await route.continue();
	});
	await page.click('[data-add]');
	await page.waitForFunction(() => document.querySelector('[data-score]')?.textContent === '1');
	expect(asked).toEqual([]);
	expect(errors).toEqual([]);
	await page.close();
});
