import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// An attribute set from a constant the component declares, inside an @if over async values, builds and survives a flip.

vi.setConfig({ testTimeout: 30_000, hookTimeout: 180_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let server: BuiltServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-arm-constant-'));
	await cp(resolve(import.meta.dirname, '../fixtures/arm-constant-app'), root, {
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

test('the constant class shows when the page renders and again after the @if closes and opens', async () => {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(`${server!.origin}/`);
	expect(await page.getAttribute('[data-new]', 'class')).toBe('block rounded-l-full py-2');
	await page.click('[data-toggle]');
	await expect.poll(() => page.locator('[data-new]').count()).toBe(0);
	await page.click('[data-toggle]');
	await page.waitForSelector('[data-new]');
	expect(await page.getAttribute('[data-new]', 'class')).toBe('block rounded-l-full py-2');
	expect(await page.getAttribute('[data-new]', 'title')).toBe('block rounded-l-full');
	expect(errors).toEqual([]);
	await page.close();
});
