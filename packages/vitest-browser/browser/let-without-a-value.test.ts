import { expect, test } from 'vitest';
import { render, renderSSR } from '../src/index.ts';
import Page from './let-without-a-value/page.tsui';

for (const [drawn, draw] of [
	['in the browser', () => render(Page)],
	['by the server', () => renderSSR(Page)],
] as const)
	test(`a let that never gets a value is undefined, also in a row added later, drawn ${drawn}`, async () => {
		const { container } = await draw();
		const text = (name: string) => container.querySelector(`[data-${name}]`)!.textContent;
		const rows = () => [...container.querySelectorAll('li')].map((row) => row.textContent);

		expect(text('text')).toBe('7');
		expect(container.querySelector('[data-text]')!.getAttribute('title')).toBe('undefined');
		expect(text('early')).toBe('undefined');
		expect(text('prop')).toBe('7');
		expect(rows()).toEqual(['8', '9']);
		container.querySelector<HTMLButtonElement>('[data-add]')!.click();
		await expect.poll(rows).toEqual(['8', '9', '10']);
	});
