import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './shortcut-by-platform/page.tsui';

afterEach(() => cleanup());

const views = [
	['in the browser', () => render(Page)],
	['on the server', () => renderSSR(Page)],
] as const;

for (const [where, open] of views)
	test(`a page-wide shortcut told apart by platform leaves its letter to a field, drawn ${where}`, async () => {
		const { container } = await open();
		const field = container.querySelector('input')!;
		const presses = () => container.querySelector('output')!.textContent;

		await userEvent.click(field);
		await userEvent.keyboard('abba');
		expect(field.value).toBe('abba');
		expect(presses()).toBe('0');

		await userEvent.keyboard('{Control>}b{/Control}');
		await expect.poll(presses).toBe('1');

		await userEvent.click(container.querySelector('button')!);
		await userEvent.click(field);
		await userEvent.keyboard('{Meta>}b{/Meta}');
		await expect.poll(presses).toBe('2');
		await userEvent.keyboard('b');
		expect(field.value).toContain('b');
		expect(presses()).toBe('2');
	});
