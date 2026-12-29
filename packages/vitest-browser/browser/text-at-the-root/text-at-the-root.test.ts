import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import Page from './page.tsui';

afterEach(() => cleanup());

for (const mode of ['served', 'drawn in the browser'] as const)
	test(`${mode}: live text with no element of its component around it follows its value`, async () => {
		const { container } = await (mode === 'served' ? renderSSR(Page) : render(Page));
		const lines = [...container.querySelectorAll<HTMLElement>('[data-text]')];
		expect(lines).toHaveLength(18);
		const input = container.querySelector('input')!;
		input.value = 'typed';
		for (const taps of [0, 1, 2]) {
			const shown = (text: string) =>
				text
					.replaceAll('#', String(taps))
					.replace('+', String(taps + 1))
					.replace('*', String(taps * 2))
					.replace('?', taps > 1 ? 'big' : '');
			await expect.poll(() => lines.map((line) => line.textContent)).toEqual(lines.map((line) => shown(line.dataset.text!)));
			container.querySelector<HTMLElement>('[data-tap]')!.click();
		}
		expect(container.querySelector('input')).toBe(input);
		expect(container.querySelector('[data-plain]')!.innerHTML).toBe('word');

		container.querySelector<HTMLElement>('[data-own]')!.click();
		await expect.poll(() => container.querySelector('#own')!.textContent).toBe('1+');
	});
