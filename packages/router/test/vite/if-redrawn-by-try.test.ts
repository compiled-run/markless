import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// `@if (users.length)` around a list of links follows a search in every direction, as the build now says it will.

vi.setConfig({ testTimeout: 30_000, hookTimeout: 180_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let server: BuiltServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-users-search-'));
	await cp(resolve(import.meta.dirname, '../fixtures/users-search-app'), root, {
		recursive: true,
	});
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await buildFixture({ root });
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

for (const start of ['kod', 'zzzz'])
	test(`from ?search=${start}, results, none and results again show`, async () => {
		const page = await browser!.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.goto(`${server!.origin}/users?search=${start}`);
		for (const [term, shown] of [
			['zzzz', 'none'],
			['kod', 'kody kodi'],
			['zzzz', 'none'],
			['kodi', 'kodi'],
		] as const) {
			await page.fill('[data-search]', term);
			await page.click('[data-go]');
			await page.waitForFunction(
				(expected) =>
					(new URL(location.href).searchParams.get('search') ?? '') === expected,
				term,
			);
			await expect
				.poll(
					async () =>
						(await page.locator('[data-none]').count())
							? 'none'
							: (
									await page
										.locator('main a')
										.evaluateAll((links) =>
											links.map((link) =>
												link.getAttribute('href')!.split('/').pop(),
											),
										)
								).join(' '),
					{ timeout: 10_000 },
				)
				.toBe(shown);
		}
		expect(errors).toEqual([]);
		await page.close();
	});
