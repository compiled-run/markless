import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import Page from './cia-page.tsui';

afterEach(() => cleanup());

for (const mode of ['SSR', 'CSR'] as const) {
	test(`${mode}: a list changed inside an assigned value updates the page with the assignment`, async () => {
		const { container } = await (mode === 'SSR' ? renderSSR(Page) : render(Page));
		const text = (name: string) => container.querySelector(`[data-${name}]`)!.textContent;
		const shown = () => [text('draft'), text('box'), text('sent'), text('kept')].join('|');
		const press = (name: string) =>
			container.querySelector<HTMLButtonElement>(`[data-case="${name}"]`)!.click();

		expect(shown()).toBe('|boxed|abcdef|');
		press('assign');
		await expect.poll(shown).toBe('f|boxed|abcde|');
		press('append');
		await expect.poll(shown).toBe('fe|boxed|abcd|');
		press('field');
		await expect.poll(shown).toBe('fe|a|bcd|');
		press('argument');
		await expect.poll(shown).toBe('fe|a|bc|d');
		press('helper');
		await expect.poll(shown).toBe('c|a|b|d');	});
}
