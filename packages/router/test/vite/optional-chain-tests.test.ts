import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// `@if (me?.imageKey)` and `@switch (me?.name)` over an async value build, render and answer 200.

vi.setConfig({ testTimeout: 30_000, hookTimeout: 180_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let server: BuiltServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-optional-chain-'));
	await cp(resolve(import.meta.dirname, '../fixtures/optional-chain-app'), root, {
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

async function open(path: string): Promise<{ page: Page; errors: string[] }> {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	const response = await page.goto(`${server!.origin}${path}`);
	expect(response?.status()).toBe(200);
	return { page, errors };
}

for (const timing of ['now', 'late'])
	for (const shape of ['if', 'switch'])
		test(`${shape} over a value ${timing === 'now' ? 'ready at render' : 'streamed in'}: the arm shows`, async () => {
			const { page, errors } = await open(`/${shape}-${timing}`);
			await page.waitForSelector('[data-press]', { timeout: 10_000 });
			expect(await page.textContent('[data-press]')).toBe('Delete');
			expect(await page.locator('[data-error]').count()).toBe(0);
			expect(errors).toEqual([]);
			await page.close();
		});

for (const timing of ['now', 'late'])
	test(`if over a null value ${timing === 'now' ? 'ready at render' : 'streamed in'}: the @else shows`, async () => {
		const { page, errors } = await open(`/if-null-${timing}`);
		await page.waitForSelector('[data-none]', { timeout: 10_000 });
		expect(await page.locator('[data-error]').count()).toBe(0);
		expect(errors).toEqual([]);
		await page.close();
	});

test('the reported page answers 200 and shows its Delete button', async () => {
	const { page, errors } = await open('/reported');
	await page.waitForSelector('[data-press]', { timeout: 10_000 });
	expect((await page.textContent('[data-press]'))?.trim()).toBe('Delete');
	expect(errors).toEqual([]);
	await page.close();
});
