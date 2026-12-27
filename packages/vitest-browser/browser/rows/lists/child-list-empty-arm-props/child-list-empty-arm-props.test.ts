import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../../src/index.ts';
import { FixedPage } from './fixed-page.tsui';
import { RowsPage } from './rows-page.tsui';

afterEach(cleanup);

const lists = () => [...document.querySelectorAll('ul')].map((list) => list.textContent);
const press = (name: string, at = 0) => document.querySelectorAll<HTMLElement>(`[data-${name}]`)[at]!.click();

test.each([
	['CSR', () => render(RowsPage)],
	['SSR', () => renderSSR(RowsPage)],
] as const)('%s: @empty words that show a prop of the row around the list leave and come back with it', async (_, mount) => {
	await mount();
	await expect.poll(lists).toEqual(['No fiction', 'dune']);
	press('add');
	await expect.poll(lists).toEqual(['emma', 'dune']);
	press('clear', 1);
	await expect.poll(lists).toEqual(['emma', 'No travel']);
	press('rename');
	press('clear');
	await expect.poll(lists).toEqual(['No old fiction', 'No old travel']);
});

test.each([
	['CSR', () => render(FixedPage)],
	['SSR', () => renderSSR(FixedPage)],
] as const)('%s: @empty shows a prop that never changes', async (_, mount) => {
	await mount();
	press('clear');
	await expect.poll(lists).toEqual(['No books']);
});
