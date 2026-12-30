import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import Page from './page.tsui';

// A handle on the rows of a list holds the rows on screen, also when an @if or a @try shows the list.
afterEach(() => cleanup());

for (const mode of ['served', 'drawn in the browser'] as const) {
	const show = async (list: string) => {
		const { container } = await (mode === 'served' ? renderSSR(Page) : render(Page));
		const section = container.querySelector<HTMLElement>(`[data-list="${list}"]`)!;
		const press = (name: string) => section.querySelector<HTMLElement>(`[data-${name}]`)!.click();
		return {
			press,
			rows: () => [...section.querySelectorAll('li')].map((row) => row.textContent).join(),
			holds: async (expected: string) => {
				press('read');
				await expect.poll(() => section.querySelector('output')!.textContent).toBe(`read ${expected}`);
			},
		};
	};

	test(`${mode}: a list in an @if`, async () => {
		const { press, rows, holds } = await show('if');
		await holds('x1,x2');
		press('add');
		await expect.poll(rows).toBe('x1,x2,x3,tail');
		await holds('x1,x2,x3');
		press('flip');
		await expect.poll(rows).toBe('');
		await holds('');
		press('flip');
		await expect.poll(rows).toBe('x1,x2,x3,tail');
		await holds('x1,x2,x3');
		press('add');
		await expect.poll(rows).toBe('x1,x2,x3,x4,tail');
		await holds('x1,x2,x3,x4');
	});

	test(`${mode}: two elements of a row in an @if share one handle`, async () => {
		const { press, rows, holds } = await show('two');
		await holds('x1,x1!,x2,x2!');
		press('flip');
		await expect.poll(rows).toBe('');
		press('flip');
		await expect.poll(rows).toBe('x1x1!,x2x2!');
		await holds('x1,x1!,x2,x2!');
	});

	test(`${mode}: a list in a @try`, async () => {
		const { press, rows, holds } = await show('try');
		await expect.poll(rows).toBe('a1,b1');
		await holds('a1,b1');
		press('more');
		await expect.poll(rows).toBe('a2,b2');
		await holds('a2,b2');
	});
}
