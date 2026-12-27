import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const press = (name: string) => document.querySelector<HTMLElement>(`[data-${name}]`)!.click();
const shown = () =>
	Object.fromEntries(
		[...document.querySelectorAll<HTMLElement>('[data-at]')].map((place) => [place.dataset.at, place.textContent]),
	);
const NONE = { fallback: 'none', filtered: 'none', keys: 'none', switch: 'none', prop: 'none' };

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const)
	test(`${mode}: an @if and an @switch over a value worked out from state follow that state`, async () => {
		await open();
		expect(shown()).toEqual(NONE);
		press('order');
		await expect.poll(shown).toEqual({ fallback: 'some', filtered: 'none', keys: 'some', switch: 'one', prop: 'some' });
		press('done');
		await expect.poll(shown).toEqual({ fallback: 'some', filtered: 'some', keys: 'some', switch: 'one', prop: 'some' });
		press('more');
		await expect.poll(shown).toEqual({ fallback: 'some', filtered: 'some', keys: 'some', switch: 'some', prop: 'some' });
		press('cancel');
		await expect.poll(shown).toEqual(NONE);
	});
