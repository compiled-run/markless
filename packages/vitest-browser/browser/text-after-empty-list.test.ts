import { expect, test } from 'vitest';
import { render, renderSSR } from '../src/index.ts';
import Page from './text-after-empty-list/page.tsui';

const lines = (container: Element) =>
	[...container.querySelectorAll('p, section, ul li')].map((line) =>
		line.textContent.replace(/\s+/g, ' ').trim(),
	);

const expected = (tags: string, title: string) => [
	`${tags} and more`,
	`Tags: ${tags} of ${title}`.replace('  ', ' '),
	`Tags${tags}${title}`,
	`Hot${tags} and more`,
	`Tags: ${tags} and more`.replace('  ', ' '),
	`Hot${tags} and more`,
].map((line) => line.trim());

for (const [drawn, draw] of [
	['in the browser', () => render(Page)],
	['by the server', () => renderSSR(Page)],
] as const)
	test(`the first row of an empty list goes ahead of the text after it, drawn ${drawn}`, async () => {
		const { container } = await draw();
		const press = (name: string) =>
			container.querySelector<HTMLButtonElement>(`[data-${name}]`)!.click();

		expect(lines(container)).toEqual(expected('', 'Boats'));
		press('rename');
		await expect.poll(() => lines(container)).toEqual(expected('', 'Boats!'));
		press('add');
		await expect.poll(() => lines(container)).toEqual(expected('oars', 'Boats!'));
		press('empty');
		await expect.poll(() => lines(container)).toEqual(expected('', 'Boats!'));
		press('rename');
		await expect.poll(() => lines(container)).toEqual(expected('', 'Boats!!'));
		press('add');
		await expect.poll(() => lines(container)).toEqual(expected('oars', 'Boats!!'));
	});

test('a list between two texts gets its mark only when it is empty', async () => {
	const { container } = await renderSSR(Page);
	const press = (name: string) =>
		container.querySelector<HTMLButtonElement>(`[data-${name}]`)!.click();
	const orders = () =>
		[...container.querySelectorAll('ol li')].map((line) => line.textContent.replace(/\s+/g, ' ').trim());

	expect(container.querySelector('ol')!.innerHTML).not.toContain('<!---->');
	press('order');
	await expect.poll(orders).toEqual(['Order 1: oars to pack', 'Order 2: to pack']);
	press('clear');
	await expect.poll(orders).toEqual(['Order 1: to pack', 'Order 2: to pack']);
	press('item');
	await expect.poll(orders).toEqual(['Order 1: rope to pack', 'Order 2: rope to pack']);
});

for (const [drawn, draw] of [
	['in the browser', () => render(Page)],
	['by the server', () => renderSSR(Page)],
] as const)
	test(`rows that are each an @if stay ahead of the text after them, drawn ${drawn}`, async () => {
		const { container } = await draw();
		const press = (name: string) =>
			container.querySelector<HTMLButtonElement>(`[data-${name}]`)!.click();
		const seats = () =>
			[...container.querySelectorAll('h2, h3')].map((line) =>
				line.innerHTML.replace(/<!--.*?-->/g, '').replace(/\s+/g, ' ').replace(/> | </g, (at) => at.trim()),
			);
		const both = (rows: string) => [`Seats:${rows}left`, `<i>Hot</i>${rows}left`];

		await expect.poll(seats).toEqual(both('<b>1</b>'));
		for (const [name, rows] of [
			['sell', '<s>1</s>'],
			['seat', '<s>1</s><b>2</b>'],
			['sell', '<b>1</b><s>2</s>'],
			['other', '<s>7</s>'],
			['none', ''],
			['seat', '<b>1</b>'],
			['sell', '<s>1</s>'],
		] as const) {
			press(name);
			await expect.poll(seats).toEqual(both(rows).map((line) => line.replace(/^Seats:left/, 'Seats: left')));
		}
	});
