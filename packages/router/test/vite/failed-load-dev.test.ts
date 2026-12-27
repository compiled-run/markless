import { rm } from 'node:fs/promises';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { copyFailedLoadApp, FAILED_LOAD_PAGES, loggedFailure } from '../support/failed-load.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

// A value whose load throws on the dev server, with and without @catch.

vi.setConfig({ testTimeout: 30_000, hookTimeout: 120_000 });

const OVERLAY = 'markless-dev-error-overlay';
let browser: Browser | undefined;
let root = '';
let server: FixtureDevServer | undefined;

beforeAll(async () => {
	browser = await launchBrowser(chromium);
	root = await copyFailedLoadApp();
	server = await startFixtureDev(root);
});
afterAll(async () => {
	await browser?.close();
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

async function open(path: string): Promise<Page> {
	const page = await browser!.newPage();
	page.setDefaultTimeout(5_000);
	await page.goto(`${server!.origin}${path}`);
	return page;
}

test.each(FAILED_LOAD_PAGES)('/%s writes its failure to the log once, with the file and line', async (page) => {
	await (await fetch(`${server!.origin}/${page}?from=mail`)).text();
	expect((await loggedFailure(server!.output, page)).slice(0, 6).join('\n')).toContain('lib/orders.ts:3:');
});

test('a failure before the page was sent answers with the error page, with the file and line', async () => {
	const page = await open('/uncaught');
	expect(await page.locator('h1').first().innerText()).toBe('The orders are gone (uncaught).');
	expect(await page.locator('a.location').first().innerText()).toContain('lib/orders.ts:3:8');
	await page.close();
});

test('a failure after the page was sent shows over it', async () => {
	const page = await open('/uncaught-late');
	await expect
		.poll(() => page.locator(`${OVERLAY} h1`).innerText())
		.toBe('The orders are gone (uncaught-late).');
	expect(await page.locator(`${OVERLAY} a.location`).innerText()).toContain('lib/orders.ts:3:8');
	await page.close();
});

test.each([
	['Uncaught', 'uncaught'],
	['Uncaught late', 'uncaught-late'],
])('the link %s shows the error too', async (link, path) => {
	const page = await open('/');
	await page.waitForLoadState('networkidle');
	await page.getByText(link, { exact: true }).click();
	await expect
		.poll(() => page.locator(`h1:has-text("The orders are gone (${path}).")`).count())
		.toBeGreaterThan(0);
	await page.close();
});

test.each(['caught', 'caught-late'])('/%s shows @catch and no error page', async (path) => {
	const page = await open(`/${path}`);
	await expect.poll(() => page.locator('#failed').innerText()).toBe('Try later');
	await page.waitForLoadState('networkidle');
	expect(await page.locator(OVERLAY).count()).toBe(0);
	await page.close();
});
