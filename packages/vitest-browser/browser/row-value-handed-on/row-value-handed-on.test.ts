import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
const shown = () =>
	Object.fromEntries(
		[...document.querySelectorAll<HTMLElement>('[data-at]')].map((list) => [
			list.dataset.at,
			[...list.children].map((row) => row.textContent).join('|'),
		]),
	);

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const) {
	test(`${mode}: a row's component hands such a value on, and an @if in its children is drawn once`, async () => {
		await open();
		const first = { direct: 'ann*|bob|cat', files: 'ann*|bob|cat', own: 'ann|bob*|cat', through: 'ann*|bob|cat', card: 'annx|bob|cat' };
		await expect.poll(shown).toEqual(first);
		const third = { ...first, direct: 'ann|bob|cat*', files: 'ann|bob|cat*', through: 'ann|bob|cat*', card: 'ann|bob|catx' };
		press('[data-at="direct"] li:nth-child(3)');
		await expect.poll(shown).toEqual(third);
		press('[data-at="through"] li:nth-child(1)');
		await expect.poll(shown).toEqual(first);
		press('[data-next]');
		const second = { ...first, direct: 'ann|bob*|cat', files: 'ann|bob*|cat', through: 'ann|bob*|cat', card: 'ann|bobx|cat' };
		await expect.poll(shown).toEqual(second);
		press('[data-toggle]');
		await expect.poll(shown).toEqual({ ...second, own: 'ann*|bob|cat*' });
		press('[data-next]');
		await expect.poll(shown).toEqual({ ...third, own: 'ann*|bob|cat*' });
	});
}
