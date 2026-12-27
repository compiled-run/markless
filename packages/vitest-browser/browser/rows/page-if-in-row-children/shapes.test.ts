import { afterEach, describe, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from './shapes.tsui';

afterEach(() => cleanup());

// Per shape: the rows at first, with 1 chosen, with a row added, with the items open, with 2 chosen, and turned around.
const SHAPES: ReadonlyArray<readonly [shape: string, ...rows: ReadonlyArray<string>]> = [
	['switch', '0none 0none', '1Ann 0Bo', '1Ann 0Bo 0Cy', '1Ann 0Bo 0Cy', '1two 0two 0two', '0two 0two 1two'],
	['deeper', '0 0', '1Ann 0Bo', '1Ann 0Bo 0Cy', '1Ann 0Bo 0Cy', '1 0 0', '0 0 1'],
	['two components deep', '00 00', '10Ann 00Bo', '10Ann 00Bo 00Cy', '10Ann 00Bo 00Cy', '10 00 00', '00 00 10'],
	['two of them', '0 0', '1Ann 0Bo', '1Ann 0Bo 0Cy1', '1Ann1 0Bo1 0Cy', '12 02 0', '0 02 12'],
	['two components', '00 00', '1Ann0me 0Bo0', '1Ann0me 0Bo0 0Cy0', '1Ann0me 0Bo0 0Cy0', '10 00me 00', '00 00me 10'],
	["beside the row's own", '0 0', 'x1Ann x0Bo', 'x1Ann x0Bo x0Cy', 'x1Ann x0Bo x0Cy', '1 0 0', '0 0 1'],
	['holds a component', '0 0', '10in 00in', '10in 00in 00in', '10in 00in 00in', '1 0 0', '0 0 1'],
	['beside a button', '0say 0say', '1sayAnn 0sayBo', '1sayAnn 0sayBo 0sayCy', '1sayAnn 0sayBo 0sayCy', '1say 0say 0say', '0say 0say 1say'],
	['props of a list component', '0no 0no', '1Ann 0Bo', '1Ann 0Bo 0Cy', '1Ann 0Bo 0Cy', '1no 0no 0no', '0no 0no 1no'],
];

describe.each([
	['CSR', () => render(Page)],
	['SSR', () => renderSSR(Page)],
])('%s', (_, show) => {
	const open = async (shape: string) => {
		const { container } = await show();
		const list = container.querySelector(`[data-shape="${shape}"]`)!;
		return {
			list,
			said: () => container.querySelector('output')!.textContent,
			press: (button: string) => container.querySelector<HTMLElement>(`[data-${button}]`)!.click(),
			rows: () => [...list.children].map((row) => row.textContent).join(' '),
		};
	};

	test.each(SHAPES)('page state changes the @if of every row, and its component keeps its count: %s', async (shape, first, chosen, added, opened, second, reversed) => {
		const page = await open(shape!);
		expect(page.rows()).toBe(first);
		page.list.querySelector<HTMLElement>('[data-card]')!.click();
		page.press('choose');
		await expect.poll(page.rows).toBe(chosen);
		page.press('add');
		await expect.poll(page.rows).toBe(added);
		page.press('open');
		await expect.poll(page.rows).toBe(opened);
		page.press('choose');
		await expect.poll(page.rows).toBe(second);
		page.press('reverse');
		await expect.poll(page.rows).toBe(reversed);
	});

	test('a button beside the @if and one inside it answer once in every row, and in an added row', async () => {
		const page = await open('beside a button');
		page.press('choose');
		page.press('add');
		await expect.poll(page.rows).toBe('0sayAnn 0sayBo 0sayCy');
		for (const button of page.list.querySelectorAll<HTMLElement>('[data-say]')) button.click();
		await expect.poll(page.said).toBe('AnnAnn!BoBo!CyCy!');
	});
});
