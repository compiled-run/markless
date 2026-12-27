import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { cleanup, render, renderSSR } from '../../../../src/index.ts';
import PickedPage from './picked-page.tsui';
import HandedPage from './handed-page.tsui';
import LoadedPage from './loaded-page.tsui';

// The selected-row pattern the lists page recommends: the row gets plain props and works out `active` and its id itself.
afterEach(cleanup);

const poll = { timeout: 2_000 };
const rows = () => Array.from(document.querySelectorAll('li'), (row) => [row.id, row.className]);

async function picksB() {
	await expect.poll(rows, poll).toEqual([['item-a', 'on'], ['item-b', '']]);
	await userEvent.click(document.querySelector<HTMLElement>('[data-pick]')!);
	await expect.poll(rows, poll).toEqual([['item-a', ''], ['item-b', 'on']]);
}

test('CSR: a row over a state list follows the picked row', async () => {
	await render(PickedPage);
	await picksB();
});
test('SSR: a row over a state list follows the picked row', async () => {
	await renderSSR(PickedPage);
	await picksB();
});
test('CSR: a row over a loaded list follows the picked row', async () => {
	await render(LoadedPage);
	await picksB();
});
test('SSR: a row over a loaded list follows the picked row', async () => {
	await renderSSR(LoadedPage);
	await picksB();
});

const shown = () =>
	Array.from(document.querySelectorAll('li'), (row) =>
		Array.from(row.children, (child) => child.textContent),
	);

async function newRowShowsOwnersProps() {
	expect(shown()).toEqual([['0', 'F', 'made', 'madea', 'D?', 'Fa']]);
	await userEvent.click(document.querySelector<HTMLElement>('[data-add]')!);
	await expect.poll(() => shown()[1], poll).toEqual(['0', 'F', 'made', 'madeb', 'D?', 'Fb']);
	await userEvent.click(document.querySelector<HTMLElement>('[data-hit]')!);
	await expect.poll(() => shown().map((row) => row[0]), poll).toEqual(['1', '1']);
}

test('CSR: a new row hands its components what the list was given', async () => {
	await render(HandedPage);
	await newRowShowsOwnersProps();
});
test('SSR: a new row hands its components what the list was given', async () => {
	await renderSSR(HandedPage);
	await newRowShowsOwnersProps();
});
