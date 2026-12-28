import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import Page from './nfp-page.tsui';

afterEach(() => cleanup());

const places = {
	pairs: ['0,0', '2,0', '1,1', '2,1'],
	groups: ['fruit/apple', 'herbs/thyme', 'fruit/pear', 'herbs/basil'],
	twins: ['left00', 'right20', 'right01', 'left21'],
	parts: ['part00', 'part21', 'part10'],
};

for (const mode of ['SSR', 'CSR'] as const)
	for (const [place, cells] of Object.entries(places))
		test(`${mode}: every button of a list standing straight in another list's rows works (${place})`, async () => {
			const { container } = await (mode === 'SSR' ? renderSSR(Page) : render(Page));
			const press = (cell: string) =>
				container
					.querySelector<HTMLElement>(`[data-${place}] [data-cell="${cell}"]`)!
					.click();
			const on = () =>
				[...container.querySelectorAll('[data-on="true"]')].map((each) =>
					each.getAttribute('data-cell'),
				);
			const picked = () => container.querySelector('output')!.textContent;
			for (const cell of cells) {
				press(cell);
				await expect.poll(picked).toBe(cell);
				await expect.poll(on).toEqual(place === 'parts' ? [] : [cell]);
			}
			if (place !== 'groups') return;
			press('herbs');
			await expect.poll(picked).toBe('herbs');
			await expect.poll(on).toEqual([]);
		});
