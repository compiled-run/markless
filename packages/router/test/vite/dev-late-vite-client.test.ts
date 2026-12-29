import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { chromium, type Browser } from '@playwright/test';
import { dirname, join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

// In dev the names in Vite's `define` are globals Vite's own script sets. The router can arrive before that script.

const packagesRoot = resolve(import.meta.dirname, '../../..');
const files: Record<string, string> = {
	'pages/index.tsui':
		"import { Link } from '@markless/router';\n\nexport default function Home() @{\n\t<main>\n\t\t<h1>Home</h1>\n\t\t<Link href=\"#/stock\">Stock</Link>\n\t</main>\n}\n",
	'pages/stock.tsui': 'export default function Stock() @{\n\t<h1>Stock</h1>\n}\n',
};
let root = '';
let dev: FixtureDevServer;
let browser: Browser;

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-dev-late-client-')));
	for (const [file, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	dev = await startFixtureDev(root);
	browser = await launchBrowser(chromium);
}, 60_000);

afterAll(async () => {
	await browser?.close();
	await dev?.close();
	await rm(root, { recursive: true, force: true });
});

test.each([
	['a #/ visit', '/#/stock', undefined],
	['a press on a #/ link', '/', 'a'],
])('%s draws its page before the script of Vite has run', async (_, path, link) => {
	const page = await browser.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	// Never answered, so nothing here can pass by waiting for it.
	await page.route('**/@vite/client', () => {});
	await page.goto(`${dev.origin}${path}`, { waitUntil: 'commit' });
	if (link) await page.click(link);
	await expect.poll(() => page.textContent('h1'), { timeout: 20_000 }).toBe('Stock');
	expect(errors).toEqual([]);
	await page.close();
}, 60_000);
