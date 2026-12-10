import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, expect, test } from 'vitest';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A handler that calls a function straight off an awaited import() of another component file builds and runs.
// Expected to fail until the owner decides whether a .tsrx file's plain exports are real exports.

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let close: (() => Promise<void> | void) | undefined;
let browser: Browser | undefined;

afterAll(async () => {
	await browser?.close();
	await close?.();
	if (root) await rm(root, { recursive: true, force: true });
});

test.fails(
	'the production build succeeds and a press runs the function read off the awaited import()',
	async () => {
		root = await mkdtemp(join(tmpdir(), 'markless-inline-import-'));
		await cp(resolve(import.meta.dirname, '../fixtures/inline-import-app'), root, {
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
		close = () => server.close();
		browser = await launchBrowser(chromium);
		const page = await browser.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(String(error)));
		await page.goto(server.origin, { waitUntil: 'networkidle' });
		await page.locator('[data-load]').click();
		await expect
			.poll(() => errors.length || page.locator('[data-text]').textContent())
			.toBe('card ready');
		expect(errors).toEqual([]);
		await page.close();
	},
	240_000,
);
