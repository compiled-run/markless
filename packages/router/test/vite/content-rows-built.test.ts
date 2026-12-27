import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// In the built app, a component inside a list row's component draws what a shared value allows and answers its own press.

vi.setConfig({ testTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let origin = '';
let browser: Browser;
let close: (() => Promise<void>) | undefined;

beforeAll(async () => {
	const root = await mkdtemp(join(tmpdir(), 'markless-content-rows-'));
	await cp(resolve(import.meta.dirname, '../fixtures/content-rows-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(join(packagesRoot, 'headless/components'), join(root, 'node_modules/@markless/ui'), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	await buildFixture({ root });
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	origin = server.origin;
	browser = await launchBrowser(chromium);
	close = async () => {
		await browser.close();
		server.close();
		await rm(root, { recursive: true, force: true });
	};
}, 240_000);

afterAll(async () => {
	await close?.();
});

const steps = {
	'a value that comes after the rows': async (page: Page) => {
		await page.locator('[data-more]').click();
		await expect.poll(() => page.locator('[data-for]').count()).toBe(3);
		await page.locator('[data-allow]').click();
	},
	'a value written with the rows': (page: Page) => page.locator('[data-all]').click(),
};

for (const path of ['/content', '/nested'])
	for (const [name, show] of Object.entries(steps))
		test(`${path}: ${name}`, async () => {
			const page = await browser.newPage();
			const errors: string[] = [];
			page.on('pageerror', (error) => errors.push(String(error)));
			await page.goto(`${origin}${path}`);
			await show(page);
			await expect.poll(() => page.locator('[data-sign]').count()).toBe(6);
			for (const id of ['top', 'one', 'two']) {
				const isOpen = page.locator(`[data-for="${id}"]`);
				await page.locator(`[data-open="${id}"]`).click();
				await expect.poll(() => isOpen.getAttribute('data-is-open')).toBe('true');
				await page.locator(`[data-sign="${id} heart"]`).click();
				await expect.poll(() => page.locator('[data-picked]').textContent()).toBe(`${id} heart`);
				await expect.poll(() => isOpen.getAttribute('data-is-open')).toBe('false');
			}
			await page.locator('[data-event]').click();
			await expect.poll(() => page.locator('[data-picked]').textContent()).toBe('event x');
			expect(errors).toEqual([]);
			await page.close();
		});

// The rows are first drawn from the thread the page is leaving, and the answer replaces them while they are being wired.
for (const wait of [-1, 0, 4, 30])
	test(`a thread shown again shows its own rows, its answer after ${wait} ms`, async () => {
		const page = await browser.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(String(error)));
		await page.goto(`${origin}/swap`);
		await expect.poll(() => page.locator('[data-said]').allTextContents()).toEqual(['a1', 'a2']);
		for (const id of ['b', 'a', 'b']) {
			await page.locator(`[data-wait="${wait}"]`).click();
			await expect.poll(() => page.locator('h1').textContent()).toBe(id);
			await expect.poll(() => page.locator('[data-said]').allTextContents()).toEqual([`${id}1`, `${id}2`]);
			await page.locator(`[data-answer="${id}2"]`).click();
			await expect.poll(() => page.locator(`[data-answered="${id}2"]`).textContent()).toBe(`${id}2`);
		}
		expect(errors).toEqual([]);
		await page.close();
	});

test('threads switched faster than their rows are wired end on the last one', async () => {
	const page = await browser.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	await page.goto(`${origin}/swap`);
	await expect.poll(() => page.locator('[data-said]').allTextContents()).toEqual(['a1', 'a2']);
	for (const gap of [0, 0, 1, 2, 4]) {
		await page.evaluate(async (gap) => {
			for (let n = 0; n < 3; n++) {
				document.querySelector<HTMLButtonElement>('[data-wait="-1"]')!.click();
				await new Promise((done) => setTimeout(done, gap));
			}
		}, gap);
		await page.waitForTimeout(150);
		const id = await page.locator('h1').textContent();
		expect({ gap, rows: await page.locator('[data-said]').allTextContents() }).toEqual({ gap, rows: [`${id}1`, `${id}2`] });
	}
	expect(errors).toEqual([]);
	await page.close();
});
