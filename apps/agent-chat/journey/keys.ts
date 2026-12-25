import type { Page } from 'playwright';

/** Presses the keys one after the other and names the ones the page kept from doing what the browser does with them. */
export async function stoppedKeys(page: Page, keys: readonly string[]): Promise<string> {
	const stopped: string[] = [];
	for (const key of keys) {
		await page.evaluate(() => {
			window.addEventListener('keydown', (event) => document.documentElement.toggleAttribute('data-key-stopped', event.defaultPrevented), { once: true });
		});
		await page.keyboard.press(key);
		if (await page.evaluate(() => document.documentElement.hasAttribute('data-key-stopped'))) stopped.push(key);
	}
	await page.evaluate(() => document.documentElement.removeAttribute('data-key-stopped'));
	return stopped.join(' ');
}
