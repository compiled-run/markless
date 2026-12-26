import { box } from '@async/witness';
import { chromium, expect } from '@playwright/test';
import { unwatched } from '../../scripts/test-utils/unwatched-box.ts';

// Every live block on a page is rooted at a component of the same name; content opened in one that is not the page's last must still render from its own block.
export default box(
	{
		name: 'Code block: a branch opened in a live block loads its own async value',
		tags: ['website', 'browser'],
		modes: ['dev'],
	},
	async ({ pipeline, receipt }) => {
		const server = await pipeline.dev({ config: unwatched });
		// A page's first compile writes its code-block modules, and a new module file reloads open pages.
		expect((await fetch(new URL('/concepts/async', server.url))).status).toBe(200);
		const browser = await chromium.launch({ headless: true });
		const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(String(error)));
		try {
			await page.goto(new URL('/concepts/async', server.url).href);
			const stages = page.locator('[data-code-stage]');
			const corridor = stages.filter({ has: page.locator('.corridor') });
			await expect(corridor).toHaveCount(1);
			expect(await stages.count()).toBeGreaterThan(1);
			await expect(stages.last().locator('.corridor')).toHaveCount(0);
			await expect(corridor.locator('.screen')).toHaveCount(0);

			await corridor.locator('.corridor').focus();
			await page.keyboard.down('ArrowLeft');
			await expect(corridor.locator('.loading')).toHaveText('Tip: the red door is red.', { timeout: 30_000 });
			await page.keyboard.up('ArrowLeft');
			await expect(corridor.locator('.room')).toHaveText("The Dragon's Hoard", { timeout: 30_000 });
			await expect(corridor.locator('.loading')).toHaveCount(0);
			await expect(page.locator('[data-code-stage] .screen')).toHaveCount(1);
			receipt.note(JSON.stringify({ errors }));
			expect(errors).toEqual([]);
		} finally {
			await browser.close();
		}
	},
);
