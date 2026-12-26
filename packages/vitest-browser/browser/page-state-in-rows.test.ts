import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Basket from './page-state-in-rows/basket.tsui';

afterEach(() => cleanup());

async function rowsFollowPageState(root: ParentNode) {
	const rows = () => [...root.querySelectorAll('li')].map((li) => li.textContent);
	const press = (name: string) => root.querySelector<HTMLElement>(`[data-${name}]`)!.click();
	await expect.poll(rows).toEqual(['pear kg none 2', 'fig kg none 2']);
	press('unit');
	await expect.poll(rows).toEqual(['pear lb none 2', 'fig lb none 2']);
	press('pick');
	await expect.poll(rows).toEqual(['pear lb pear 2', 'fig lb pear 2']);
	press('add');
	await expect.poll(rows).toEqual(['pear lb pear 3', 'fig lb pear 3', 'plum lb pear 3']);
	press('clear');
	await expect.poll(rows).toEqual(['no fruit, sold by lb']);
	press('unit');
	await expect.poll(rows).toEqual(['no fruit, sold by kg']);
}

test('CSR: text in a row and in @empty follows the page state it shows', async () => {
	await rowsFollowPageState((await render(Basket)).container);
});

test('SSR: text in a row and in @empty follows the page state it shows', async () => {
	await rowsFollowPageState((await renderSSR(Basket)).container);
});
