import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
const shown = () => [
	document.querySelector('output')!.textContent,
	...[...document.querySelectorAll('li')].map((row) => row.textContent),
];

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const) {
	for (const by of [
		'the handler itself',
		'an arrow as the handler',
		'a call in the handler',
		'a function calling another',
		'an async function',
		'a function handed on',
		'a timer in the component',
	])
		test(`${mode}: state changed by an imported function reaches the page through ${by}`, async () => {
			await open();
			for (const at of ['1', '2']) {
				press(`[data-by="${by}"]`);
				await expect.poll(shown).toEqual([`${at} of 1`, at]);
			}
		});

	test(`${mode}: a list grown through a component function shows its new row, whose handler works too`, async () => {
		await open();
		press('[data-join]');
		await expect.poll(shown).toEqual(['0 of 2', '0', '0']);
		press('li:last-child [data-from-child]');
		await expect.poll(shown).toEqual(['1 of 2', '1', '1']);
	});
}
