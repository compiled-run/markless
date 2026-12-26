import { box } from '@async/witness';
import { chromium, expect, type Page } from '@playwright/test';
import { unwatched } from '../../scripts/test-utils/unwatched-box.ts';

const FIRST = '/router/pages';
const NEXT = '/router/api-routes';

export default box(
	{
		name: 'Code block: an example opens after the reader used one on another page, and again on the way back',
		tags: ['website', 'browser'],
		modes: ['dev'],
	},
	async ({ pipeline }) => {
		const server = await pipeline.dev({ config: unwatched });
		// A page's first compile writes its code-block modules, and a new module file reloads open pages.
		for (const path of [FIRST, NEXT]) expect((await fetch(new URL(path, server.url))).status).toBe(200);
		const browser = await chromium.launch({ headless: true });
		const errors: string[] = [];

		/** Points at each example, runs it again and expects its result. */
		async function use(page: Page, when: string): Promise<void> {
			const blocks = page.locator('.code-block');
			expect(await blocks.count(), `${when}: examples on the page`).toBeGreaterThan(0);
			for (const block of await blocks.all()) {
				await block.locator('.result').scrollIntoViewIfNeeded();
				await page.mouse.move(0, 0);
				await block.locator('.result').hover({ force: true });
				await expect(block.locator('iframe.code-frame'), `${when}: the example opens`).toBeVisible({ timeout: 30_000 });
				await block.getByRole('button', { name: 'Run again' }).click();
				await expect(block, `${when}: the example runs again`).toHaveAttribute('data-code', 'ready', { timeout: 30_000 });
			}
		}

		async function follow(page: Page, path: string): Promise<void> {
			await page.locator(`a[href="${path}"]`).filter({ visible: true }).first().click();
			await page.waitForURL((url) => url.pathname === path);
			await page.waitForLoadState('networkidle');
		}

		try {
			const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
			page.on('pageerror', (error) => errors.push(String(error)));
			await page.goto(new URL(FIRST, server.url).href, { waitUntil: 'networkidle' });
			await page.evaluate(() => ((window as Window & { __stayed?: true }).__stayed = true));
			await use(page, 'on arrival');
			await follow(page, NEXT);
			await use(page, 'on the next page');
			await follow(page, FIRST);
			await use(page, 'back on the first page');
			await follow(page, FIRST);
			await use(page, "after the page's own link");
			expect(await page.evaluate(() => (window as Window & { __stayed?: true }).__stayed), 'no page change reloaded the document').toBe(true);
			expect(errors).toEqual([]);
		} finally {
			await browser.close();
		}
	},
);
