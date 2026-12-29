import { cp, mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'pathe';
import { chromium, expect, webkit, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// Two pages each import() a styled module of their own, one they share, a bare stylesheet they share,
// and a module that itself import()s a styled one. No import() waits for a stylesheet.

vi.setConfig({ testTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const roots: string[] = [];

// The browser files of the app built last that hold `text`.
async function filesHolding(text: RegExp): Promise<string[]> {
	const build = join(roots.at(-1)!, '.output/public/build');
	const files = (await readdir(build)).filter((file) => file.endsWith('.js'));
	const codes = await Promise.all(files.map((file) => readFile(join(build, file), 'utf8')));
	const holding = files.filter((_, index) => text.test(codes[index]!));
	expect(holding).not.toEqual([]);
	return holding;
}

async function serveApp(packing: boolean): Promise<BuiltServer> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-lazy-stylesheets-')));
	roots.push(root);
	await cp(resolve(import.meta.dirname, '../fixtures/lazy-stylesheets-app'), root, {
		recursive: true,
	});
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	// The build inherits NODE_ENV, and one that is not for production never reloads.
	vi.stubEnv('NODE_ENV', 'production');
	try {
		await buildFixture({ root, markless: { packing } });
	} finally {
		vi.unstubAllEnvs();
	}
	return startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}

afterAll(() => Promise.all(roots.map((root) => rm(root, { recursive: true, force: true }))));

const COLORS = { own: 'rgb(1, 1, 1)', shared: 'rgb(2, 2, 2)', bare: 'rgb(3, 3, 3)', nested: 'rgb(4, 4, 4)' };

// The colour each text has at the moment it first shows.
async function firstColors(page: Page): Promise<Record<string, string>> {
	await page.evaluate(() => {
		const seen: Record<string, string> = {};
		Object.assign(window, { seen });
		for (const text of document.querySelectorAll<HTMLElement>('main p'))
			new MutationObserver(() => {
				if (text.textContent) seen[text.id] ??= getComputedStyle(text).color;
			}).observe(text, { childList: true, characterData: true, subtree: true });
	});
	for (const name of Object.keys(COLORS)) {
		await page.getByRole('button', { name, exact: true }).click();
		await expect(page.locator(`#${name}`)).toHaveText(name);
	}
	return page.evaluate(() => (window as unknown as { seen: Record<string, string> }).seen);
}

describe.each([
	['packed', true],
	['unpacked', false],
] as const)('%s', (_how, packing) => {
	let server: BuiltServer | undefined;
	beforeAll(async () => {
		server = await serveApp(packing);
	}, 240_000);
	afterAll(() => server?.close());

	describe.each([
		['chromium', chromium],
		['webkit', webkit],
	] as const)('%s', (_name, type) => {
		let browser: Browser;
		beforeAll(async () => {
			browser = await launchBrowser(type);
		});
		afterAll(() => browser?.close());

		test.each(['First', 'Second'])('lazy content is styled when it first shows on %s', async (name) => {
			const page = await browser.newPage();
			const failures: string[] = [];
			page.on('pageerror', (error) => failures.push(error.message));
			page.on('response', (response) => {
				if (response.status() >= 400) failures.push(response.url());
			});
			// Served.
			await page.goto(`${server!.origin}/${name.toLowerCase()}`);
			expect(await firstColors(page)).toEqual(COLORS);
			// Drawn in the browser.
			await page.goto(`${server!.origin}/`);
			await page.waitForLoadState('networkidle');
			await page.getByRole('link', { name }).click();
			await expect(page.getByRole('heading')).toHaveText(name);
			expect(await firstColors(page)).toEqual(COLORS);
			expect(failures).toEqual([]);
			await page.close();
		});

		test('a lazy file a new deploy removed reloads the page once', async () => {
			const page = await browser.newPage();
			let loads = 0;
			page.on('load', () => loads++);
			await page.addInitScript(() =>
				addEventListener('vite:preloadError', () => (sessionStorage.preloadError = 'heard')),
			);
			const gone = await filesHolding(/=[`"']own[`"']/);
			await page.route('**/build/*.js', (route) =>
				gone.includes(basename(new URL(route.request().url()).pathname))
					? route.fulfill({ status: 404 })
					: route.continue(),
			);
			await page.goto(`${server!.origin}/first`);
			await page.waitForLoadState('networkidle');
			await page.getByRole('button', { name: 'own', exact: true }).click();
			await expect.poll(() => loads).toBe(2);
			expect(await page.evaluate(() => sessionStorage.preloadError)).toBeUndefined();
			await page.close();
		});
	});
});
