import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev } from '../support/fixture-dev.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';

vi.setConfig({ testTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let browser: Browser | undefined;
let server: BuiltServer | undefined;

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-save-from-arrow-')));
	await cp(resolve(import.meta.dirname, '../fixtures/save-from-arrow-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	await buildFixture({ root });
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	browser = await launchBrowser(chromium);
}, 240_000);

afterAll(async () => {
	await browser?.close();
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

async function open(url: string) {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(url);
	await page.waitForLoadState('networkidle');
	return { page, errors };
}

const visits = async (page: Page) => Number(await page.locator('[data-visits]').textContent());

const press = (page: Page, name: string) =>
	name === 'key'
		? page.locator('[data-key]').press('Enter')
		: page.locator(`[data-press="${name}"]`).click();

async function twoSavesShow(url: string, name: string) {
	const { page, errors } = await open(url);
	const before = await visits(page);
	for (const saves of [1, 2]) {
		await press(page, name);
		await expect.poll(() => visits(page), { timeout: 5000 }).toBe(before + saves);
	}
	expect(errors).toEqual([]);
	await page.close();
}

const PRESSES = {
	'/own': ['arrow', 'direct', 'block', 'void', 'module', 'inline', 'alias', 'awaited', 'soon', 'writes', 'child', 'handed', 'called', 'submit', 'in-place', 'change', 'key', 'row-a', 'row-b'],
	'/beside': ['arrow', 'direct', 'child', 'handed', 'called', 'row-a', 'row-b'],
	'/framed': ['arrow', 'child'],
};

for (const [path, names] of Object.entries(PRESSES))
	test.each(names)(`${path}: the first and second save from %s each show`, (name) =>
		twoSavesShow(server!.origin + path, name),
	);

test('a save while the only loaded value is in a closed @if shows once it opens, and a save after that shows too', async () => {
	const { page, errors } = await open(`${server!.origin}/closed`);
	const saved = page.waitForResponse((response) => response.request().method() === 'POST');
	await press(page, 'arrow');
	const count = Number(await (await saved).text());
	await page.locator('[data-open]').click();
	await expect.poll(() => page.locator('[data-visits]').allTextContents()).toEqual([String(count)]);
	await press(page, 'arrow');
	await expect.poll(() => visits(page)).toBe(count + 1);
	expect(errors).toEqual([]);
	await page.close();
});

test('the development server shows the first and second save too', async () => {
	const dev = await startFixtureDev(root);
	try {
		// The first load compiles the page, which can reload it.
		await (await open(`${dev.origin}/own`)).page.close();
		for (const [path, names] of Object.entries({ '/own': ['arrow', 'key'], '/beside': ['child'] }))
			for (const name of names) await twoSavesShow(dev.origin + path, name);
	} finally {
		await dev.close();
	}
});
