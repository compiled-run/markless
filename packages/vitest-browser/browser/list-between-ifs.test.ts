import { expect, test } from 'vitest';
import { render, renderSSR } from '../src/index.ts';
import Page from './list-between-ifs/page.tsui';

const shown = (container: Element, list: string) =>
	[...container.querySelectorAll(`${list} > *`)].map((row) =>
		[...row.childNodes]
			.filter((node) => node.nodeType !== Node.COMMENT_NODE)
			.map((node) => node.textContent!.trim())
			.filter(Boolean)
			.join(' '),
	);

for (const [drawn, draw] of [
	['in the browser', () => render(Page)],
	['by the server', () => renderSSR(Page)],
] as const)
	test(`a row's list between two @ifs keeps its place, drawn ${drawn}`, async () => {
		const { container } = await draw();
		const press = (name: string) =>
			container.querySelector<HTMLButtonElement>(`[data-${name}]`)!.click();
		const rows = () => {
			const both = shown(container, 'ul');
			// The same list with text on one side only.
			expect(shown(container, 'dl')).toEqual(both.map((row) => row.replace('of: ', '')));
			expect(shown(container, 'menu')).toEqual(both.map((row) => row.replace(' by', '')));
			// No text beside the list, and rows that are each an @if.
			expect(shown(container, 'table').map((row) => row.replaceAll('!', ''))).toEqual(
				both.map((row) => row.replace('of: ', '').replace(' by', '').replace('by', '')),
			);
			return [...both, ...shown(container, 'ol')];
		};

		expect(rows()).toEqual(['of: by', 'late of: oil by paid', '1 1', 'late 5 oil 5 paid']);
		press('item');
		await expect
			.poll(rows)
			.toEqual(['of: tea by', 'late of: salt oil by paid', '1 tea 1', 'late 5 salt oil 5 paid']);
		press('flip');
		await expect
			.poll(rows)
			.toEqual(['late of: tea by paid', 'of: salt oil by', 'late 1 tea 1 paid', '5 salt oil 5']);
		press('count');
		press('empty');
		await expect.poll(rows).toEqual(['late of: tea by paid', 'of: by', 'late 9 tea 9 paid', '5 5']);
		press('item');
		press('row');
		await expect
			.poll(rows)
			.toEqual([
				'late of: tea tea1 by paid',
				'of: salt by',
				'late of: rice corn by',
				'late 9 tea tea1 9 paid',
				'5 salt 5',
				'late 2 rice corn 2',
			]);
	});
