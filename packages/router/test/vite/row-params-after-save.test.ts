import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A list's row links read the list's own async value; an in-place save that redirects refreshes them without an error.

vi.setConfig({ testTimeout: 30_000, hookTimeout: 180_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let server: BuiltServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-row-params-save-'));
	await cp(resolve(import.meta.dirname, '../fixtures/row-params-save-app'), root, {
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

test('an in-place save that redirects refreshes the row links with no page error', async () => {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(`${error.message}\n${error.stack ?? ''}`));
	await page.goto(`${server!.origin}/kody/items/new`);
	await page.getByRole('textbox', { name: 'Title' }).fill('Bravo');
	await page.getByRole('button', { name: 'Add' }).click();
	await page.getByRole('link', { name: 'Bravo' }).waitFor();
	await page.waitForFunction(() => location.pathname !== '/kody/items/new');
	const hrefs = await page
		.getByRole('link')
		.evaluateAll((links) =>
			links.map((link) => `${link.textContent?.trim()} ${link.getAttribute('href')}`),
		);
	expect(hrefs).toEqual(['Alpha /kody/items/a', 'Bravo /kody/items/n1']);
	expect(errors).toEqual([]);
	await page.close();
});
