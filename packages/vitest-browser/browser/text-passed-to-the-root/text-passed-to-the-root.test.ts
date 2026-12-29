import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import Page from './page.tsui';

afterEach(() => cleanup());

for (const mode of ['served', 'drawn in the browser'] as const)
	test(`${mode}: live text passed to a component with no element around its children follows its value`, async () => {
		const { container } = await (mode === 'served' ? renderSSR(Page) : render(Page));
		const lines = [...container.querySelectorAll<HTMLElement>('[data-text]')];
		expect(lines).toHaveLength(23);
		// An element of the component, or one beside the text, finds the text without a comment.
		for (const line of lines) if ('plain' in line.dataset) expect(line.innerHTML).not.toContain('<!--');
		const input = container.querySelector('input')!;
		input.value = 'typed';
		for (const taps of [0, 1, 2, 3]) {
			const shown = (text: string) => text.replaceAll('#', String(taps)).replace('*', String(taps * 2));
			await expect.poll(() => lines.map((line) => line.textContent)).toEqual(lines.map((line) => shown(line.dataset.text!)));
			container.querySelector('button')!.click();
		}
		expect(container.querySelector('input')).toBe(input);
	});
