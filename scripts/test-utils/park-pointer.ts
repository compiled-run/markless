import type { BrowserCommand } from 'vitest/node';

// Off-page coordinates so no element, in any tester frame, sits under the mouse.
export const parkPointer: BrowserCommand<[]> = async ({ page }) => {
	await page.mouse.move(-1, -1);
};
