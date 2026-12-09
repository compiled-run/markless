import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// How many times a flip of a prerendered page's @if arms renders the owner in the browser.

vi.setConfig({ testTimeout: 30_000, hookTimeout: 240_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const pages = ['/stateful', '/known'];

let root = '';
let server: BuiltServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-arm-flip-renders-'));
	await cp(resolve(import.meta.dirname, '../fixtures/arm-flip-renders-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await buildFixture({
		root,
		nitro: { routeRules: Object.fromEntries(pages.map((path) => [path, { prerender: true }])) },
	});
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	browser = await launchBrowser(chromium);
});

afterAll(async () => {
	await server?.close();
	await browser?.close();
	if (root) await rm(root, { recursive: true, force: true });
}, 60_000);

async function visit(path: string, run: (page: Page) => Promise<void>) {
	const context = await browser!.newContext({ baseURL: server!.origin });
	try {
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		expect((await page.goto(path))?.status()).toBe(200);
		await page.waitForLoadState('networkidle');
		await run(page);
		expect(errors).toEqual([]);
	} finally {
		await context.close();
	}
}

const ownerRenders = (page: Page) =>
	page.evaluate(() => (globalThis as { ownerRenders?: number }).ownerRenders ?? 0);

// The renders one press causes, read once the DOM shows what the press asked for.
async function rendersFor(page: Page, press: () => Promise<void>, shown: () => Promise<unknown>) {
	const before = await ownerRenders(page);
	await press();
	await expect.poll(shown).toBe(true);
	await page.waitForLoadState('networkidle');
	return (await ownerRenders(page)) - before;
}

const counters = (page: Page) => page.locator('[data-counter]').allTextContents();

test('closing arms that hold a component that has to run renders the owner no times', async () => {
	await visit('/stateful', async (page) => {
		expect(await counters(page)).toEqual(['left-0', 'middle-0', 'right-0']);
		const renders = await rendersFor(
			page,
			() => page.locator('[data-flip]').click(),
			async () => (await page.locator('section').count()) === 0,
		);
		expect(renders).toBe(0);
		await page.locator('[data-flip]').click();
		await expect.poll(() => counters(page)).toEqual(['left-0', 'middle-0', 'right-0']);
		await page.locator('[data-counter="middle"]').click();
		await expect.poll(() => counters(page)).toEqual(['left-0', 'middle-1', 'right-0']);
	});
});

test('three arms that open in one press share one render of their owner', async () => {
	await visit('/stateful', async (page) => {
		await page.locator('[data-counter="left"]').click();
		await expect.poll(() => counters(page)).toEqual(['left-1', 'middle-0', 'right-0']);
		await page.locator('[data-flip]').click();
		await expect.poll(() => page.locator('section').count()).toBe(0);
		const renders = await rendersFor(
			page,
			() => page.locator('[data-flip]').click(),
			async () => (await counters(page)).length === 3,
		);
		expect(renders).toBe(1);
		expect(await counters(page)).toEqual(['left-0', 'middle-0', 'right-0']);
		for (const label of ['left', 'middle', 'right']) {
			await page.locator(`[data-counter="${label}"]`).click();
			await page.locator(`[data-counter="${label}"]`).click();
		}
		await expect.poll(() => counters(page)).toEqual(['left-2', 'middle-2', 'right-2']);
	});
});

test('an arm of markup and a component given a build-time constant flips both ways with no render', async () => {
	await visit('/known', async (page) => {
		const arm = page.locator('[data-arm]');
		const served = await arm.evaluate((element) => element.outerHTML);
		const closing = await rendersFor(
			page,
			() => page.locator('[data-flip]').click(),
			async () => (await arm.count()) === 0,
		);
		expect(closing).toBe(0);
		const opening = await rendersFor(
			page,
			() => page.locator('[data-flip]').click(),
			async () => (await arm.count()) === 1,
		);
		expect(opening).toBe(0);
		expect(await arm.evaluate((element) => element.outerHTML)).toBe(served);
	});
});
