import { afterEach, describe, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

describe.each([
	['CSR', () => render(Page)],
	['SSR', () => renderSSR(Page)],
])('%s', (_, show) => {
	const open = async (name: string) => {
		const { container } = await show();
		const rows = () => [...container.querySelectorAll<HTMLElement>(`[data-list="${name}"] li`)];
		const press = (button: string) => container.querySelector<HTMLElement>(`[data-${button}]`)!.click();
		return { container, rows, press, texts: () => rows().map((row) => row.textContent) };
	};
	const use = async (row: HTMLElement) => {
		const count = row.querySelector<HTMLElement>('[data-count]')!;
		count.click();
		await expect.poll(() => count.textContent).toBe('1');
		row.querySelector('input')!.value = 'typed';
		return () => {
			expect(row.querySelector('[data-count]')).toBe(count);
			expect(row.querySelector('input')!.value).toBe('typed');
		};
	};

	test.each([
		['markup', (name: string) => `open ${name}`],
		['component', (name: string) => `${name} 0`],
		['switch', (name: string) => `open ${name}`],
		['beside text', (name: string) => `open${name}`, (name: string) => `shut${name}`],
		['handler', (name: string) => `open ${name}`],
		['handed in', (name: string) => `${name} 0`],
	])('%s: a row whose item changes its own @if keeps its elements, text and state', async (list, opened, shut = () => 'shut') => {
		const page = await open(list);
		const row = page.rows()[0]!;
		const kept = await use(row);

		page.press('flip');
		await expect.poll(page.texts).toEqual([`1${opened('Ann')}`, `0${opened('Bo')}`]);
		page.press('rename');
		await expect.poll(page.texts).toEqual([`1${opened('Ann!')}`, `0${opened('Bo!')}`]);
		page.press('flip-in-place');
		await expect.poll(page.texts).toEqual([`1${shut('Ann!')}`, `0${opened('Bo!')}`]);
		page.press('flip-and-rename');
		await expect.poll(page.texts).toEqual([`1${opened('Ann!?')}`, `0${shut('Bo!?')}`]);
		page.press('reverse');
		page.press('flip');
		await expect.poll(page.texts).toEqual([`0${shut('Bo!?')}`, `1${shut('Ann!?')}`]);
		expect(page.rows()[1]).toBe(row);
		kept();
	});

	test.each(['beside text', 'component', 'markup'])('%s: a change undone before the page is updated leaves nothing behind', async (list) => {
		const page = await open(list);
		const kept = await use(page.rows()[0]!);
		page.press('rename');
		await expect.poll(() => page.texts()[1]).toContain('Bo!');
		const before = page.texts();
		page.press('undone');
		await expect.poll(() => page.container.querySelector('[data-pressed]')!.textContent).toBe('.');
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(page.texts()).toEqual(before);
		kept();
	});

	test('a row added in the browser keeps them too', async () => {
		const page = await open('component');
		page.press('add');
		await expect.poll(() => page.texts()[2]).toBe('0shut');
		const kept = await use(page.rows()[2]!);
		page.press('flip-c');
		await expect.poll(() => page.texts()[2]).toBe('1Cy 0');
		kept();
	});

	test('a component in the arm keeps its state while the arm stays, and starts over when the arm opens again', async () => {
		const page = await open('component');
		const badge = page.rows()[1]!.querySelector<HTMLElement>('[data-badge]')!;
		badge.click();
		await expect.poll(() => badge.textContent).toBe('Bo 1');
		page.press('flip');
		await expect.poll(page.texts).toEqual(['0Ann 0', '0Bo 1']);
		expect(page.rows()[1]!.querySelector('[data-badge]')).toBe(badge);
		page.press('flip-and-rename');
		await expect.poll(page.texts).toEqual(['0shut', '0shut']);
		page.press('flip-and-rename');
		await expect.poll(page.texts).toEqual(['0Ann?? 0', '0Bo?? 0']);
	});

	test('an element an arm brings in answers its first press, with the new item', async () => {
		const page = await open('handler');
		page.press('flip-and-rename');
		await expect.poll(page.texts).toEqual(['0open Ann?', '0shut']);
		page.rows()[0]!.querySelector<HTMLElement>('[data-say]')!.click();
		await expect.poll(() => page.container.querySelector('[data-pressed]')!.textContent).toBe('Ann?');
	});

	test('page state and the item each change the arm, and together leave the same arm with the new item', async () => {
		const page = await open('page state too');
		const kept = await use(page.rows()[0]!);
		expect(page.texts()).toEqual(['1other Ann', '0same Bo']);
		page.press('trade');
		await expect.poll(page.texts).toEqual(['1other Ann~', '0same Bo~']);
		page.press('all');
		await expect.poll(page.texts).toEqual(['1same Ann~', '0other Bo~']);
		page.press('flip');
		await expect.poll(page.texts).toEqual(['1other Ann~', '0other Bo~']);
		page.press('rename');
		await expect.poll(page.texts).toEqual(['1other Ann~!', '0other Bo~!']);
		kept();
	});
});
