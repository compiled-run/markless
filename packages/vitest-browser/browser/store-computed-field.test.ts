import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import OrderPage from './store-computed-field/page.tsui';

afterEach(() => cleanup());

for (const mode of ['CSR', 'SSR'] as const)
	test(`${mode}: an expression reads the fields of a store's computed object`, async () => {
		const { container } = await (mode === 'CSR' ? render(OrderPage) : renderSSR(OrderPage));
		const title = () => container.querySelector('[data-units]')!.getAttribute('title');
		const note = () => container.querySelector('[role="status"]')?.textContent;
		expect(title()).toBe('2 units, no note');
		expect(note()).toBeUndefined();
		container.querySelector('button')!.click();
		await expect.poll(title).toBe('3 units, One more');
		await expect.poll(note).toBe('One more');
	});
