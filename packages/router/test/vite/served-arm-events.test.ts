import { access, copyFile, cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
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

// One build serves each page as rendered per request and, under a pre- copy, as prerendered at build.
const prerenderedPath = (path: string) => `/pre-${path.slice(1)}`;

let root = '';
let server: BuiltServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-served-arm-events-'));
	await cp(resolve(import.meta.dirname, '../fixtures/served-arm-events-app'), root, {
		recursive: true,
	});
	for (const path of prerendered)
		await copyFile(
			join(root, 'pages', `${path.slice(1)}.tsrx`),
			join(root, 'pages', `${prerenderedPath(path).slice(1)}.tsrx`),
		);
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await buildFixture({
		root,
		nitro: {
			routeRules: Object.fromEntries(
				prerendered.map((path) => [prerenderedPath(path), { prerender: true }]),
			),
		},
	});
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	browser = await launchBrowser(chromium);
});

afterAll(async () => {
	await browser?.close();
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

async function open(path: string): Promise<{ page: Page; errors: string[] }> {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(`${server!.origin}${path}`);
	return { page, errors };
}

async function navigateTo(path: string): Promise<{ page: Page; errors: string[] }> {
	const { page, errors } = await open('/');
	await page.click(`[data-to="${path}"]`);
	await page.waitForFunction((target) => location.pathname === target, path);
	await page.waitForSelector('[data-press]');
	return { page, errors };
}

const ways = {
	'rendered on the server': open,
	prerendered: (path: string) => open(prerenderedPath(path)),
	'rendered in the browser after a link': navigateTo,
};

test('the prerendered pages were written at build', async () => {
	for (const path of prerendered)
		await access(join(root, '.output/public', prerenderedPath(path), 'index.html'));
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
			const shown = new URL(page.url()).pathname;
			await expect.poll(() => page.textContent('[data-press]')).toBe('Are you sure?');
			expect(new URL(page.url()).pathname).toBe(shown);
			await page.click('[data-press]');
			await page.waitForSelector('[data-done]');
			expect(errors).toEqual([]);
			await page.close();
		});
	});
