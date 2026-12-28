import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import AddedPage from './nested-row-components/added.tsui';
import AnsweredCardsPage from './nested-row-components/answered-cards.tsui';
import BesidePage from './nested-row-components/beside-page.tsui';
import FamilyRowsPage from './nested-row-components/family-page.tsui';
import FlatPage from './nested-row-components/flat.tsui';
import ImportedPage from './nested-row-components/imported.tsui';
import InnerListPage from './nested-row-components/inner-list.tsui';
import LateCardsPage from './nested-row-components/late-cards.tsui';
import NamedCardsPage from './nested-row-components/named-cards.tsui';
import CardsPage from './nested-row-components/one-list-of-cards.tsui';
import OuterReadsPage from './nested-row-components/outer-reads.tsui';
import RowedChainPage from './nested-row-components/rowed-chain.tsui';
import WrappedPage from './nested-row-components/wrapped.tsui';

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

async function addedRowHoldsAWidget(container: HTMLElement) {
	container.querySelector<HTMLElement>('[data-add]')!.click();
	await expect.poll(() => container.querySelectorAll('[data-row]').length).toBe(2);
	container.querySelector<HTMLElement>('[data-entry="b"]')!.click();
	await expect.poll(() => container.querySelector('[data-row="b"] [data-picked]')?.textContent).toBe('b');
	expect(container.querySelector('[data-row="a"] [data-picked]')?.textContent).toBe('');
	expect(
		[...container.querySelectorAll('[aria-pressed]')].map((one) => one.getAttribute('aria-pressed')),
	).toEqual(['false', 'true']);
	expect(container.querySelector('[data-row="b"] [data-tool]')?.textContent).toBe('alone');
}

test('CSR: a row added later may hold a widget, and a part whose own widget is nowhere on the page', async () => {
	await addedRowHoldsAWidget((await render(FamilyRowsPage)).container);
});

test('SSR: a row added later may hold a widget, and a part whose own widget is nowhere on the page', async () => {
	await addedRowHoldsAWidget((await renderSSR(FamilyRowsPage)).container);
});

async function addedWidgetsLeaveTheOthersAlone(container: HTMLElement) {
	const press = (selector: string) => container.querySelector<HTMLElement>(selector)!.click();
	const labels = () => [...container.querySelectorAll('[data-choice]')].map((one) => one.textContent);
	const current = () =>
		[...container.querySelectorAll('[aria-current="true"]')].map((one) => one.getAttribute('data-choice'));
	press('[data-add]');
	await expect.poll(labels).toEqual(['ex', 'why', 'zed', 'zed']);
	press('[data-grow]');
	await expect.poll(labels).toEqual(['ex', 'why', 'double', 'zed', 'zed']);
	press('[data-choice="w"]');
	await expect.poll(current).toEqual(['w']);
	press('li:last-child [data-choice="z"]');
	await expect.poll(current).toEqual(['w', 'z']);
	expect([...container.querySelectorAll('[data-picked]')].map((one) => one.textContent)).toEqual(['w', '', 'z']);
}

test('CSR: a widget in an added row leaves the parts of a widget beside the list with their own', async () => {
	await addedWidgetsLeaveTheOthersAlone((await render(BesidePage)).container);
});

test('SSR: a widget in an added row leaves the parts of a widget beside the list with their own', async () => {
	await addedWidgetsLeaveTheOthersAlone((await renderSSR(BesidePage)).container);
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

// A card's own list reads the card, which is the item of the row it stands in, and what the page passes beside it.
async function eachBarOpens(root: ParentNode, bars: readonly string[]) {
	await expect.poll(() => [...root.querySelectorAll<HTMLElement>('[data-bar]')].map((bar) => bar.dataset.bar)).toEqual(bars);
	for (const name of bars) {
		root.querySelector<HTMLElement>(`[data-bar="${name}"]`)!.click();
		await expect.poll(() => root.querySelector('output')!.textContent).toBe(name);
		await expect.poll(() => [...root.querySelectorAll<HTMLElement>('[aria-pressed=true]')].map((bar) => bar.dataset.bar)).toEqual([name]);
	}
}

for (const mode of ['CSR', 'SSR'] as const) {
	test(`${mode}: the rows of a component in a list row follow a value passed beside the row's item`, async () => {
		const root = await (mode === 'CSR' ? render(CardsPage) : renderSSR(CardsPage)).then(({ container }) => container);
		await eachBarOpens(root, ['a1', 'a2', 'aleft', 'aright', 'b1', 'bleft', 'bright']);
		root.querySelector<HTMLElement>('[data-more]')!.click();
		await eachBarOpens(root, ['a1', 'a2', 'a3', 'aleft', 'aright', 'b1', 'bleft', 'bright']);
	});

	test(`${mode}: the rows of a component in a list row show a member the component gave a name of its own`, async () => {
		const root = await (mode === 'CSR' ? render(NamedCardsPage) : renderSSR(NamedCardsPage)).then(({ container }) => container);
		await eachBarOpens(root, ['a1!', 'b1!']);
		root.querySelector<HTMLElement>('[data-more]')!.click();
		await eachBarOpens(root, ['a1!', 'a2!', 'b1!']);
		root.querySelector<HTMLElement>('[data-add]')!.click();
		await eachBarOpens(root, ['a1!', 'a2!', 'b1!', 'c1!']);
	});

	test(`${mode}: components in the nested rows of a computed list appear with it`, async () => {
		const root = await (mode === 'CSR' ? render(LateCardsPage) : renderSSR(LateCardsPage)).then(({ container }) => container);
		root.querySelector<HTMLElement>('[data-show]')!.click();
		await eachBarOpens(root, ['a1', 'a2', 'aleft', 'aright', 'b1', 'bleft', 'bright', 'c1', 'cleft', 'cright']);
	});

	test(`${mode}: the rows of a component in a list row still follow after the list is answered again`, async () => {
		const root = await (mode === 'CSR' ? render(AnsweredCardsPage) : renderSSR(AnsweredCardsPage)).then(({ container }) => container);
		const bars = ['a1', 'a2', 'b1', 'c1'];
		root.querySelector<HTMLElement>('[data-ask]')!.click();
		await expect.poll(() => root.querySelectorAll('[data-bar]').length).toBe(bars.length);
		root.querySelector<HTMLElement>('[data-ask]')!.click();
		await expect.poll(() => [...root.querySelectorAll('i')].map((note) => note.textContent)).toEqual(['again', 'again', 'again']);
		await eachBarOpens(root, bars);
	});
}
