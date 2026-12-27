import { afterEach, describe, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

describe.each([
	['CSR', () => render(Page)],
	['SSR', () => renderSSR(Page)],
])('%s', (_, show) => {
	const open = async (name: string) => {
		const { container } = await show();
		const list = container.querySelector(`[data-list="${name}"]`)!;
		const all = (selector: string) => [...list.querySelectorAll<HTMLElement>(selector)];
		return {
			press: (button: string) => container.querySelector<HTMLElement>(`[data-${button}]`)!.click(),
			counts: () => all('[data-count]'),
			typed: () => all('[data-typed]') as HTMLInputElement[],
			badges: () => all('[data-badge]'),
			rows: () =>
				all('[data-count]').map((count, at) => {
					const end = all('[data-count]')[at + 1];
					const shown = all('[data-label], [data-open], [data-shut], [data-badge]').filter(
						(node) => count.compareDocumentPosition(node) & 4 && !(end && end.compareDocumentPosition(node) & 4),
					);
					return [count, ...shown].map((node) => node.textContent).join(' | ');
				}),
		};
	};

	test.each(['expression', 'plain', 'own row', 'handed on', 'fragment', 'fragment as own row', 'component arm'])(
		'%s: a row whose item opens or shuts its @if keeps its elements, text and state',
		async (name) => {
			const page = await open(name);
			const shown = (word: string) => (page.badges().length ? `${word} 0` : `open ${word}`);
			const [count] = page.counts();
			const [typed] = page.typed();
			count!.click();
			await expect.poll(() => count!.textContent).toBe('1');
			typed!.value = 'typed';

			page.press('flip');
			await expect.poll(page.rows).toEqual([`1 | Ann | ${shown('Ann')}`, `0 | Bo | ${shown('Bo')}`]);
			page.press('rename');
			await expect.poll(page.rows).toEqual([`1 | Ann! | ${shown('Ann!')}`, `0 | Bo! | ${shown('Bo!')}`]);
			count!.click();
			page.press('flip');
			await expect.poll(page.rows).toEqual(['2 | Ann! | shut', `0 | Bo! | ${shown('Bo!')}`]);
			page.press('reverse');
			page.press('flip');
			await expect.poll(page.rows).toEqual([`0 | Bo! | ${shown('Bo!')}`, `2 | Ann! | ${shown('Ann!')}`]);
			expect(page.counts()[1]).toBe(count);
			expect(page.typed()[1]).toBe(typed);
			expect(typed!.value).toBe('typed');
		},
	);

	test.each(['expression', 'plain', 'own row', 'handed on', 'fragment', 'fragment as own row', 'component arm'])(
		'%s: a row added in the browser keeps them too',
		async (name) => {
			const page = await open(name);
			page.press('add');
			await expect.poll(() => page.rows()[2]).toBe('0 | Cy | shut');
			const count = page.counts()[2]!;
			count.click();
			await expect.poll(() => count.textContent).toBe('1');
			page.press('flip-c');
			await expect.poll(() => page.rows()[2]).toMatch(/^1 \| Cy \| (open Cy|Cy 0)$/);
			expect(page.counts()[2]).toBe(count);
		},
	);

	test('a component in the open arm keeps its own state while the arm stays open, and starts over when it opens again', async () => {
		const page = await open('component arm');
		const badge = page.badges()[0]!;
		badge.click();
		await expect.poll(() => badge.textContent).toBe('Bo 1');
		page.press('rename');
		await expect.poll(() => page.badges().map((node) => node.textContent)).toEqual(['Bo! 1']);
		expect(page.badges()[0]).toBe(badge);
		page.press('flip');
		await expect.poll(() => page.badges().map((node) => node.textContent)).toEqual(['Ann! 0', 'Bo! 1']);
	});

	test('a component that keeps no state shows the arm of the new item, with what the row hands on to it', async () => {
		const { container } = await show();
		const rows = () => [...container.querySelectorAll('[data-list="stateless"] section')].map((row) => row.textContent);
		expect(rows()).toEqual(['shut', 'Bo 0']);
		container.querySelector<HTMLElement>('[data-flip]')!.click();
		await expect.poll(rows).toEqual(['Ann 0', 'Bo 0']);
		container.querySelector<HTMLElement>('[data-flip]')!.click();
		await expect.poll(rows).toEqual(['shut', 'Bo 0']);
	});
});
