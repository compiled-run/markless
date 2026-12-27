import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../../src/index.ts';
import Classes from './classes.tsui';
import Text from './text.tsui';

afterEach(() => cleanup());

async function classFollows(root: ParentNode) {
	const on = (by: string) =>
		[...root.querySelectorAll(`[data-by="${by}"] li`)].filter((li) => li.className === 'on').map((li) => li.textContent);
	const all = () => ['id', 'team', 'two classes'].map(on);
	const press = (name: string) => root.querySelector<HTMLElement>(`[data-${name}]`)!.click();
	await expect.poll(all).toEqual([['Ann'], ['Ann'], ['Ann']]);
	press('next');
	await expect.poll(all, 'page state alone').toEqual([['Bo'], ['Bo'], ['Bo']]);
	press('both');
	await expect.poll(all, 'page state and the list in one press').toEqual([['Ann!'], ['Ann!'], ['Ann!']]);
	press('swap');
	await expect.poll(all, 'the item alone').toEqual([['Ann!'], ['Bo!'], ['Bo!']]);
	press('field');
	await expect.poll(all, 'one field of the item').toEqual([['Ann!'], [], []]);
	press('add');
	await expect.poll(all, 'a new row').toEqual([['Cy'], ['Cy'], ['Cy']]);
	press('next');
	await expect.poll(all, 'no row').toEqual([[], [], []]);
}

test('CSR: a class in a row follows the page state and the item it compares', async () => {
	await classFollows((await render(Classes)).container);
});

test('SSR: a class in a row follows the page state and the item it compares', async () => {
	await classFollows((await renderSSR(Classes)).container);
});

async function textFollows(root: ParentNode) {
	const rows = () => [...root.querySelectorAll('li')].map((li) => li.textContent);
	const press = (name: string) => root.querySelector<HTMLElement>(`[data-${name}]`)!.click();
	await expect.poll(rows).toEqual(['Ann Oslo', 'Bo Bonn']);
	for (const [button, shown] of [
		['one', ['Ann Oslo', 'Bea Bonn']],
		['deep', ['Ann Oslo', 'Bea Rome']],
		['every', ['Ann! Oslo', 'Bea! Rome']],
		['helper', ['Ann!? Oslo', 'Bea! Rome']],
		['copy', ['Al Oslo', 'Bea! Rome']],
		['push', ['Abe Oslo', 'Bea! Rome', 'Cy Cork']],
		['own', ['own Oslo', 'Bea! Rome', 'Cy Cork']],
	] as const) {
		press(button);
		await expect.poll(rows, button).toEqual(shown);
	}
}

test('CSR: text in a row follows a change made inside its item', async () => {
	await textFollows((await render(Text)).container);
});

test('SSR: text in a row follows a change made inside its item', async () => {
	await textFollows((await renderSSR(Text)).container);
});
