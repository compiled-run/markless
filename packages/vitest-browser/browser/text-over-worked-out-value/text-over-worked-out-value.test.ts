import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const press = (name: string) => document.querySelector<HTMLElement>(`[data-${name}]`)!.click();
const shown = () =>
	Object.fromEntries(
		[...document.querySelectorAll<HTMLElement>('[data-at]')].map((place) => [
			place.dataset.at,
			place.title || place.textContent,
		]),
	);
const lines = (all: number, done: number, cheap: number, limit: number, highest: number, block: string) => ({
	fallback: `${all}`,
	filtered: `${done}`,
	named: `${cheap}`,
	beside: `${cheap} under ${limit}`,
	highest: `${highest}`,
	block,
	title: `${all}`,
	'child-fallback': `${all}`,
	'child-filtered': `${done}`,
});

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const)
	test(`${mode}: a text and an attribute over a value worked out from state follow that state`, async () => {
		await open();
		expect(shown()).toEqual(lines(0, 0, 0, 5, 0, ''));
		press('order');
		await expect.poll(shown).toEqual(lines(1, 0, 1, 5, 3, '1'));
		press('done');
		await expect.poll(shown).toEqual(lines(1, 1, 1, 5, 3, '1'));
		press('more');
		await expect.poll(shown).toEqual(lines(2, 1, 1, 5, 7, '1+2'));
		press('limit');
		await expect.poll(shown).toEqual(lines(2, 1, 2, 9, 7, '1+2'));
		press('cancel');
		await expect.poll(shown).toEqual(lines(0, 0, 0, 9, 0, ''));
	});
