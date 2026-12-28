import { render, renderSSR } from '@markless/vitest-browser';
import { expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import ErrorMarks from './scenarios/error-marks.tsui';

const FAMILIES = [
	'textbox',
	'numberbox',
	'timebox',
	'datebox',
	'crop',
	'ink',
	'checkbox',
	'toggle',
	'radiogroup',
	'checklist',
];

const isMarked = (id: string) =>
	document.querySelector(`[data-testid="${id}"]`)?.getAttribute('aria-invalid') === 'true';

const marked = (...places: string[]) =>
	FAMILIES.flatMap((family) => places.map((place) => `${family}-${place}`)).filter(isMarked);

const all = (...places: string[]) =>
	FAMILIES.flatMap((family) => places.map((place) => `${family}-${place}`));

const PLACES = ['late', 'early', 'plain', 'wrong'];

for (const mode of ['CSR', 'SSR'] as const) {
	test(`${mode}: a field is invalid for exactly as long as its error is in the page`, async () => {
		if (mode === 'CSR') await render(ErrorMarks);
		else await renderSSR(ErrorMarks);

		await expect.poll(() => marked(...PLACES)).toEqual(all('early', 'wrong'));
		for (const shown of [['late', 'plain'], ['early', 'wrong'], ['late', 'plain']]) {
			await userEvent.click(page.getByTestId('flip'));
			await expect.poll(() => marked(...PLACES)).toEqual(all(...shown));
		}
	});

	test(`${mode}: a field stays invalid while another error is left, or takes the place of the first`, async () => {
		if (mode === 'CSR') await render(ErrorMarks);
		else await renderSSR(ErrorMarks);
		await expect.poll(() => marked('wrong')).toEqual(all('wrong'));

		await userEvent.click(page.getByTestId('drop-second'));
		await expect.poll(() => document.body.textContent?.includes('No digit')).toBe(false);
		expect(document.body.textContent).toContain('Too long');
		await new Promise((settled) => setTimeout(settled, 100));
		expect(['two-errors', 'other-error'].filter(isMarked)).toEqual(['two-errors', 'other-error']);
	});
}
