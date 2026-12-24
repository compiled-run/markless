import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import AddedPage from './nested-row-components/added.tsrx';
import FlatPage from './nested-row-components/flat.tsrx';
import ImportedPage from './nested-row-components/imported.tsrx';
import InnerListPage from './nested-row-components/inner-list.tsrx';
import OuterReadsPage from './nested-row-components/outer-reads.tsrx';
import RowedChainPage from './nested-row-components/rowed-chain.tsrx';
import WrappedPage from './nested-row-components/wrapped.tsrx';

// A component placed inside nested keyed rows is one instance per row of every loop around it.
afterEach(() => cleanup());

async function eachInstanceKeepsItsRows(root: ParentNode, trigger: string, label: string) {
	for (const name of ['b-y', 'a-x', 'b-x', 'a-y']) {
		root.querySelector<HTMLElement>(`[${trigger}="${name}"]`)!.click();
		await expect
			.poll(() => root.querySelector(`[data-seen="${name}"]`)?.textContent)
			.toBe(`${label}:${name}`);
	}
}

test('CSR: a component two nested @for loops place handles its click', async () => {
	await eachInstanceKeepsItsRows((await render(FlatPage)).container, 'data-cell', 'cell');
});

test('SSR: a component two nested @for loops place handles its click', async () => {
	await eachInstanceKeepsItsRows((await renderSSR(FlatPage)).container, 'data-cell', 'cell');
});

test('CSR: a component in nested @for loops with an element between them', async () => {
	await eachInstanceKeepsItsRows((await render(WrappedPage)).container, 'data-cell', 'cell');
});

test('SSR: a component in nested @for loops with an element between them', async () => {
	await eachInstanceKeepsItsRows((await renderSSR(WrappedPage)).container, 'data-cell', 'cell');
});

test('CSR: an imported component two nested @for loops place', async () => {
	await eachInstanceKeepsItsRows((await render(ImportedPage)).container, 'data-cell', 'cell');
});

test('SSR: an imported component two nested @for loops place', async () => {
	await eachInstanceKeepsItsRows((await renderSSR(ImportedPage)).container, 'data-cell', 'cell');
});

test('CSR: a callback two components deep inside a constant @for row keeps its captures', async () => {
	await eachInstanceKeepsItsRows((await render(RowedChainPage)).container, 'data-press', 'leaf');
});

test('SSR: a callback two components deep inside a constant @for row keeps its captures', async () => {
	await eachInstanceKeepsItsRows((await renderSSR(RowedChainPage)).container, 'data-press', 'leaf');
});

// A nested row built or changed in the browser shows the row around it as the server would.
async function followsTheOuterRow({ container }: { readonly container: HTMLElement }) {
	const press = (name: string) => container.querySelector<HTMLElement>(`[data-${name}]`)!.click();
	const lists = () =>
		Object.fromEntries(
			Array.from(container.querySelectorAll<HTMLElement>('[data-list]'), (list) => [
				list.dataset.list,
				Array.from(list.querySelectorAll('[data-row]'), (row) => row.textContent),
			]),
		);
	const shows = (twoParts: string[], ownText: string[], arm: string[]) =>
		expect.poll(lists, { timeout: 2_000 }).toEqual({
			'two parts': twoParts,
			'one part': twoParts,
			'own text': ownText,
			'picked arm': arm,
		});
	await shows(['Ax'], ['A0x.'], ['?']);
	press('more');
	await shows(['Ax', 'Bx'], ['A0x.', 'B1x.'], ['?', '?']);
	press('pick');
	await shows(['Ax', 'Bx'], ['A0x.', 'B1x.'], ['A', 'B']);
	press('sub');
	await shows(['Ax', 'Ay', 'Bx'], ['A0x.', 'A0y.', 'B1x.'], ['A', 'A', 'B']);
	press('name');
	await shows(['Zx', 'Zy', 'Bx'], ['Z0x.', 'Z0y.', 'B1x.'], ['Z', 'Z', 'B']);
}

test('CSR: a component in a nested row shows the row around it', async () => {
	await followsTheOuterRow(await render(OuterReadsPage));
});

test('SSR: a component in a nested row shows the row around it', async () => {
	await followsTheOuterRow(await renderSSR(OuterReadsPage));
});

async function addedRowsStayApart(container: HTMLElement) {
	container.querySelector<HTMLElement>('[data-add]')!.click();
	await expect.poll(() => container.querySelectorAll('[data-press]').length).toBe(4);
	await eachInstanceKeepsItsRows(container, 'data-press', 'press');
	expect([...container.querySelectorAll('[data-seen]')].map((seen) => seen.textContent)).toEqual(
		['a-x', 'a-y', 'b-x', 'b-y'].map((cell) => `press:${cell}`),
	);
}

test('CSR: rows added later, each with its own list, keep their own state and props a component deeper', async () => {
	await addedRowsStayApart((await render(AddedPage)).container);
});

test('SSR: rows added later, each with its own list, keep their own state and props a component deeper', async () => {
	await addedRowsStayApart((await renderSSR(AddedPage)).container);
});

async function innerListReadsItsRow(container: HTMLElement) {
	const said = () => container.querySelector('output')!.textContent;
	const press = (selector: string) => container.querySelector<HTMLElement>(selector)!.click();
	press('[data-add]');
	await expect.poll(() => container.querySelectorAll('[data-choice="c-no"]').length).toBe(7);
	for (const id of ['b', 'c', 'a', 'e'])
		for (const button of container.querySelectorAll<HTMLElement>(`[data-choice="${id}-no"]`)) {
			press('[data-clear]');
			await expect.poll(said).toBe('');
			button.click();
			await expect.poll(said).toBe(`${id}:no`);
		}
	const last = [...container.querySelectorAll('[data-last]')].map((each) => each.textContent);
	expect(last).toEqual([...Array(12).fill('no'), '', 'no']);
}

test('CSR: a list inside a component in a row reads that row in its handlers and callbacks', async () => {
	await innerListReadsItsRow((await render(InnerListPage)).container);
});

test('SSR: a list inside a component in a row reads that row in its handlers and callbacks', async () => {
	await innerListReadsItsRow((await renderSSR(InnerListPage)).container);
});
