import { cp, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { chromium, expect as see, webkit, type Browser, type Page } from '@playwright/test';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../../router/test/support/fixture-build.ts';
import { serveStaticDirectory, type ServedApp } from './helpers/executed-at-load.ts';

// Two HTML pages without a router share a page component that import()s a styled module and a bare stylesheet.
// Packed, both stylesheets are in the HTML files; unpacked, each comes with its import() and holds it back.

vi.setConfig({ testTimeout: 60_000 });

const roots: string[] = [];

async function buildApp(packing: boolean): Promise<ServedApp> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-lazy-styles-')));
	roots.push(root);
	await cp(resolve(import.meta.dirname, 'fixtures/lazy-stylesheets'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	await symlink(resolve(import.meta.dirname, '../../core'), join(root, 'node_modules/@markless/core'), 'dir');
	const configFile = join(root, 'vite.config.ts');
	await writeFile(
		configFile,
		`import { markless } from '@markless/core/vite';\n\nexport default { plugins: [markless({ packing: ${packing} })] };\n`,
	);
	await buildFixture({
		root,
		configFile,
		build: { rolldownOptions: { input: [join(root, 'one.html'), join(root, 'two.html')] } },
	});
	return serveStaticDirectory(join(root, 'dist'));
}

const COLORS = { styled: 'rgb(1, 1, 1)', bare: 'rgb(2, 2, 2)' };

// Clicks each button and reads the colour its text has at the moment it first shows.
async function firstColors(page: Page): Promise<Record<string, string>> {
	await see(page.getByRole('heading')).toHaveText('Page');
	await page.evaluate(() => {
		const seen: Record<string, string> = {};
		Object.assign(window, { seen });
		for (const text of document.querySelectorAll<HTMLElement>('main p'))
			new MutationObserver(() => {
				if (text.textContent) seen[text.id] ??= getComputedStyle(text).color;
			}).observe(text, { childList: true, characterData: true, subtree: true });
	});
	for (const name of Object.keys(COLORS)) {
		await page.getByRole('button', { name }).click();
		await see(page.locator(`#${name}`)).toHaveText(name);
	}
	return page.evaluate(() => (window as unknown as { seen: Record<string, string> }).seen);
}

afterAll(() => Promise.all(roots.map((root) => rm(root, { recursive: true, force: true }))));

describe.each([
	['packed', true],
	['unpacked', false],
] as const)('%s', (_how, packing) => {
	let app: ServedApp | undefined;
	beforeAll(async () => {
		app = await buildApp(packing);
	}, 240_000);
	afterAll(() => app?.close());

	describe.each([
		['chromium', chromium],
		['webkit', webkit],
	] as const)('%s', (_name, type) => {
		let browser: Browser;
		beforeAll(async () => {
			browser = await launchBrowser(type);
		});
		afterAll(() => browser?.close());

		test.each(['one', 'two'])('lazy content is styled when it first shows on page %s', async (name) => {
			const page = await browser.newPage();
			const failures: string[] = [];
			page.on('pageerror', (error) => failures.push(error.message));
			// A slow stylesheet: content that does not wait for it shows without it.
			await page.route('**/*.css', async (route) => {
				await new Promise((done) => setTimeout(done, 300));
				await route.continue();
			});
			page.on('response', (response) => {
				if (response.status() >= 400) failures.push(response.url());
			});
			await page.goto(`${app!.url}${name}.html`);
			expect(await firstColors(page)).toEqual(COLORS);
			expect(failures).toEqual([]);
			await page.close();
		});

		test.skipIf(packing)('two chunks that need one stylesheet at once share its link, also when it fails', async () => {
			const page = await browser.newPage();
			let gone = true;
			await page.route('**/styled-*.css', async (route) => {
				await new Promise((done) => setTimeout(done, 300));
				await (gone ? route.fulfill({ status: 404 }) : route.continue());
			});
			await page.goto(`${app!.url}one.html`);
			await see(page.getByRole('heading')).toHaveText('Page');
			await page.evaluate(() => {
				const added: string[] = [];
				Object.assign(window, { added });
				new MutationObserver((records) => {
					for (const node of records.flatMap((record) => [...record.addedNodes]))
						if (node instanceof HTMLLinkElement && node.rel === 'stylesheet') added.push(node.href);
				}).observe(document.head, { childList: true });
			});
			const added = () => page.evaluate(() => (window as unknown as { added: string[] }).added.length);
			const links = page.locator('link[rel=stylesheet][href*="styled-"]');
			const press = () => page.getByRole('button', { name: 'both' }).click();
			await press();
			await see(page.locator('#both')).toHaveText('rejected rejected');
			expect(await added()).toBe(1);
			await see(links).toHaveCount(0);
			gone = false;
			await press();
			await see(page.locator('#both')).toHaveText('fulfilled fulfilled');
			expect(await added()).toBe(2);
			await see(links).toHaveCount(1);
			await page.close();
		});

		test.skipIf(packing)('a lazy stylesheet that is gone is reported, and asked for again', async () => {
			const page = await browser.newPage();
			let gone = true;
			await page.route('**/styled-*.css', (route) => (gone ? route.fulfill({ status: 404 }) : route.continue()));
			await page.goto(`${app!.url}one.html`);
			await see(page.getByRole('heading')).toHaveText('Page');
			const reported = page.evaluate(
				() =>
					new Promise<string>((done) =>
						addEventListener('vite:preloadError', (event) =>
							done((event as Event & { payload: Error }).payload.message),
						),
					),
			);
			await page.getByRole('button', { name: 'styled' }).click();
			expect(await reported).toContain('styled-');
			await see(page.locator('#styled')).toHaveText('');
			gone = false;
			expect(await firstColors(page)).toEqual(COLORS);
			await page.close();
		});
	});
});
