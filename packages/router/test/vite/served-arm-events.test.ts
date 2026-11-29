import { access, cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A handler inside an @if arm that was already open when the page was rendered runs on its first press.

vi.setConfig({ testTimeout: 30_000, hookTimeout: 240_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const counters = [
	'/async-inline',
	'/async-child',
	'/async-nested',
	'/async-beside-child',
	'/async-streamed',
	'/prop-inline',
	'/prop-child',
	'/shared-inline',
	'/shared-child',
];
const prerendered = [...counters, '/async-confirm'];

type App = { root: string; server: BuiltServer };
const apps: { served?: App; prerendered?: App } = {};
let browser: Browser | undefined;

async function buildApp(prerender: boolean): Promise<App> {
	const root = await mkdtemp(join(tmpdir(), 'markless-served-arm-events-'));
	await cp(resolve(import.meta.dirname, '../fixtures/served-arm-events-app'), root, {
		recursive: true,
	});
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await buildFixture({
		root,
		...(prerender && {
			nitro: {
				routeRules: Object.fromEntries(
					prerendered.map((path) => [path, { prerender: true }]),
				),
			},
		}),
	});
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	return { root, server };
}

beforeAll(async () => {
	apps.served = await buildApp(false);
	apps.prerendered = await buildApp(true);
	browser = await launchBrowser(chromium);
});

afterAll(async () => {
	await browser?.close();
	for (const app of [apps.served, apps.prerendered]) {
		await app?.server.close();
		if (app) await rm(app.root, { recursive: true, force: true });
	}
});

async function open(app: App, path: string): Promise<{ page: Page; errors: string[] }> {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(`${app.server.origin}${path}`);
	return { page, errors };
}

async function navigateTo(app: App, path: string): Promise<{ page: Page; errors: string[] }> {
	const { page, errors } = await open(app, '/');
	await page.click(`[data-to="${path}"]`);
	await page.waitForFunction((target) => location.pathname === target, path);
	await page.waitForSelector('[data-press]');
	return { page, errors };
}

const ways = {
	'rendered on the server': (path: string) => open(apps.served!, path),
	prerendered: (path: string) => open(apps.prerendered!, path),
	'rendered in the browser after a link': (path: string) => navigateTo(apps.served!, path),
};

test('the prerendered pages were written at build', async () => {
	for (const path of prerendered)
		await access(join(apps.prerendered!.root, '.output/public', path, 'index.html'));
});

for (const [way, load] of Object.entries(ways))
	describe(way, () => {
		for (const path of counters)
			test(`${path}: a press in the open @if arm runs its handler`, async () => {
				const { page, errors } = await load(path);
				for (let press = 0; press < 3; press++) await page.click('[data-press]');
				await expect.poll(() => page.textContent('[data-presses]')).toBe('3');
				expect(errors).toEqual([]);
				await page.close();
			});

		test('/async-confirm: the first press asks, the second submits', async () => {
			const { page, errors } = await load('/async-confirm');
			await page.click('[data-press]');
			await expect.poll(() => page.textContent('[data-press]')).toBe('Are you sure?');
			expect(new URL(page.url()).pathname).toBe('/async-confirm');
			await page.click('[data-press]');
			await page.waitForSelector('[data-done]');
			expect(errors).toEqual([]);
			await page.close();
		});
	});
