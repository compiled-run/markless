import { expect, test } from 'vitest';
import { callbackProps } from './ordinary-code/callback-props.ts';
import type { OrdinaryPage } from './ordinary-code/page.ts';
import { textPlaces } from './ordinary-code/text-places.ts';
import type { FoundDefects } from '../shared-app.ts';

// Pages of ordinary code: what each shows, at load and after every press, is what plain JavaScript says it should.
const pages: readonly OrdinaryPage[] = [...callbackProps, ...textPlaces];

const shown = (text: string) => text.replace(/\s+/g, '');

export const ordinaryCode: FoundDefects = {
	files: Object.fromEntries(
		pages.flatMap(({ id, page, files }) => [
			[`pages/ordinary/${id}.tsrx`, page.replaceAll("'./", `'../../lib/ordinary/${id}/`)],
			...Object.entries(files ?? {}).map(([path, source]) => [`lib/ordinary/${id}/${path}`, source]),
		]),
	),
	tests({ visit }) {
		for (const { id, says, reads, shows, presses } of pages)
			test(says, async () => {
				await visit(`/ordinary/${id}`, async (page) => {
					const read = async () => shown(await page.evaluate<string>(reads ?? `document.querySelector('main').textContent`));
					expect(await read()).toBe(shown(shows));
					for (const [press, after, at] of presses) {
						await page.locator(`[data-t="${press}"]`).nth(at ?? 0).click();
						await expect.poll(read, `after ${press}`).toBe(shown(after));
					}
				});
			});
	},
};
