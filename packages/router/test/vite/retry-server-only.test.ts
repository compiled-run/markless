import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';

// The browser redraws a retried @try's owner; a value the page derived from its http on the server is never derived again there.

vi.setConfig({ testTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let browser: Browser | undefined;
let server: BuiltServer | undefined;

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-retry-server-only-')));
	await cp(resolve(import.meta.dirname, '../fixtures/retry-server-only-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	await buildFixture({ root });
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	browser = await launchBrowser(chromium);
}, 240_000);

afterAll(async () => {
	await browser?.close();
	server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

async function open(path: string): Promise<{ page: Page; errors: string[] }> {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(`${server!.origin}${path}`);
	await page.waitForLoadState('networkidle');
	return { page, errors };
}

test('a retried @try redraws its arm without reading the page\'s http in the browser', async () => {
	const { page, errors } = await open('/retry');
	expect(await page.locator('[data-mode]').textContent()).toBe('still');
	// A page that shows loaded values loads a failed one again once its changes connection opens; otherwise the press does.
	const retry = page.locator('button');
	if (await retry.isVisible()) await retry.click({ timeout: 2_000 }).catch(() => {});
	await expect.poll(() => page.locator('li').allTextContents()).toEqual(['a', 'b']);
	expect(await page.locator('[data-path]').textContent()).toBe('/retry');
	expect(await page.locator('[data-mode]').textContent()).toBe('still');
	expect(errors).toEqual([]);
	await page.close();
});
