import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vite-plus/test/browser';
import Page from './rf-page.tsui';

afterEach(() => cleanup());

for (const mode of ['SSR', 'CSR'] as const) {
	const open = async () => {
		const { container } = await (mode === 'SSR' ? renderSSR(Page) : render(Page));
		return {
			container,
			field: (name: string) => container.querySelector<HTMLInputElement>(`[data-case="${name}"]`)!,
			set: async () => {
				await userEvent.click(container.querySelector('button')!);
				await expect.poll(() => container.querySelector('output')!.textContent).toBe('Zed');
			},
		};
	};

	test.each(['field', 'area'])(`${mode}: a field given its value through ...rest follows it after someone typed: %s`, async (name) => {
		const { field, set } = await open();
		expect(field(name).value).toBe('B');
		await userEvent.type(field(name), 'x');
		await set();
		await expect.poll(() => field(name).value).toBe('Zed');
	});

	test(`${mode}: a select given its value through ...rest shows that option`, async () => {
		const { container, field, set } = await open();
		expect(field('pick').value).toBe('B');
		await userEvent.selectOptions(container.querySelector('select')!, 'A');
		await set();
		await expect.poll(() => field('pick').value).toBe('Zed');
	});

	test(`${mode}: a select with one option shows it, and follows its text`, async () => {
		const { field, set } = await open();
		expect(field('one').value).toBe('B');
		await set();
		await expect.poll(() => field('one').value).toBe('Zed');
	});

	test(`${mode}: a checkbox given its state through ...rest follows it after a press`, async () => {
		const { field, set } = await open();
		expect(field('check').checked).toBe(false);
		field('check').click();
		field('check').click();
		await set();
		await expect.poll(() => field('check').checked).toBe(true);
	});

	test(`${mode}: a textarea given no value through ...rest is empty and keeps what is typed`, async () => {
		const { field, set } = await open();
		expect(field('empty').value).toBe('');
		await userEvent.type(field('empty'), 'x');
		await set();
		expect(field('empty').value).toBe('x');
	});

	test(`${mode}: an expression reads what ...rest holds`, async () => {
		const { container } = await open();
		const card = container.querySelector('[data-card]')!;
		expect(card.className).toBe('big');
		expect(card.textContent).toBe('klB');
	});
}
