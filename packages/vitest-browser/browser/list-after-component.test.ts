import { expect, test } from 'vitest';
import { render, renderSSR } from '../src/index.ts';
import Page from './list-after-component/page.tsui';

const orders = () => [
	{ id: 1, paid: false, name: 'ann', notes: ['n1'], items: [] as string[] },
	{ id: 2, paid: true, name: 'bob', notes: [] as string[], items: ['oil'] },
];
type Orders = ReturnType<typeof orders>;

const line = (...parts: ReadonlyArray<string | false | ReadonlyArray<string>>) =>
	parts.flat().filter(Boolean).join(' ');
const lists: Record<string, (order: Orders[number]) => string> = {
	ul: ({ name, items, paid }) => line(name, items, paid && 'paid'),
	ol: ({ name, items, paid }) => line(name, paid && 'on', items, paid && 'paid'),
	dl: ({ notes, items, paid }) => line(notes, items, paid && 'paid'),
	menu: ({ name, notes, items }) => line(notes, items, name),
	table: ({ notes, items, paid }) => line(notes, items.length ? items : 'none', paid && 'paid'),
	article: ({ name, notes, items, paid }) => line(name, notes, name, items, paid && 'paid'),
	section: ({ name, items }) => line(name, items, name),
	nav: ({ name, items, paid }) => line(items, paid && 'paid', name),
	aside: ({ items, paid }) => line(items, paid && 'paid'),
	// Its rows start with a text spelled like the comment that marks where the list starts.
	figure: ({ name, items, paid }) => line(name, items, paid && 'paid'),
};
const presses: Record<string, (orders: Orders) => void> = {
	item: ([first, second]) => {
		first!.items.push(`tea${first!.items.length}`);
		second!.items.unshift(`salt${second!.items.length}`);
	},
	note: ([first, second]) => {
		first!.notes.push('n2');
		second!.notes.push('n3');
	},
	paid: (all) => {
		for (const order of all) order.paid = !order.paid;
	},
	empty: ([, second]) => {
		second!.items = [];
	},
	row: (all) => {
		all.push({ id: 3, paid: true, name: 'cat', notes: ['n4'], items: ['rice'] });
	},
};
const shown = (container: Element) =>
	Object.keys(lists).map((list) => [
		list,
		...[...container.querySelectorAll(`${list} > *`)].map((row) =>
			[...row.children]
				.map((each) => each.textContent)
				.filter(Boolean)
				.join(' '),
		),
	]);

for (const [drawn, draw] of [
	['in the browser', () => render(Page)],
	['by the server', () => renderSSR(Page)],
] as const)
	test.each([
		[['item', 'note', 'paid', 'empty', 'row', 'item', 'paid']],
		[['paid', 'note', 'empty', 'item', 'row']],
		[['row', 'item', 'paid']],
	])(`a row's list after a component or another list keeps its place, drawn ${drawn}: %s`, async (order) => {
		const { container } = await draw();
		const model = orders();
		const expected = () => Object.entries(lists).map(([list, row]) => [list, ...model.map(row)]);
		expect(shown(container)).toEqual(expected());
		for (const name of order) {
			container.querySelector<HTMLButtonElement>(`[data-${name}]`)!.click();
			presses[name]!(model);
			await expect.poll(() => shown(container), { message: name }).toEqual(expected());
		}
	});
