import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A component's own button reads that component's own element in the built app, where several of it are on the page.

vi.setConfig({ testTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let origin = '';
let browser: Browser;
let close: (() => Promise<void>) | undefined;

beforeAll(async () => {
	const root = await mkdtemp(join(tmpdir(), 'markless-own-element-'));
	await cp(resolve(import.meta.dirname, '../fixtures/own-element-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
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

for (const [path, where] of [
	['/plain', 'a component placed twice'],
	['/rows', 'a list row, served and added'],
] as const)
	test(`every part reads its own element: ${where}`, async () => {
		const page = await browser.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(String(error)));
		await page.goto(`${origin}${path}`);
		if (path === '/rows') await page.locator('[data-more]').click();
		const parts = page.locator('[data-part]');
		await expect.poll(() => parts.count()).toBe(4);
		const read: string[] = [];
		for (const [buttons, outputs] of [
			[parts, page.locator('output:not([data-called])')],
			[page.getByRole('button', { name: 'Call' }), page.locator('[data-called]')],
		] as const)
			for (let index = 0; index < 4; index += 1) {
				await buttons.nth(index).click();
				await expect.poll(() => outputs.nth(index).textContent()).not.toBe('').catch(() => {});
				read.push((await outputs.nth(index).textContent()) ?? '');
			}
		const own = ['own one text', 'own one notes', 'own two text', 'own two notes'];
		expect({ read, errors }).toEqual({ read: [...own, ...own], errors: [] });
		await page.close();
	});
