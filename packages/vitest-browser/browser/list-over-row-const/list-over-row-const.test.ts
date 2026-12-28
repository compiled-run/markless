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
				.map((row) => [...row.querySelectorAll('b')].map((tag) => tag.textContent).join(''))
				.join(' '),
		]),
	);
const every = (tags: string) => ({
	plain: tags,
	parts: tags,
	press: tags,
	component: tags,
});
const start = {
	...every('ab c'),
	call: 'ab c',
	called: 'ab c',
	chain: 'a c',
	page: 'x1 x2',
	shared: 'x x',
	branch: 'ab ',
};
const added = {
	...every('ab c def'),
	call: 'ab c de',
	called: 'ab c de',
	chain: 'a c def',
	page: 'x1 x2 x3',
	shared: 'x x x',
	branch: 'ab  def',
};
const changed = {
	...every('zby c def'),
	call: 'zb c de',
	called: 'zb c de',
	chain: 'zy c def',
	page: 'x1 x2 x3',
	shared: 'x x x',
	branch: 'zby  def',
};
const moved = {
	...changed,
	chain: 'zby  def',
	page: 'x1w1 x2w2 x3w3',
	shared: 'xw xw xw',
};

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const) {
	test(`${mode}: a list in a row runs over a const of that row, also in new and changed rows`, async () => {
		await open();
		await expect.poll(shown).toEqual(start);
		press('add');
		await expect.poll(shown).toEqual(added);
		press('change');
		await expect.poll(shown).toEqual(changed);
		press('page');
		await expect.poll(shown).toEqual(moved);
	});

	test(`${mode}: a handler in such a list gets its own item, also in a new row`, async () => {
		await open();
		await expect.poll(shown).toEqual(start);
		press('add');
		await expect.poll(shown).toEqual(added);
		const tags = document.querySelectorAll<HTMLElement>('[data-at="press"] b');
		tags[1]!.click();
		await expect.poll(() => document.querySelector('output')!.textContent).toBe('1b');
		tags[5]!.click();
		await expect.poll(() => document.querySelector('output')!.textContent).toBe('3f');
	});
}
