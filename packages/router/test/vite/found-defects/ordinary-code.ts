import { expect, test } from 'vitest';
import { sharedForms } from './ordinary-code/shared-forms.ts';
import type { OrdinaryPage } from './ordinary-code/page.ts';
import type { FoundDefects } from './shared-app.ts';

const shown = (text: string) => text.replace(/\s+/g, '');

// Pages of ordinary code: what each shows, at load and after every press, is what plain JavaScript says it should.
export const ordinaryPages = (pages: readonly OrdinaryPage[]): FoundDefects => ({
	files: Object.fromEntries(
		pages.flatMap(({ id, page, files }) => [
			[`pages/ordinary/${id}.tsui`, page.replaceAll("'./", `'../../lib/ordinary/${id}/`)],
			...Object.entries(files ?? {}).map(([path, source]) => [`lib/ordinary/${id}/${path}`, source]),
		]),
	),
	tests({ visit }) {
		for (const { id, says, shows, presses } of pages)
			test(says, async () => {
				await visit(`/ordinary/${id}`, async (page) => {
					const read = async () => shown((await page.locator('main').textContent()) ?? '');
					expect(await read()).toBe(shown(shows));
					for (const [press, after, at] of presses) {
						await page.locator(`[data-t="${press}"]`).nth(at ?? 0).click();
						await expect.poll(read, `after ${press}`).toBe(shown(after));
					}
				});
			});
	},
});

export const ordinaryCode = ordinaryPages(sharedForms);
