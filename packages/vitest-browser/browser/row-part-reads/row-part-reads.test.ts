import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import { Page } from './page.tsui';

afterEach(() => cleanup());

const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
const sections = () => [...document.querySelectorAll<HTMLElement>('[data-at]')];
const shown = () =>
	Object.fromEntries(
		sections().map((list) => [
			list.dataset.at,
			[...list.children].map((row) => [row.textContent, ...[...row.querySelectorAll('li')].map((li) => li.title)].join(' ')),
		]),
	);

const expected = (a: string, open: boolean) => {
	const pairs = a === '0' ? { a } : { a, b: 'n' };
	const values = Object.values(pairs);
	const both = (row: (none: boolean) => string) => [row(open), row(!open)];
	const list = (item: (name: string, value: string) => string) => [Object.entries(pairs).map(([name, value]) => item(name, value)).join(''), ...values].join(' ');
	const kinds = {
		text: both((none) => `${values.join()}${none ? `none of ${values.length}` : 'x'}`),
		list: both(() => list((name, value) => name + value)),
		arms: both((none) => list((name, value) => (none ? name + value : value + name))),
	};
	return { ...kinds, 'far-text': kinds.text, 'far-list': kinds.list, 'far-arms': kinds.arms, further: kinds.arms };
};

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const)
	test(`${mode}: what a component in a row's component works out follows the item`, async () => {
		await open();
		expect(shown()).toEqual(expected('0', true));
		const fields = [...document.querySelectorAll('input')];
		press('[data-next]');
		await expect.poll(shown).toEqual(expected('01', true));
		press('[data-flip]');
		await expect.poll(shown).toEqual(expected('01', false));
		press('[data-next]');
		await expect.poll(shown).toEqual(expected('011', false));
		press('[data-flip]');
		press('[data-next]');
		await expect.poll(shown).toEqual(expected('0111', true));
		expect(fields.filter((field) => !field.isConnected)).toEqual([]);
	});
