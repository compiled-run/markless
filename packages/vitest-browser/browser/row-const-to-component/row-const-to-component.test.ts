import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const press = (name: string) => document.querySelector<HTMLElement>(`[data-${name}]`)!.click();
const shown = () =>
	Object.fromEntries(
		[...document.querySelectorAll<HTMLElement>('[data-at]')].map((list) => [
			list.dataset.at,
			[...list.querySelectorAll('b')].map((value) => value.textContent).join(' '),
		]),
	);
const start = {
	plain: '7 8',
	page: '2 2',
	chain: '15 17',
	parts: '8 10',
	around: '8 9',
	inside: '8 9',
	imported: '8 9',
	bare: '8 9',
};
const added = {
	plain: '7 8 9',
	page: '2 2 2',
	chain: '15 17 19',
	parts: '8 10 12',
	around: '8 9 10',
	inside: '8 9 10',
	imported: '8 9 10',
	bare: '8 9 10',
};
const changed = {
	plain: '70 8 9',
	page: '2 2 2',
	chain: '141 17 19',
	parts: '71 10 12',
	around: '71 9 10',
	inside: '71 9 10',
	imported: '71 9 10',
	bare: '71 9 10',
};

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const) {
	test(`${mode}: a component in a row shows a const of the row, also in new and changed rows`, async () => {
		await open();
		await expect.poll(shown).toEqual(start);
		press('add');
		await expect.poll(shown).toEqual(added);
		press('change');
		await expect.poll(shown).toEqual(changed);
		press('unit');
		await expect.poll(shown).toEqual({ ...changed, page: '3 3 3' });
	});

	test(`${mode}: a component whose const changes keeps its element and its own state`, async () => {
		await open();
		await expect.poll(shown).toEqual(start);
		const count = document.querySelector<HTMLElement>('[data-at="chain"] [data-count]')!;
		count.click();
		await expect.poll(() => count.textContent).toBe('15!');
		press('change');
		await expect
			.poll(() => document.querySelector('[data-at="chain"] [data-count]')!.textContent)
			.toBe('141!');
		expect(document.querySelector('[data-at="chain"] [data-count]')).toBe(count);
	});
}
