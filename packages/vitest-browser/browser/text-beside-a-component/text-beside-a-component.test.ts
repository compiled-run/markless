import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import Page from './page.tsui';

// The browser joins text that touches into one node, so live text beside a component's own text needs a comment between.
afterEach(() => cleanup());

for (const mode of ['served', 'drawn in the browser'] as const)
	test(`${mode}: live text beside a component leaves the component's text alone`, async () => {
		const { container } = await (mode === 'served' ? renderSSR(Page) : render(Page));
		const lines = [...container.querySelectorAll<HTMLElement>('[data-text]')];
		expect(lines).toHaveLength(26);
		// A component that begins or ends in an element, a block or beside fixed text needs no comment.
		for (const line of lines) if ('solid' in line.dataset) expect(line.innerHTML).not.toContain('<!---->');
		for (const taps of ['0', '1', '2']) {
			await expect
				.poll(() => lines.map((line) => line.textContent))
				.toEqual(lines.map((line) => line.dataset.text!.replace('#', taps)));
			container.querySelector('button')!.click();
		}
	});
