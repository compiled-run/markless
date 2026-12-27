import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import IndexPage from './index-page.tsui';
import RefreshedRows from './refreshed-rows.tsui';
import TreePage from './tree-page.tsui';

// A row holding two components from another file, with page state in one and between them, grows and updates in place.
afterEach(cleanup);

const LOADS = { timeout: 3_000 };
const rows = () => [...document.querySelectorAll('ol li')].map((row) => row.textContent?.trim());
const click = (selector: string) => (document.querySelector(selector) as HTMLElement).click();

async function growsAndUpdates() {
	await expect.poll(rows, LOADS).toEqual(['1aa']);
	click('[data-more]');
	await expect.poll(rows, LOADS).toEqual(['1aa', '2aa']);
	click('[data-unit]');
	await expect.poll(rows, LOADS).toEqual(['10bb', '20bb']);
	click('[data-more]');
	await expect.poll(rows, LOADS).toEqual(['10bb', '20bb', '30bb']);
	expect([...document.querySelectorAll('ol b')].map((between) => between.getAttribute('title'))).toEqual(['b', 'b', 'b']);
}

test('CSR', async () => {
	await render(RefreshedRows);
	await growsAndUpdates();
});

test('SSR', async () => {
	await renderSSR(RefreshedRows);
	await growsAndUpdates();
});

// Whatever a row shows its index in, a moved row shows where it stands now, and what it holds keeps its state.
const lists = () =>
	Object.fromEntries(
		Array.from(document.querySelectorAll<HTMLElement>('[data-list]'), (list) => [
			list.dataset.list,
			Array.from(list.children, (row) => row.textContent),
		]),
	);

async function indexFollowsTheRow() {
	click('[data-count]');
	click('[data-own-count]');
	const shows = (ids: string, marked: boolean, counts: string) =>
		expect.poll(lists, LOADS).toEqual({
			'own text': [...ids].map((id, at) => `${id}-${at}`),
			'text beside a part': [...ids].map((id, at) => `${at}.${id}-`),
			'a part': [...ids].map((id, at) => id + at),
			'an arm page state picks': [...ids].map((id, at) => id + (marked ? at : '?')),
			'an arm the index picks': [...ids].map((id, at) => id + (at === 0 ? 'first' : at)),
			'projected text': [...ids].map((id, at) => id + at),
			'beside state': [...ids].map((id, at) => `${id}${counts[at]}-${at}`),
			'a part that is the row': [...ids].map((id, at) => `${id}${counts[at]}${at}${at + 1}`),
		});
	await shows('ab', false, '10');
	click('[data-mark]');
	await shows('ab', true, '10');
	click('[data-flip]');
	await shows('ba', true, '01');
	click('[data-more]');
	await shows('bac', true, '010');
}

test('index: CSR', async () => {
	await render(IndexPage);
	await indexFollowsTheRow();
});

test('index: SSR', async () => {
	await renderSSR(IndexPage);
	await indexFollowsTheRow();
});

// Each row holds a component and the recursive list itself, both from another file.
const tree = () => [...document.querySelectorAll('main em')].map((amount) => amount.textContent);

async function treeGrows() {
	await expect.poll(tree, LOADS).toEqual(['1', '11']);
	click('[data-add]');
	await expect.poll(tree, LOADS).toEqual(['1', '11', '2', '21']);
}

test('tree: CSR', async () => {
	await render(TreePage);
	await treeGrows();
});

test('tree: SSR', async () => {
	await renderSSR(TreePage);
	await treeGrows();
});
