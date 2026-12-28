import { expect, test } from 'vitest';
import { render, renderSSR } from '../src/index.ts';
import Page from './value-after-inner-list/page.tsui';

const shown = (container: Element, list: string) =>
	[...container.querySelectorAll(`${list} li`)].map((row) =>
		[...row.querySelectorAll('b, i, s')]
			.map((part) => part.textContent + (part.hasAttribute('title') ? `(${part.getAttribute('title')})` : ''))
			.join(' '),
	);

for (const [drawn, draw] of [
	['in the browser', () => render(Page)],
	['by the server', () => renderSSR(Page)],
] as const)
	test(`a value behind a row's inner list is written where it stands, drawn ${drawn}`, async () => {
		const { container } = await draw();
		const press = (name: string) =>
			container.querySelector<HTMLButtonElement>(`[data-${name}]`)!.click();
		const rows = () => [shown(container, 'ul'), shown(container, 'ol')];

		expect(rows()).toEqual([
			['late tea 3(3)', 'oil salt 5(5)'],
			['tea 3(3)', 'oil salt 5(5)'],
		]);
		const kept = container.querySelector('ul i');
		press('count');
		await expect.poll(rows).toEqual([
			['late tea 7(7)', 'oil salt 5(5)'],
			['tea 7(7)', 'oil salt 5(5)'],
		]);
		expect(container.querySelector('ul i')).toBe(kept);
		press('late');
		press('item');
		await expect.poll(rows).toEqual([
			['tea 7(7)', 'late oil salt rice 6(6)'],
			['tea 7(7)', 'oil salt rice 6(6)'],
		]);
	});
