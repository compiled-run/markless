import { afterEach, describe, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

describe.each([
	['CSR', () => render(Page)],
	['SSR', () => renderSSR(Page)],
])('%s', (_, show) => {
	const open = async (shape: string) => {
		const { container } = await show();
		const list = container.querySelector(`[data-shape="${shape}"]`)!;
		return {
			list,
			press: (button: string) => container.querySelector<HTMLElement>(`[data-${button}]`)!.click(),
			rows: () => [...list.children].map((row) => row.textContent),
		};
	};

	test.each([
		['markup', ''],
		['the row itself', ''],
		['deeper in the children', ''],
		['two components deep', ''],
		['component', ' 0'],
		['component with state', '', '0'],
	])('%s: an @if a row passes to its component as children follows the item', async (shape, state, after = '') => {
		const page = await open(shape);
		const shown = (name: string) => `${name}${state}${after}`;
		const shut = `shut${after}`;
		expect(page.rows()).toEqual([shut, shown('Bo')]);
		page.press('flip');
		await expect.poll(page.rows).toEqual([shown('Ann'), shut]);
		page.press('rename');
		await expect.poll(page.rows).toEqual([shown('Ann!'), shut]);
		page.press('add');
		await expect.poll(page.rows).toEqual([shown('Ann!'), shut, shown('Cy')]);
		page.press('flip');
		await expect.poll(page.rows).toEqual([shut, shown('Bo!'), shut]);
	});

	test('an @switch passed as children is drawn in a row added later', async () => {
		const page = await open('switch');
		expect(page.rows()).toEqual(['cooks', 'hosts']);
		page.press('add');
		await expect.poll(page.rows).toEqual(['cooks', 'hosts', 'cooks']);
	});

	test('a component in such an @if answers a press after its row opened, and in an added row', async () => {
		const page = await open('component');
		page.press('add');
		page.press('flip');
		await expect.poll(page.rows).toEqual(['Ann 0', 'shut', 'shut']);
		page.press('flip');
		await expect.poll(page.rows).toEqual(['shut', 'Bo 0', 'Cy 0']);
		for (const badge of page.list.querySelectorAll<HTMLElement>('[data-badge]')) badge.click();
		await expect.poll(page.rows).toEqual(['shut', 'Bo 1', 'Cy 1']);
	});
});
