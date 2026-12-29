import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const press = (name: string) => document.querySelector<HTMLElement>(`[data-${name}]`)!.click();
const output = () => document.querySelector('output')!.textContent;
const shown = () =>
	Object.fromEntries(
		[...document.querySelectorAll<HTMLElement>('[data-at]')].map((list) => [
			list.dataset.at,
			[...list.querySelectorAll('li')]
				.map(
					(row) =>
						row.textContent!.replace(/\s/g, '') || `${row.title}:${row.classList[0]}`,
				)
				.join(' '),
		]),
	);

function expected(titles: ReadonlyArray<string>, name: string, chosen: string) {
	const rows = titles.join(' ');
	const each = (show: (title: string) => string) => titles.map(show).join(' ');
	return {
		text: rows,
		worked: rows.toUpperCase(),
		attribute: each((title) => `${title}:${title}`),
		parts: rows,
		computed: rows,
		component: rows,
		children: rows,
		condition: each((title) => (title === 'a' || title === 'x' ? title : '-')),
		press: rows,
		branch: each((title) => name + title),
		other: each(() => chosen),
		function: each((title) => `${title}${name}!`),
		page: String(titles.length),
	};
}

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const)
	test(`${mode}: a const of a row or an @if with the name of a page state keeps its own value`, async () => {
		await open();
		await expect.poll(shown).toEqual(expected(['a', 'b'], 'page', '-'));
		expect(output()).toBe('page 4 -');
		press('add');
		await expect.poll(shown).toEqual(expected(['a', 'b', 'c'], 'page', '-'));
		press('change');
		await expect.poll(shown).toEqual(expected(['x', 'b', 'c'], 'page', '-'));
		press('rename');
		await expect.poll(shown).toEqual(expected(['x', 'b', 'c'], 'later', '-'));
		press('press');
		await expect.poll(shown).toEqual(expected(['x', 'b', 'c'], 'later', 'x'));
		expect(output()).toBe('later 5 x');
	});
