import { expect, test, vi } from 'vitest';
import { render, renderSSR } from '../src/index.ts';
import Tags from './text-beside-list/tags.tsui';

const shown = (container: Element) =>
	Object.fromEntries(
		[...container.querySelectorAll('p')].map((line) => [
			Object.keys(line.dataset)[0],
			line.textContent.replace(/\s+/g, ' ').trim(),
		]),
	);

for (const [drawn, draw] of [
	['in the browser', () => render(Tags)],
	['by the server', () => renderSSR(Tags)],
] as const)
	test(`text and a second list beside a list stay when the page is drawn ${drawn}`, async () => {
		const { container } = await draw();
		const press = (name: string) =>
			container.querySelector<HTMLButtonElement>(`[data-${name}]`)!.click();

		expect(shown(container)).toEqual({
			before: 'Tags: woodsail',
			after: 'woodsail and more',
			value: 'woodsailBoats',
			around: 'BoatswoodsailBoats',
			lists: 'woodsailhome',
		});
		press('add');
		await vi.waitFor(() =>
			expect(shown(container)).toEqual({
				before: 'Tags: woodsailoars',
				after: 'woodsailoars and more',
				value: 'woodsailoarsBoats',
				around: 'BoatswoodsailoarsBoats',
				lists: 'woodsailoarshome',
			}),
		);
		press('rename');
		await vi.waitFor(() =>
			expect(shown(container)).toMatchObject({
				value: 'woodsailoarsShips',
				around: 'ShipswoodsailoarsShips',
			}),
		);
	});
