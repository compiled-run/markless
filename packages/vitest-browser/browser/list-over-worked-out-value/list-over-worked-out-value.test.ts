import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const press = (name: string) => document.querySelector<HTMLElement>(`[data-${name}]`)!.click();
const shown = () =>
	Object.fromEntries(
		[...document.querySelectorAll<HTMLElement>('[data-at]')].map((list) => [
			list.dataset.at,
			[...list.querySelectorAll('li')].map((row) => row.textContent).join(),
		]),
	);

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const)
	test(`${mode}: a list worked out on the spot follows the state it is made from`, async () => {
		await open();
		await expect.poll(shown).toEqual({ sorted: '', open: '', named: '', helper: '', async: 'under 5' });
		press('order');
		await expect.poll(shown).toEqual({ sorted: 'jam,tea', open: 'tea,jam', named: '', helper: 'tea', async: 'under 5' });
		press('done');
		await expect.poll(shown).toEqual({ sorted: 'jam,tea', open: 'jam', named: 'tea', helper: 'tea', async: 'under 5' });
		press('limit');
		await expect.poll(shown).toEqual({ sorted: 'jam,tea', open: 'jam', named: 'tea', helper: 'tea,jam', async: 'under 9' });
		press('cancel');
		await expect.poll(shown).toEqual({ sorted: '', open: '', named: '', helper: '', async: 'under 9' });
	});
