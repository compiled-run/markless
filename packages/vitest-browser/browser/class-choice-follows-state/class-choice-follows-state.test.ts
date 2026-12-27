import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const shown = () =>
	Object.fromEntries(
		[...document.querySelectorAll<HTMLElement>('[data-at]')].map((place) => [place.dataset.at, place.className]),
	);
const PLACES = ['helper', 'not', 'both', 'argument', 'maybe', 'sure', 'const', 'direct', 'row'];
const every = (value: string) => Object.fromEntries(PLACES.map((place) => [place, value]));

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const)
	test(`${mode}: a class chosen between two names follows the state its test works out`, async () => {
		await open();
		expect(shown()).toEqual(every('no'));
		const turn = document.querySelector<HTMLElement>('[data-turn]')!;
		turn.click();
		await expect.poll(shown).toEqual(every('yes'));
		turn.click();
		await expect.poll(shown).toEqual(every('no'));
	});
