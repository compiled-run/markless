import { afterEach, describe, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

describe.each([
	['CSR', () => render(Page)],
	['SSR', () => renderSSR(Page)],
])('%s', (_, show) => {
	describe.each(['children', 'own component', 'around'])('the @if in the way "%s"', (way) => {
		const open = async (shape: string) => {
			const { container } = await show();
			const list = container.querySelector(`[data-way="${way}"] [data-shape="${shape}"]`)!;
			return {
				container,
				list,
				press: (button: string) => container.querySelector<HTMLElement>(`[data-${button}]`)!.click(),
				rows: () => [...list.children].map((row) => row.textContent!.replace(/^\d+/, '')),
			};
		};

		test('page state changes it in every row, and in a row added later', async () => {
			const page = await open('page state');
			page.press('all');
			await expect.poll(page.rows).toEqual(['Ann', 'Bo', 'Cy']);
			page.press('add');
			await expect.poll(page.rows).toEqual(['Ann', 'Bo', 'Cy', 'Di']);
			page.press('all');
			await expect.poll(page.rows).toEqual(['shut', 'shut', 'shut', 'shut']);
		});

		test.each([
			'item and page state',
			// A row that is one @if around its component has no element of its own, which the build refuses.
			...(way === 'around' ? [] : ['row is the component']),
		])('the item and page state decide it: %s', async (shape) => {
			const page = await open(shape);
			page.press('choose');
			await expect.poll(page.rows).toEqual(['Ann', 'shut', 'shut']);
			page.press('add');
			page.press('choose');
			await expect.poll(page.rows).toEqual(['shut', 'Bo', 'shut', 'shut']);
		});

		// Around the component, content like this is refused by the build's other row warnings.
		if (way === 'around') return;

		test('the item decides it and it shows page state', async () => {
			const page = await open('page text');
			page.press('open');
			await expect.poll(page.rows).toEqual(['hi', 'hi', 'hi']);
			page.press('word');
			await expect.poll(page.rows).toEqual(['hi!', 'hi!', 'hi!']);
			page.press('add');
			await expect.poll(page.rows).toEqual(['hi!', 'hi!', 'hi!', 'hi!']);
		});

		test('it holds a button', async () => {
			const page = await open('press');
			page.press('open');
			await expect.poll(page.rows).toEqual(['pick', 'pick', 'pick']);
			page.list.children[1]!.querySelector<HTMLElement>('[data-pick]')!.click();
			await expect.poll(() => page.container.querySelector('output')!.textContent).toBe('2');
		});
	});

	test.each(['children', 'own component'])('an @if in the way "%s" leaves the state of the component around it alone', async (way) => {
		const { container } = await show();
		const first = container.querySelector(`[data-way="${way}"] [data-shape="page state"] li`)!;
		first.querySelector<HTMLElement>('[data-frame]')!.click();
		await expect.poll(() => first.textContent).toBe('1shut');
		container.querySelector<HTMLElement>('[data-all]')!.click();
		await expect.poll(() => first.textContent).toBe('1Ann');
	});
});
