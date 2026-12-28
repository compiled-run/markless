import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const press = (name: string) => document.querySelector<HTMLElement>(`[data-${name}]`)!.click();
const shown = () =>
	Object.fromEntries(
		[...document.querySelectorAll<HTMLElement>('[data-at]')].map((list) => [list.dataset.at, list.textContent!.replace(/\s/g, '')]),
	);
const start = {
	plain: 'ab',
	wrapped: 'ab',
	counting: 'a0b0',
	opening: 'ab',
	two: 'aa0bb0',
	arm: 'ab',
	nested: 'aab',
	constant: 'xy',
	handed: 'ab',
};

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const) {
	test(`${mode}: a row's component follows a value that reads the row and page state together`, async () => {
		await open();
		await expect.poll(shown).toEqual(start);
		press('select');
		const selected = { ...start, plain: 'ab*', counting: 'a0b*0', opening: 'ab*', two: 'aa0b*b0', arm: 'ab*', constant: 'xy*', handed: 'ab*' };
		await expect.poll(shown).toEqual(selected);
		press('pick');
		const picked = { ...selected, wrapped: 'a*b', two: 'aa*0b*b0' };
		await expect.poll(shown).toEqual(picked);
		press('part');
		await expect.poll(shown).toEqual({ ...start, wrapped: 'a*b', two: 'aa*0bb0', nested: 'aa*b' });
		press('add');
		await expect.poll(shown).toEqual({
			plain: 'c*ab',
			wrapped: 'ca*b',
			counting: 'c*0a0b0',
			opening: 'c*ab',
			two: 'c*c0aa*0bb0',
			arm: 'ab',
			nested: 'aab',
			constant: 'xy',
			handed: 'c*ab',
		});
	});

	test(`${mode}: the row that is chosen keeps its elements, its own state and focus`, async () => {
		await open();
		const button = () => document.querySelectorAll<HTMLElement>('[data-at="counting"] [data-count]')[1]!;
		await expect.poll(shown).toEqual(start);
		const before = button();
		before.focus();
		before.click();
		await expect.poll(() => button().textContent).toBe('b1');
		press('select');
		await expect.poll(() => button().textContent).toBe('b*1');
		expect(button().getAttribute('aria-pressed')).toBe('true');
		expect(button()).toBe(before);
		expect(document.activeElement).toBe(before);
	});
}
