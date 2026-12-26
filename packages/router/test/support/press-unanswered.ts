import type { Page, Route } from '@playwright/test';

/**
 * Presses `link` while no request made from then on is answered, so the page whose `main h1` reads `heading` shows
 * only if everything it needs was fetched before the press. Resolves with the paths requested until it showed.
 */
export async function pressUnanswered(page: Page, link: string, heading: string): Promise<string[]> {
	const held: Route[] = [];
	const requested: string[] = [];
	const hold = (route: Route) => {
		requested.push(new URL(route.request().url()).pathname);
		held.push(route);
	};
	await page.route('**/*', hold);
	await page.locator(link).click();
	try {
		await page.waitForFunction(
			(heading) => document.querySelector('main h1')?.textContent === heading,
			heading,
			{ timeout: 10_000 },
		);
	} catch (cause) {
		throw new Error(
			`the press on ${link} waits for ${requested.join(', ') || 'no request, and its page did not show'}`,
			{ cause },
		);
	}
	const beforeShown = [...requested];
	await page.unroute('**/*', hold);
	// A fetch the page itself aborted is already settled.
	for (const route of held) await route.fallback().catch(() => {});
	return beforeShown;
}
