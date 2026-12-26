import { box } from '@async/witness';
import { chromium, expect, type Locator, type Page } from '@playwright/test';
import { unwatched } from '../../scripts/test-utils/unwatched-box.ts';

interface Look {
	badge: string;
	line: string;
	crossed: string;
	jar: string;
}

/** What the figure shows in every frame from just before the press until its drawing has settled. */
async function pressAndSample(page: Page, figure: Locator, jar: string): Promise<Look[]> {
	await figure.evaluate((node) => {
		const look = () => ({
			badge: node.querySelector('.badge-digit')!.textContent!.trim(),
			line: node.querySelector('.digit.now:not(.badge-digit)')!.textContent!.trim(),
			crossed: [...node.querySelectorAll('.digit.old')].map((old) => old.textContent!.trim()).join(' ').trim(),
			jar: node.querySelector<SVGElement>('.scene')!.style.getPropertyValue('--cart'),
		});
		const frames: Look[] = [];
		const store = window as unknown as { cartFrames: Look[]; cartStop: boolean };
		store.cartFrames = frames;
		store.cartStop = false;
		const sample = () => {
			frames.push(look());
			if (!store.cartStop) requestAnimationFrame(sample);
		};
		requestAnimationFrame(sample);
	});
	await figure.getByRole('button', { name: 'Add to cart' }).click();
	await expect(figure.locator('.scene')).toHaveAttribute('style', new RegExp(`--cart:\\s*${jar}\\b`), { timeout: 15_000 });
	await page.waitForTimeout(700);
	return page.evaluate(() => {
		const store = window as unknown as { cartFrames: Look[]; cartStop: boolean };
		store.cartStop = true;
		return store.cartFrames;
	});
}

function changesOnce(frames: readonly Look[], before: Look, after: Look) {
	expect(frames[0], 'the figure before the press').toEqual(before);
	const changed = frames.findIndex((frame) => JSON.stringify(frame) !== JSON.stringify(before));
	expect(changed, 'the figure changed while frames were sampled').toBeGreaterThan(0);
	for (const frame of frames.slice(changed)) expect(frame, 'every look after the first change is already the final one').toEqual(after);
}

export default box(
	{
		name: 'website state page: Add to cart repaints every spot that shows the count in the same frame, and an ordinary variable never repaints the page',
		tags: ['website', 'browser'],
		modes: ['dev'],
	},
	async ({ pipeline, receipt }) => {
		const server = await pipeline.dev({ config: unwatched });
		const url = new URL('/concepts/state', server.url).href;
		// A page's first compile writes its code-block modules, and a new module file reloads open pages.
		expect((await fetch(url)).status).toBe(200);
		const browser = await chromium.launch({ headless: true });
		try {
			const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
			const errors: string[] = [];
			page.on('pageerror', (error) => errors.push(String(error)));
			await page.goto(url, { waitUntil: 'networkidle' });
			const figureOf = (wired: 'yes' | 'no') => page.locator('figure.anatomy', { has: page.locator(`.scene[data-wired="${wired}"]`) });

			const wired = figureOf('yes');
			await wired.scrollIntoViewIfNeeded();
			const shows = (cart: number, crossed: string): Look => ({ badge: `${cart}`, line: `${cart} bags`, crossed, jar: `${cart}` });
			let before = shows(3, '');
			for (const cart of [4, 5, 6]) {
				const after = shows(cart, `${cart - 1} ${cart - 1}`);
				changesOnce(await pressAndSample(page, wired, after.jar), before, after);
				before = after;
			}

			const loose = figureOf('no');
			await loose.scrollIntoViewIfNeeded();
			const still = (jar: number): Look => ({ badge: '0', line: '0 bags', crossed: '', jar: `${jar}` });
			for (const jar of [1, 2]) changesOnce(await pressAndSample(page, loose, `${jar}`), still(jar - 1), still(jar));

			expect(errors).toEqual([]);
			await receipt.capture('Three presses: the badge, the cart line, both struck-out counts and the jar change in the same animation frame; without state() the jar fills and the page still says 0');
		} finally {
			await browser.close();
		}
	},
);
