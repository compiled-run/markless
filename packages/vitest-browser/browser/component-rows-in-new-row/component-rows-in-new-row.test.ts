import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const press = (name: string) => document.querySelector<HTMLElement>(`[data-${name}]`)!.click();
const shown = () =>
	Object.fromEntries(
		[...document.querySelectorAll<HTMLElement>('[data-at]')].map((list) => [
			list.dataset.at,
			[...list.querySelectorAll('li')]
				.map((row) => row.textContent!.replace(/\s/g, ''))
				.join(' '),
		]),
	);

function expected(labels: string, rows: number) {
	const each = (inner: string) => Array.from({ length: rows }, () => inner).join(' ');
	const twice = [...labels].map((label) => label + label).join('');
	return {
		bare: each(labels),
		wrapped: each(labels),
		two: each(twice),
		counting: each(labels),
		opened: each(labels),
	};
}

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const) {
	test(`${mode}: a list over page state inside a row is filled in rows added later`, async () => {
		await open();
		await expect.poll(shown).toEqual(expected('ab', 1));
		press('add');
		await expect.poll(shown).toEqual(expected('ab', 2));
		press('first');
		await expect.poll(shown).toEqual(expected('ab', 3));
		press('tag');
		await expect.poll(shown).toEqual(expected('abc', 3));
		press('name');
		await expect.poll(shown).toEqual(expected('xbc', 3));
		press('add');
		await expect.poll(shown).toEqual(expected('xbc', 4));
	});

	test(`${mode}: presses that follow at once, while new rows are still being drawn, all arrive`, async () => {
		await open();
		await expect.poll(shown).toEqual(expected('ab', 1));
		press('add');
		press('tag');
		press('first');
		press('name');
		await Promise.resolve();
		press('add');
		await expect.poll(shown).toEqual(expected('xbc', 4));
		press('add');
		await new Promise((settled) => setTimeout(settled));
		press('add');
		await expect.poll(shown).toEqual(expected('xbc', 6));
	});

	test(`${mode}: a component in such a new row keeps its state while the list around it grows`, async () => {
		await open();
		await expect.poll(shown).toEqual(expected('ab', 1));
		press('add');
		await expect.poll(shown).toEqual(expected('ab', 2));
		const added = () =>
			document.querySelectorAll<HTMLElement>(
				'[data-at="counting"] li:last-child [data-count]',
			);
		const first = added()[0]!;
		first.click();
		await expect.poll(() => first.textContent).toBe('a!');
		press('tag');
		await expect.poll(() => added().length).toBe(3);
		expect(added()[0]).toBe(first);
		expect(first.textContent).toBe('a!');
	});
}
