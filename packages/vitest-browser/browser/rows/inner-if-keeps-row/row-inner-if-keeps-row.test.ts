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
		const rows = () => [...container.querySelectorAll<HTMLElement>(`[data-list="${name}"] > *`)];
		return {
			container,
			rows,
			press: (button: string) => container.querySelector<HTMLElement>(`[data-${button}]`)!.click(),
			texts: () => rows().map((row) => row.textContent),
		};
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

	type Shown = (count: string, content: string) => string;
	const after: Shown = (count, content) => count + content;
	test.each<[string, Shown, ((name: string) => string)?]>([
		['after', after],
		['before', (count, content) => content + count],
		['imported', after],
		['two of them', (count, content) => content + count + content],
		['a component in it', after, (name) => name],
		["in the row's own", after],
		['inside the only component', after],
		['the row is the component', after],
		["the component's own state", after],
	])('%s: an @if below the row changes with the item, and the rest of the row stays', async (list, text, opened = (name) => `open ${name}`) => {
		const page = await open(list);
		const row = page.rows()[0]!;
		const kept = await use(row);
		page.press('flip');
		await expect.poll(page.texts).toEqual([text('1', opened('Ann')), text('0', 'shut')]);
		page.press('rename');
		await expect.poll(page.texts).toEqual([text('1', opened('Ann!')), text('0', 'shut')]);
		page.press('both');
		await expect.poll(page.texts).toEqual([text('1', 'shut'), text('0', opened('Bo!?'))]);
		page.press('twice');
		await expect.poll(page.texts).toEqual([text('1', 'shut'), text('0', opened('Bo!?~'))]);
		page.press('reverse');
		page.press('flip');
		await expect.poll(page.texts).toEqual([text('0', 'shut'), text('1', opened('Ann!?~'))]);
		expect(page.rows()[1]).toBe(row);
		kept();
		row.querySelector<HTMLElement>('[data-count]')!.click();
		await expect.poll(() => page.texts()[1]).toBe(text('2', opened('Ann!?~')));
	});

	test('a field beside the only component of the row keeps typed text', async () => {
		const page = await open('alone');
		const field = page.rows()[0]!.querySelector('input')!;
		field.value = 'typed';
		page.press('flip');
		await expect.poll(page.texts).toEqual(['open Ann', 'shut']);
		expect(page.rows()[0]!.querySelector('input')).toBe(field);
		expect(field.value).toBe('typed');
	});

	test.each([
		['inside another', ['1vip open', '0vip shut']],
		['straight inside another', ['1openvip', '0shutvip']],
	])('%s: an @if in the same component changes without the outer content', async (list, texts) => {
		const page = await open(list);
		const kept = await use(page.rows()[0]!);
		const outer = page.rows()[0]!.querySelector('p')!;
		page.press('flip');
		await expect.poll(() => page.texts().map((text) => text!.replace(' vip', 'vip'))).toEqual(texts);
		expect(page.rows()[0]!.querySelector('p')).toBe(outer);
		kept();
	});

	test('page state still opens and closes the @if around one that followed the item', async () => {
		const page = await open("in the row's own");
		const kept = await use(page.rows()[0]!);
		page.press('flip');
		await expect.poll(page.texts).toEqual(['1open Ann', '0shut']);
		page.press('shown');
		await expect.poll(page.texts).toEqual(['1', '0']);
		page.press('flip');
		page.press('shown');
		await expect.poll(page.texts).toEqual(['1shut', '0open Bo']);
		kept();
	});

	test('a component beside it with state follows its own changed prop at once', async () => {
		const page = await open('a prop beside');
		const row = page.rows()[1]!;
		row.querySelector<HTMLElement>('[data-count]')!.click();
		await expect.poll(page.texts).toEqual(['0shut', '11open Bo']);
		page.press('flip');
		await expect.poll(page.texts).toEqual(['10open Ann', '1shut']);
		expect(page.rows()[1]).toBe(row);
	});

	test('a button the @if brings in answers its press with the new item', async () => {
		const page = await open('handler');
		page.press('both');
		await expect.poll(page.texts).toEqual(['0open Ann?', '0shut']);
		page.rows()[0]!.querySelector<HTMLElement>('[data-say]')!.click();
		await expect.poll(() => page.container.querySelector('output')!.textContent).toBe('Ann?');
	});
});
