import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vite-plus/test/browser';
import Page from './rrh-page.tsui';

afterEach(() => cleanup());

// A component placed straight in a list spreads the handler it is given onto its button: each row's button runs its own.
for (const mode of ['SSR', 'CSR'] as const) {
	const open = async () => {
		const { container } = await (mode === 'SSR' ? renderSSR(Page) : render(Page));
		const find = (selector: string) => container.querySelector<HTMLButtonElement>(selector)!;
		return {
			find,
			press: async (selector: string) => {
				await expect.poll(() => find(selector)).toBeTruthy();
				await userEvent.click(find(selector));
			},
			seen: (text: string) => expect.poll(() => find('[data-seen]').textContent).toBe(text),
		};
	};

	test(`${mode}: each row's handler changes its own row, time after time`, async () => {
		const { press, seen } = await open();
		await press('[data-add="2"]');
		await seen('1:1 2:2');
		await press('[data-add="1"]');
		await press('[data-add="2"]');
		await seen('1:2 2:3');
	});

	test(`${mode}: a row added later has its handler, and a removed one leaves the others theirs`, async () => {
		const { press, seen } = await open();
		await press('[data-new]');
		await seen('3:1 1:1 2:1');
		await press('[data-add="3"]');
		await seen('3:2 1:1 2:1');
		await press('[data-remove="1"]');
		await seen('3:2 2:1');
		await press('[data-remove="3"]');
		await seen('2:1');
		await press('[data-add="2"]');
		await seen('2:2');
	});

	test(`${mode}: a component's own handler and the one it was given both run`, async () => {
		const { find, press, seen } = await open();
		await press('[data-both="2"]');
		await seen('1:1 2:2');
		await expect.poll(() => find('[data-both="2"]').textContent).toBe('1');
		expect(find('[data-both="1"]').textContent).toBe('0');
	});

	test(`${mode}: a list inside a list keeps its rows apart`, async () => {
		const { find, press } = await open();
		await press('[data-in="b"]');
		await expect.poll(() => find('[data-inside]').textContent).toBe('1 2');
	});

	test(`${mode}: page state given to a row's component reaches every row, also one added later`, async () => {
		const { find, press } = await open();
		await press('[data-off]');
		await expect.poll(() => find('[data-add="1"]').disabled && find('[data-add="2"]').disabled).toBe(true);
		await press('[data-new]');
		await expect.poll(() => find('[data-add="3"]')?.disabled).toBe(true);
		await press('[data-off]');
		await expect.poll(() => find('[data-add="3"]').disabled || find('[data-add="1"]').disabled).toBe(false);
	});
}
