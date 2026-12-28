import { box } from '@async/witness';
import { chromium, expect, type Page } from '@playwright/test';
import { unwatched } from '../../scripts/test-utils/unwatched-box.ts';

const idle = (page: Page) =>
	page.evaluate(
		() =>
			new Promise<void>((done) =>
				requestIdleCallback(() => requestAnimationFrame(() => requestIdleCallback(() => setTimeout(done, 0)))),
			),
	);

// A phone downloads a playground only once the reader points at it; a desktop on a fast line also once it is within a screen of view.
export default box(
	{
		name: 'Code block: a phone warms a playground on intent only, a desktop also once it is near the screen',
		tags: ['website', 'browser'],
		modes: ['dev'],
	},
	async ({ pipeline, receipt }) => {
		const server = await pipeline.dev({ config: unwatched });
		const browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
		try {
			const url = new URL('/build/elements', server.url).href;
			const warmed = (page: Page) => page.locator('.code-block').first().locator('link[data-code-warm][rel="prefetch"]');

			const desktop = await browser.newPage({ viewport: { width: 1280, height: 900 } });
			await desktop.goto(url, { waitUntil: 'load' });
			await expect(warmed(desktop).first()).toBeAttached({ timeout: 30_000 });

			const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
			await phone.goto(url, { waitUntil: 'load' });
			await idle(phone);
			await idle(phone);
			await expect(phone.locator('link[data-code-warm][rel="prefetch"]')).toHaveCount(0);
			const block = phone.locator('.code-block').first();
			await block.locator('.bar').scrollIntoViewIfNeeded();
			await idle(phone);
			await expect(phone.locator('link[data-code-warm][rel="prefetch"]'), 'a block on a phone screen').toHaveCount(0);
			const place = (await block.locator('.bar').boundingBox())!;
			await phone.mouse.move(place.x + 10, place.y + 10);
			await expect(warmed(phone).first()).toBeAttached({ timeout: 10_000 });
			await expect(block).toHaveAttribute('data-code', 'idle');
		} finally {
			await browser.close();
		}
		await receipt.capture('a coarse-pointer page warms no playground until a pointer enters one; a desktop page warms the one near the screen');
	},
);
