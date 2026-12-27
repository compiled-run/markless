import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vite-plus/test/browser';
import Page from './tt-page.tsui';

afterEach(() => cleanup());

for (const mode of ['SSR', 'CSR'] as const)
	test.each([
		['one', 'A', 'Zed'],
		['around', 'Dear A, hi', 'Dear Zed, hi'],
		['two', 'A and B', 'Zed and B'],
		['prop', 'A', 'Zed'],
		['row', 'A', 'Zed'],
		['row-around', 'Dear A, hi', 'Dear Zed, hi'],
		['row-two', 'A and B', 'Zed and B'],
	])(`${mode}: text inside a textarea follows its state after someone typed: %s`, async (name, before, after) => {
		const { container } = await (mode === 'SSR' ? renderSSR(Page) : render(Page));
		const field = () => container.querySelector<HTMLTextAreaElement>(`[data-case="${name}"]`)!;
		expect(field().value).toBe(before);
		await userEvent.type(field(), 'x');
		expect(field().value).toContain('x');
		await userEvent.click(container.querySelector('button')!);
		await expect.poll(() => container.querySelector('output')!.textContent).toBe('Zed');
		await expect.poll(() => field().value).toBe(after);
	});
