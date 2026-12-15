import type { Page } from '@playwright/test';

declare global {
	interface Window {
		textSightings?: number;
	}
}

export async function countSightingsAfterLoad(page: Page, text: string) {
	await page.addInitScript((watched) => {
		window.textSightings = 0;
		addEventListener('load', () => {
			new MutationObserver((changes) => {
				for (const change of changes) {
					for (const node of change.addedNodes) {
						if (node.textContent?.includes(watched))
							window.textSightings = (window.textSightings ?? 0) + 1;
					}
				}
			}).observe(document.body, { childList: true, subtree: true });
		});
	}, text);
	return async () => await page.evaluate(() => window.textSightings ?? 0);
}
