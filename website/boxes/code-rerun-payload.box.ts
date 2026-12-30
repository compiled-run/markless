import { box } from '@async/witness';
import { chromium, expect } from '@playwright/test';
import { unwatched } from '../../scripts/test-utils/unwatched-box.ts';

type Seen = { readonly type?: string; readonly id?: number; readonly ok?: boolean; readonly diagnostics?: unknown };

// The frame loads its payload code only after a result shows, so Run again can replace that run while the code loads.
export default box(
	{
		name: 'Code block: re-running while the payload code loads reports no error, and the new run shows its payload',
		tags: ['website', 'browser'],
		modes: ['dev'],
	},
	async ({ pipeline, receipt }) => {
		const server = await pipeline.dev({ config: unwatched });
		// A page's first compile writes its code-block modules, and a new module file reloads open pages.
		expect((await fetch(new URL('/how-it-works/payload', server.url))).status).toBe(200);
		const browser = await chromium.launch({ headless: true });
		const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(String(error)));
		await page.addInitScript(() => {
			const seen: Seen[] = ((globalThis as Record<string, unknown>).__codeMessages = []);
			addEventListener('message', (event: MessageEvent<Seen>) => {
				if (event.data?.type?.startsWith('code:')) seen.push(event.data);
			});
		});
		const messages = () => page.evaluate(() => (globalThis as Record<string, unknown>).__codeMessages as Seen[]);
		const results = async () => (await messages()).filter((message) => message.type === 'code:result');
		let release = () => {};
		const released = new Promise<void>((done) => (release = done));
		let held = 0;
		await page.route(/\/payload-frame\.ts/, async (route) => {
			held++;
			await released;
			await route.continue();
		});
		try {
			await page.goto(new URL('/how-it-works/payload', server.url).href);
			const runAgain = page.locator('.code-block:has([data-code-payload-list])').first().getByRole('button', { name: 'Run again' });
			await runAgain.click();
			await expect.poll(async () => (await results()).length, { timeout: 60_000 }).toBe(1);
			await expect.poll(() => held).toBe(1);

			await runAgain.click();
			await expect.poll(async () => (await results()).length, { timeout: 30_000 }).toBe(2);
			release();

			const latest = (await results())[1]!.id;
			await expect
				.poll(async () => (await messages()).some((message) => message.type === 'code:payload' && message.id === latest))
				.toBe(true);
			const failed = (await results()).filter((message) => !message.ok);
			receipt.note(JSON.stringify({ failed, errors }));
			expect(failed).toEqual([]);
			expect(errors).toEqual([]);
		} finally {
			release();
			await browser.close();
		}
	},
);
