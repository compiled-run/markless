import { afterEach, describe, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

describe.each([
	['rendered in the browser', () => render(Page)],
	['served', () => renderSSR(Page)],
] as const)('%s', (_, show) => {
	test.each([
		'ToText',
		'RestToText',
		'ToWhole',
		'ToArm',
		'ToDecided',
		'ToListed',
		'Twice',
		'Overridden',
		'ToReopenedArm',
		'in a row',
	])('a child handed its props by a spread follows them: %s', async (place) => {
		const { container } = await show();
		const text = () => container.querySelector(`[data-place="${place}"] [data-text]`)!;
		const shows = async (name: string) => {
			await expect.poll(() => text().textContent).toBe(`${name} ${place === 'Overridden' ? 'own' : 'none'}`);
			await expect.poll(() => text().getAttribute('title')).toBe(name);
		};
		await shows('Ann');
		container.querySelector<HTMLElement>('[data-rename]')!.click();
		await shows('Ann!');
		container.querySelector<HTMLElement>('[data-rename]')!.click();
		await shows('Ann!!');
	});

	test('an arm opened again shows what the spread prop holds now', async () => {
		const { container } = await show();
		const part = container.querySelector('[data-place="ToReopenedArm"]')!;
		const text = () => part.querySelector('[data-text]')?.textContent;
		const flip = () => part.querySelector<HTMLElement>('[data-flip]')!.click();
		await expect.poll(text).toBe('Ann none');
		container.querySelector<HTMLElement>('[data-rename]')!.click();
		await expect.poll(text).toBe('Ann! none');
		flip();
		await expect.poll(text).toBeUndefined();
		flip();
		await expect.poll(text).toBe('Ann! none');
	});
});
