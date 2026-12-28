import { expect, test } from 'vitest';
import { render, renderSSR } from '../src/index.ts';
import Page from './let-beside-a-state-write/page.tsui';

for (const [drawn, draw] of [
	['in the browser', () => render(Page)],
	['by the server', () => renderSSR(Page)],
] as const)
	test(`a let changed beside a state write shows its last value, drawn ${drawn}`, async () => {
		const { container } = await draw();
		const text = (name: string) => container.querySelector(`[data-${name}]`)!.textContent;
		const press = (name: string) => container.querySelector<HTMLButtonElement>(`button[data-${name}]`)!.click();
		const rows = () => [...container.querySelectorAll('li')].map((row) => row.textContent);

		expect(text('text')).toBe('39');
		expect(container.querySelector('[data-title]')!.getAttribute('title')).toBe('39');
		expect(text('prop')).toBe('39');
		expect(text('list')).toBe('38 39');
		expect(rows()).toEqual(['39']);
		press('row');
		await expect.poll(rows).toEqual(['39', '39']);
		press('pick');
		await expect.poll(() => text('picked')).toBe('38 39');
	});

test('a let the browser cannot work out again shows its first value and does not break the page', async () => {
	const { container } = await render(Page);
	expect(container.querySelector('[data-sum]')!.textContent).toBe('1');
});
