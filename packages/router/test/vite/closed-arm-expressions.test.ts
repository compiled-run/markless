import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// An @if arm over an async value that is null shows its @else; the closed arm's attributes and text never run.

vi.setConfig({ testTimeout: 30_000, hookTimeout: 180_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let server: BuiltServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-closed-arm-'));
	await cp(resolve(import.meta.dirname, '../fixtures/closed-arm-app'), root, { recursive: true });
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

const shapes = ['attr', 'text', 'link', 'else-if'];
for (const shape of shapes)
	for (const timing of ['now', 'late'])
		test(`${shape}, value ${timing === 'now' ? 'ready at render' : 'streamed in'}: the @else shows`, async () => {
			const page = await browser!.newPage();
			const errors: string[] = [];
			page.on('pageerror', (error) => errors.push(error.message));
			const response = await page.goto(`${server!.origin}/${shape}-${timing}`);
			expect(response?.status()).toBe(200);
			await page.waitForSelector('[data-login]', { timeout: 10_000 });
			expect(await page.locator('[data-error]').count()).toBe(0);
			expect(errors).toEqual([]);
			await page.close();
		});

test('signing out in the browser shows Log In, with no error', async () => {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(`${server!.origin}/sign-out`);
	await expect.poll(() => page.textContent('[data-me]')).toBe('kody');
	await page.click('[data-sign-out]');
	await page.waitForSelector('[data-login]', { timeout: 10_000 });
	expect(await page.locator('[data-error]').count()).toBe(0);
	expect(errors).toEqual([]);
	await page.close();
});
