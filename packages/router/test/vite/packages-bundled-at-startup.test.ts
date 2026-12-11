import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

// A page reaches two packages through a .ts module it imports. Vite's scanner cannot read .tsrx, so the dev
// server hands it those packages up front, and they are pre-bundled before any page asks for them.

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const PACKAGES = ['ufo', 'yaml'];
const require = createRequire(import.meta.url);
let root = '';
let server: FixtureDevServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-startup-deps-app-')));
	await cp(resolve(import.meta.dirname, '../fixtures/startup-deps-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	for (const name of PACKAGES) {
		const directory = await realpath(dirname(require.resolve(`${name}/package.json`, { paths: [packagesRoot, join(packagesRoot, 'router')] })));
		await symlink(directory, join(root, 'node_modules', name), 'dir');
	}
	server = await startFixtureDev(root);
	browser = await launchBrowser(chromium);
});

afterAll(async () => {
	await browser?.close();
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

async function preBundled(): Promise<string[]> {
	try {
		const metadata = JSON.parse(await readFile(join(root, 'node_modules/.vite/deps/_metadata.json'), 'utf8'));
		return Object.keys(metadata.optimized ?? {}).sort();
	} catch {
		return [];
	}
}

test('the packages a page reaches through its script modules are pre-bundled before any page is asked for', async () => {
	await expect.poll(preBundled, { timeout: 20_000 }).toEqual(PACKAGES);
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	let loads = 0;
	page.on('load', () => loads++);
	await page.goto(`${server!.origin}/`);
	await page.click('[data-describe]');
	await page.waitForFunction(() => document.querySelector('[data-summary]')?.textContent === '/guide pages: 2');
	expect(loads).toBe(1);
	expect(await preBundled()).toEqual(PACKAGES);
	expect(errors).toEqual([]);
	await page.close();
});
