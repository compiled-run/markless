import type { Page } from '@playwright/test';

/** Waits until the router holds the whole page at `path`, so a press on its link swaps in the press's own task. */
export async function fetchedAhead(page: Page, path: string): Promise<void> {
	await page.waitForFunction((path) => {
		const { __marklessFragmentNav: state } = document as Document & {
			__marklessFragmentNav?: { prefetches: Map<string, { phase: number }> };
		};
		return state?.prefetches.get(path)?.phase === 2;
	}, path);
}
