import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const press = (name: string) => document.querySelector<HTMLElement>(`[data-${name}]`)!.click();
const shown = () =>
	Object.fromEntries(
		[...document.querySelectorAll<HTMLElement>('[data-at]')].map((list) => [
			list.dataset.at,
			[...list.querySelectorAll('li')]
				.map((row) => row.title || row.textContent!.trim())
				.join(' '),
		]),
	);

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const) {
	test(`${mode}: a row const that calls a function of the component shows the component's props after a change`, async () => {
		await open();
		await expect
			.poll(shown)
			.toEqual({ text: 'Lp', chain: 'Lp!1', branch: 'Lp', title: 'Lp' });
		press('rename');
		await expect
			.poll(shown)
			.toEqual({ text: 'Lq', chain: 'Lq!1', branch: 'Lq', title: 'Lq' });
		press('add');
		await expect
			.poll(shown)
			.toEqual({ text: 'Lq Lq', chain: 'Lq!1 Lq!2', branch: 'Lq Lq', title: 'Lq Lq' });
	});
}
