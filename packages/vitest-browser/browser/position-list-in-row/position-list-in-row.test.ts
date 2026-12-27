import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const press = (name: string) => document.querySelector<HTMLElement>(`[data-${name}]`)!.click();
const shown = (at: string) =>
	[...document.querySelectorAll(`[data-at="${at}"]`)].map((list) =>
		[...list.querySelectorAll('b')].map((row) => row.textContent).join(),
	);

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const)
	test(`${mode}: a list keyed by position in another list's row follows outside state`, async () => {
		await open();
		expect([shown('letters'), shown('names')]).toEqual([['a,b', 'a,b'], ['TEA,JAM', 'TEA,JAM']]);
		press('name');
		await expect.poll(() => shown('letters')).toEqual(['x,y,z', 'x,y,z']);
		press('names');
		await expect.poll(() => shown('names')).toEqual(['RYE,JAM', 'RYE,JAM']);
		press('fewer');
		await expect.poll(() => [shown('letters'), shown('names')]).toEqual([['q', 'q'], ['OAT', 'OAT']]);
	});
