import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A .tsrx file's plain exports are real exports: a handler reaches them by import() or a static import.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let origin = '';
let close: (() => Promise<void> | void) | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-tsrx-function-'));
	await cp(resolve(import.meta.dirname, '../fixtures/tsrx-function-app'), root, {
		recursive: true,
	});
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		await buildFixture({ root, markless: { experimentalNativePacking: true } });
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	origin = server.origin;
	close = () => server.close();
	browser = await launchBrowser(chromium);
}, 240_000);

afterAll(async () => {
	await browser?.close();
	await close?.();
	if (root) await rm(root, { recursive: true, force: true });
});

test('a press calls the function the imported .tsrx file exports', async () => {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	await page.goto(origin, { waitUntil: 'networkidle' });
	await page.locator('[data-load]').click();
	await expect
		.poll(() => errors.length || page.locator('[data-text]').textContent())
		.toBe('card ready');
	expect(errors).toEqual([]);
	await page.close();
});

test('a handler calls a plain function it imports statically beside the file’s component', async () => {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	await page.goto(`${origin}/static`, { waitUntil: 'networkidle' });
	expect(await page.locator('[data-card-title]').textContent()).toBe('tools');
	await page.locator('[data-label]').click();
	await expect
		.poll(() => errors.length || page.locator('[data-text]').textContent())
		.toBe('TOOLS ready');
	expect(errors).toEqual([]);
	await page.close();
});
