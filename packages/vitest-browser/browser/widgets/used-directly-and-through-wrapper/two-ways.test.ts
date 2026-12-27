import { afterEach, describe, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

describe.each([
	['rendered in the browser', () => render(Page)],
	['served', () => renderSSR(Page)],
] as const)('%s', (_, show) => {
	test.each([
		'direct 1',
		'direct 2',
		'direct 3',
		'direct 4',
		'wrapped',
		'wrapped twice',
		'entered partway',
		'direct @try',
		'wrapped @try',
		'recursive',
		'direct in a row',
		'wrapped in a row',
	])('an opened arm follows its own prop: %s', async (place) => {
		const { container } = await show();
		const part = container.querySelector(`[data-place="${place}"]`)!;
		const badge = () => part.querySelector<HTMLElement>('[data-badge]');
		const shows = (text: string) => expect.poll(() => badge()?.textContent).toBe(text);
		const first = place.endsWith('row') ? 'Row' : 'Ann';
		if (place.endsWith('@try')) await shows('Ann 0');

		part.querySelector<HTMLElement>('[data-flip]')!.click();
		await shows(`${first} 0`);
		container.querySelector<HTMLElement>('[data-rename]')!.click();
		await shows(`${first}! 0`);
		badge()!.click();
		await shows(`${first}! 1`);
	});
});
