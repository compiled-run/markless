import { afterEach, describe, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

describe.each([
	['rendered in the browser', () => render(Page)],
	['served', () => renderSSR(Page)],
] as const)('%s', (_, show) => {
	test.each([
		['handed', 'Ann', 'Ann!', 'Ann!!'],
		['renamed on the way', 'Ann', 'Ann!', 'Ann!!'],
		['read from a record', 'Ann', 'Ann!', 'Ann!!'],
		['worked out', 'ANN', 'ANN!', 'ANN!!'],
		['constant', 'Fixed', 'Fixed', 'Fixed'],
		['in a row', 'Row', 'Row!', 'Row!!'],
	])('an arm opened again shows what the prop holds now: %s', async (place, first, second, third) => {
		const { container } = await show();
		const part = container.querySelector(`[data-place="${place}"]`)!;
		const flip = () => part.querySelector<HTMLElement>('[data-flip]')!.click();
		const rename = () => container.querySelector<HTMLElement>('[data-rename]')!.click();
		const badge = () => part.querySelector<HTMLElement>('[data-badge]');
		const shows = (text: string) => expect.poll(() => badge()?.textContent).toBe(text);

		flip();
		await shows(`${first} 0`);
		rename();
		await shows(`${second} 0`);
		flip();
		await expect.poll(badge).toBeNull();
		flip();
		await shows(`${second} 0`);
		rename();
		await shows(`${third} 0`);
		badge()!.click();
		await shows(`${third} 1`);

		flip();
		await expect.poll(badge).toBeNull();
		rename();
		flip();
		await shows(`${place === 'constant' ? first : `${third}!`} 0`);
	});
});
