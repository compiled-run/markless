import { box } from '@async/witness';
import { chromium, expect } from '@playwright/test';
import { unwatched } from '../../scripts/test-utils/unwatched-box.ts';

interface Look {
	name: string;
	oldName: string;
	disguise: string | null;
	age: string;
	oldAge: string;
}

const START: Look = { name: 'Lalo', oldName: '', disguise: 'off', age: '41', oldAge: '' };
const UNDERCOVER: Look = { ...START, name: 'Jorge de Guzman', oldName: 'Lalo', disguise: 'on' };

const PRESSES: readonly { readonly button: string; readonly after: Look }[] = [
	{ button: 'Go undercover', after: UNDERCOVER },
	{ button: 'Birthday', after: { ...UNDERCOVER, age: '42', oldAge: '41' } },
	{ button: 'Birthday', after: { ...UNDERCOVER, age: '43', oldAge: '42' } },
];

export default box(
	{
		name: 'website state page: a press on the ID card repaints every spot of its own field in the same frame, and leaves the other field alone',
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
			const card = 'figure.object[data-variant="alias-two"]';
			// The dev server compiles what a press runs when the first one asks for it, which can outlast an assertion; a press on a page of its own waits for that.
			const first = await browser.newPage({ viewport: { width: 1280, height: 900 } });
			await first.goto(url, { waitUntil: 'networkidle' });
			await first.locator(`${card} button`, { hasText: 'Go undercover' }).click();
			await expect(first.locator(`${card} .name-row .now`)).toHaveText(UNDERCOVER.name, { timeout: 60_000 });
			await first.close();

			const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
			const errors: string[] = [];
			page.on('pageerror', (error) => errors.push(String(error)));
			await page.goto(url, { waitUntil: 'networkidle' });
			const figure = page.locator(card);
			await figure.scrollIntoViewIfNeeded();

			let before = START;
			for (const { button, after } of PRESSES) {
				await figure.evaluate((node) => {
					const text = (selector: string) => node.querySelector(selector)!.textContent!.trim();
					const look = () => ({
						name: text('.name-row .now'),
						oldName: text('.name-row .old'),
						disguise: node.querySelector('.disguise')!.getAttribute('data-cover'),
						age: text('.age-row .now'),
						oldAge: text('.age-row .old'),
					});
					const frames: Look[] = [];
					const store = window as unknown as { cardFrames: Look[]; cardStop: boolean };
					store.cardFrames = frames;
					store.cardStop = false;
					const sample = () => {
						frames.push(look());
						if (!store.cardStop) requestAnimationFrame(sample);
					};
					requestAnimationFrame(sample);
				});
				await figure.locator('button', { hasText: button }).click();
				// The dev server compiles the page's browser code on the first press.
				await expect(figure.locator('.name-row .now')).toHaveText(after.name, { timeout: 15_000 });
				await expect(figure.locator('.age-row .now')).toHaveText(after.age);
				// The card takes no second press until the first one's drawing has finished.
				await page.waitForTimeout(1_100);
				const frames = await page.evaluate(() => {
					const store = window as unknown as { cardFrames: Look[]; cardStop: boolean };
					store.cardStop = true;
					return store.cardFrames;
				});
				expect(frames[0], 'the card before the press').toEqual(before);
				const changed = frames.findIndex((frame) => JSON.stringify(frame) !== JSON.stringify(before));
				expect(changed, 'the card changed while frames were sampled').toBeGreaterThan(0);
				for (const frame of frames.slice(changed)) expect(frame, 'every look after the first change is already the final one').toEqual(after);
				before = after;
			}
			expect(errors).toEqual([]);
			await receipt.capture('Go undercover changes the name, the struck-out name and the disguise in one frame and leaves the age; two birthdays change the age and the struck-out age in one frame and leave the name');
		} finally {
			await browser.close();
		}
	},
);
