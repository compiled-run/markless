import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

// Text a row puts between a component's tags follows the page, in the row's own elements and beside what its component keeps.

afterEach(() => cleanup());

type Row = { readonly id: number; readonly name: string; readonly parts: ReadonlyArray<string> };
const lists: Record<string, (who: string, many: number, row: Row, at: number) => string> = {
	own: (who) => who,
	bare: (who) => who,
	far: (who) => who,
	words: (who) => `hi ${who}!`,
	member: (who) => who,
	computed: (who) => who.toUpperCase(),
	worked: (who) => who.toUpperCase(),
	helper: (who) => `${who}!`,
	shared: (_, many) => `${many}`,
	sharedmixed: (_, many, { id }) => `${many + id}`,
	mixed: (who, _, { name }) => who + name,
	both: (who, _, { name }) => `${who} ${name}`,
	index: (who, _, __, at) => who + at,
	wrap: (who) => who,
	inner: (who) => who,
	deep: (who, _, { name }) => who + name,
	marked: (who, _, { id }) => (who === 'Bob' && id === 2 ? 'yes' : 'no'),
	beside: (who, _, { name }) => who + name,
	two: (who, _, { name }) => who + name,
	arm: (who) => who,
	nested: (who, _, { parts }) => parts.map((part) => who + part).join(''),
	keeps: (who, _, { id }) => `${who}${id === 3 ? 0 : 1}`,
	keepswords: (who, _, { id, name }) => `hi ${who}, ${name}${id === 3 ? 0 : 1}`,
	keepsbeside: (who, _, { id, name }) => `${who}${name} ${who}${id === 3 ? 0 : 1}`,
};

const press = (what: string) => document.querySelector<HTMLElement>(`[data-${what}]`)!.click();
const shown = () =>
	Object.fromEntries(Object.keys(lists).map((at) => [at, document.querySelector(`[data-at="${at}"]`)!.textContent]));
const expected = (who: string, many: number, rows: ReadonlyArray<Row>) =>
	Object.fromEntries(Object.entries(lists).map(([at, text]) => [at, rows.map((row, index) => text(who, many, row, index)).join('')]));

async function follows(): Promise<void> {
	const [x, y] = [{ id: 1, name: 'x', parts: ['p'] }, { id: 2, name: 'y', parts: ['q', 'r'] }];
	for (const count of document.querySelectorAll<HTMLElement>('[data-count]')) count.click();
	await vi.waitFor(() => expect(shown()).toEqual(expected('Ann', 1, [x, y])));
	// A served row of several components, or with an @if, may be built again.
	const kept = [...document.querySelectorAll('li:not([data-at="two"] *, [data-at="arm"] *), [data-count]')];
	press('change');
	await vi.waitFor(() => expect(shown()).toEqual(expected('Bob', 2, [x, y])));
	expect(kept.filter((element) => !element.isConnected)).toEqual([]);
	const z = { ...y, name: 'z' };
	press('item');
	await vi.waitFor(() => expect(shown()).toEqual(expected('Bob', 2, [x, z])));
	press('add');
	await vi.waitFor(() => expect(shown()).toEqual(expected('Bob', 2, [{ id: 3, name: 'w', parts: ['s'] }, x, z])));
}

test('browser: text a row gives its component follows the page', async () => {
	await render(Page);
	await follows();
});

test('server: text a row gives its component follows the page', async () => {
	await renderSSR(Page);
	await follows();
});
