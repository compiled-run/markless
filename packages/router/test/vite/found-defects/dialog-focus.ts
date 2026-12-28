import { expect, test } from 'vitest';
import type { FoundDefects } from './shared-app.ts';

const parts = (family: string) => `<${family}.backdrop data-layer>
			<${family}.content>
				<${family}.title data-title>Edit</${family}.title>
				<${family}.close data-close>Done</${family}.close>
			</${family}.content>
		</${family}.backdrop>`;

const page = (family: string, start: string, trigger = '') => `import { state } from '@markless/core';
import { ${family} } from '@markless/ui';

export default function Page() @{
	let open = state(${start});
	<main>
		<button type="button" data-opener onClick={() => (open = true)}>Open</button>
		<${family}.root open={open} onChange={(next) => (open = next)}>
			${trigger}
			${parts(family)}
		</${family}.root>
	</main>
}
`;

const takenAway = `import { state } from '@markless/core';
import { modal } from '@markless/ui';

export default function Page() @{
	let open = state(false);
	let there = state(true);
	<main>
		<button type="button" data-opener onClick={() => (open = true)}>Open</button>
		@if (there) {
			<modal.root open={open} onChange={(next) => (open = next)}>
				<modal.backdrop data-layer>
					<modal.content>
						<modal.title data-title>Delete</modal.title>
						<button type="button" data-delete onClick={() => (there = false)}>Yes</button>
					</modal.content>
				</modal.backdrop>
			</modal.root>
		}
	</main>
}
`;

// Safari focuses no button a person presses, so only real presses in each engine show where focus goes back to.
export const dialogFocus: FoundDefects = {
	files: {
		'pages/dialog-by-trigger.tsui': page('modal', 'false', '<modal.trigger data-trigger>Edit</modal.trigger>'),
		'pages/dialog-by-page.tsui': page('modal', 'false'),
		'pages/dialog-served-open.tsui': page('modal', 'true'),
		'pages/drawer-by-page.tsui': page('drawer', 'false'),
		'pages/dialog-taken-away.tsui': takenAway,
	},
	tests({ visit }) {
		const focused = (attribute: string) => `document.activeElement.hasAttribute('${attribute}')`;

		test.each([
			['dialog-by-trigger', 'data-trigger'],
			['dialog-by-page', 'data-opener'],
			['drawer-by-page', 'data-opener'],
		])('%s takes the focus on its title each time, and gives it back however it closes', async (name, opener) => {
			await visit(`/${name}`, async (page) => {
				const layer = page.locator('[data-layer]');
				for (const close of [() => page.keyboard.press('Escape'), () => page.locator('[data-close]').click()]) {
					await page.locator(`[${opener}]`).click();
					await layer.waitFor({ state: 'visible' });
					await expect.poll(() => page.evaluate(focused('data-title'))).toBe(true);
					await close();
					await layer.waitFor({ state: 'hidden' });
					await expect.poll(() => page.evaluate(focused(opener))).toBe(true);
				}
			});
		});

		test('a dialog that leaves the page while it is open gives the focus back', async () => {
			await visit('/dialog-taken-away', async (page) => {
				await page.locator('[data-opener]').click();
				await expect.poll(() => page.evaluate(focused('data-title'))).toBe(true);
				await page.locator('[data-delete]').click();
				await page.locator('[data-layer]').waitFor({ state: 'detached' });
				await expect.poll(() => page.evaluate(focused('data-opener'))).toBe(true);
			});
		});

		test('a dialog served open takes the focus at the first key, and Escape closes it', async () => {
			await visit('/dialog-served-open', async (page) => {
				await page.keyboard.press('Shift');
				await expect.poll(() => page.evaluate(focused('data-title'))).toBe(true);
				await page.keyboard.press('Escape');
				await page.locator('[data-layer]').waitFor({ state: 'hidden' });
			});
		});
	},
};
