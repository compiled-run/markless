import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vite-plus/test/browser';
import Page from './tt-page.tsui';

afterEach(() => cleanup());

for (const mode of ['SSR', 'CSR'] as const) {
	const typeThenSet = async (name: string) => {
		const { container } = await (mode === 'SSR' ? renderSSR(Page) : render(Page));
		const field = container.querySelector<HTMLTextAreaElement>(`[data-case="${name}"]`)!;
		expect(field.value).toBe('A');
		await userEvent.fill(field, 'Ax');
		await userEvent.click(container.querySelector('button')!);
		await expect.poll(() => container.querySelector('output')!.textContent).toBe('Zed');
		return () => container.querySelector<HTMLTextAreaElement>(`[data-case="${name}"]`)!.value;
	};

	test.each(['own', 'part', 'named', 'row'])(`${mode}: a textarea whose handler writes its text follows it after someone typed: %s`, async (name) => {
		await expect.poll(await typeThenSet(name)).toBe('Zed');
	});

	test.each(['first', 'draft', 'beside'])(`${mode}: any other text inside a textarea is its first value: %s`, async (name) => {
		const shown = await typeThenSet(name);
		await new Promise((done) => setTimeout(done, 100));
		expect(shown()).toBe('Ax');
	});
}
