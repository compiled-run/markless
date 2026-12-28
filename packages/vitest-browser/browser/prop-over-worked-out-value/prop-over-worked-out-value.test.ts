import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const press = (name: string) => document.querySelector<HTMLElement>(`[data-${name}]`)!.click();
const shown = () =>
	Object.fromEntries(
		[...document.querySelectorAll<HTMLElement>('[data-at]')].map((place) => [
			place.dataset.at,
			place.matches('ul') ? [...place.querySelectorAll('li')].map((row) => row.textContent).join() : place.textContent,
		]),
	);
const view = (count: number, open: string, done: number, label: string) => ({
	count: `${count}`,
	names: open,
	helper: open,
	badge: `${label} ${count}`,
	relayed: `${done}`,
	'row-helper': open,
	'row-badge': `${label} 1`,
});

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const)
	test(`${mode}: a value handed to a component follows the state it is worked out from`, async () => {
		await open();
		expect(shown()).toEqual(view(0, '', 0, 'new'));
		press('order');
		await expect.poll(shown).toEqual(view(2, 'tea,jam', 0, 'new'));
		press('done');
		await expect.poll(shown).toEqual(view(2, 'jam', 1, 'new'));
		press('label');
		await expect.poll(shown).toEqual(view(2, 'jam', 1, 'paid'));
		press('cancel');
		await expect.poll(shown).toEqual(view(0, '', 0, 'paid'));
	});
