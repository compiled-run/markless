import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { chromium, type Browser, type Page } from '@playwright/test';
import { join, resolve } from 'pathe';
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev } from '../support/fixture-dev.ts';

// Every Markless file of this app ends in .tsui: pages, the document, components and what an MDX page imports.

const packagesRoot = resolve(import.meta.dirname, '../../..');
const cleanups: Array<() => Promise<void> | void> = [];
let browser: Browser;

beforeAll(async () => {
	browser = await launchBrowser(chromium);
});
// Each test stops its own server, so two dev servers never run at once.
afterEach(async () => {
	for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});
afterAll(() => browser?.close());

async function app(): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-tsui-')));
	cleanups.push(() => rm(root, { recursive: true, force: true }));
	await cp(resolve(import.meta.dirname, '../fixtures/tsui-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const [name, folder] of [
		['core', 'core'],
		['router', 'router'],
		['ui', 'headless/components'],
	])
		await symlink(
			join(packagesRoot, folder!),
			join(root, 'node_modules/@markless', name!),
			'dir',
		);
	return root;
}

async function openPage(url: string): Promise<{ readonly page: Page; readonly errors: string[] }> {
	const page = await browser.newPage();
	cleanups.push(() => page.close());
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(url);
	return { page, errors };
}

const press = async (page: Page, label: string) => {
	await page.click('[data-count]');
	await expect
		.poll(() => page.textContent('[data-count]'), { timeout: 20_000 })
		.toBe(`${label}: 1`);
};

test('a build prerenders, serves and routes the app, with its request files beside it', async () => {
	const root = await app();
	await buildFixture({ root, ui: true, nitro: { routeRules: { '/': { prerender: true } } } });

	const home = await readFile(join(root, '.output/public/index.html'), 'utf8');
	expect(home).toContain('<title>Orders app</title>');
	expect(home).toContain('data-page="home"');
	const types = await readFile(join(root, '.output/markless/types/routes.d.ts'), 'utf8');
	expect(types).toContain('/orders/[id]');
	expect(types).toContain('/about');

	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	cleanups.push(() => server.close());
	const order = await fetch(`${server.origin}/orders/9`);
	expect(order.headers.get('x-stamp')).toBe('middleware');
	const html = await order.text();
	expect(html).toContain('Order 9');
	expect(html).toContain('<svg');
	expect(await (await fetch(`${server.origin}/api/search`, { method: 'QUERY' })).json()).toEqual([
		'bolts',
	]);

	const { page, errors } = await openPage(server.origin);
	await press(page, 'bolts');
	expect(
		await page.locator('[data-count]').evaluate((button) => getComputedStyle(button).color),
	).toBe('rgb(1, 2, 3)');
	await page.click('[data-order]');
	await page.waitForSelector('[data-page="order"]');
	expect(new URL(page.url()).pathname).toBe('/orders/7');
	await page.click('[data-packed]');
	await expect.poll(() => page.getAttribute('[data-packed]', 'aria-checked')).toBe('true');
	await page.goto(`${server.origin}/about`);
	await press(page, 'nuts');
	expect(errors).toEqual([]);
}, 180_000);

test('the dev server serves the app and shows an edit without a restart', async () => {
	const root = await app();
	const dev = await startFixtureDev(root);
	cleanups.push(() => dev.close());

	const { page, errors } = await openPage(dev.origin);
	await press(page, 'bolts');
	const about = await openPage(`${dev.origin}/about`);
	await press(about.page, 'nuts');

	const stock = await openPage(`${dev.origin}/#/stock`);
	await expect.poll(() => stock.page.textContent('h1'), { timeout: 20_000 }).toBe('Stock');
	await press(stock.page, 'washers');

	const file = join(root, 'pages/index.tsui');
	await writeFile(
		file,
		(await readFile(file, 'utf8')).replace('<h1>Orders</h1>', '<h1>Open orders</h1>'),
	);
	dev.changed(file);
	await expect.poll(() => page.textContent('h1'), { timeout: 20_000 }).toBe('Open orders');
	await press(page, 'bolts');
	expect([...errors, ...about.errors, ...stock.errors]).toEqual([]);
}, 180_000);

test('in dev, an app without a document file renders a #/ visit in the browser', async () => {
	const root = await app();
	await rm(join(root, 'document.tsui'));
	const dev = await startFixtureDev(root);
	cleanups.push(() => dev.close());

	const { page, errors } = await openPage(`${dev.origin}/#/stock`);
	await expect.poll(() => page.textContent('h1'), { timeout: 20_000 }).toBe('Stock');
	await press(page, 'washers');
	expect(errors).toEqual([]);
}, 180_000);
