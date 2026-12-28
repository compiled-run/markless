import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import SeatsPage from './seats-page.tsui';

// A row's component that puts a prop into its shared state, as a menu item does with `disabled`, follows that prop
// whether the page was served with the row or the browser added it.
afterEach(cleanup);

const click = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
const seats = () => [...document.querySelectorAll('[data-seat]')].map((one) => `${one.textContent} ${one.getAttribute('aria-disabled')}`);

for (const mode of ['CSR', 'SSR'] as const) {
	test(`${mode}: a row that arrives while the page is busy follows it once it is not`, async () => {
		await (mode === 'CSR' ? render(SeatsPage) : renderSSR(SeatsPage));
		expect(seats()).toEqual(['one on false']);
		click('[data-busy]');
		await expect.poll(seats).toEqual(['one off true']);
		click('[data-more]');
		await expect.poll(seats).toEqual(['two off true', 'three off true']);
		click('[data-busy]');
		await expect.poll(seats).toEqual(['two on false', 'three on false']);

		click('[data-less]');
		await expect.poll(seats).toEqual(['two on false']);
		click('[data-more]');
		await expect.poll(seats).toEqual(['two on false', 'three on false']);
		click('[data-busy]');
		await expect.poll(seats).toEqual(['two off true', 'three off true']);
	});
}
