import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

// A value worked out for a component is there when the component first reads it in the browser, in an @if that opens.

afterEach(() => cleanup());

const find = (selector: string) => document.querySelector<HTMLElement>(selector)!;

async function chooses(id: string): Promise<void> {
	expect(find(`#${id} [data-open]`).textContent).toBe('Cold');
	find(`#${id} [data-open]`).click();
	await vi.waitFor(() => expect(find(`#${id} ul`)?.textContent).toBe('NoneCold*Warm'));
	find(`#${id} [data-value="warm"]`).click();
	await vi.waitFor(() => expect(find(`#${id} [data-open]`).textContent).toBe('Warm'));
	expect(document.querySelector(`#${id} ul`)).toBe(null);
	find('[data-more]').click();
	find(`#${id} [data-open]`).click();
	await vi.waitFor(() => expect(find(`#${id} ul`)?.textContent).toBe('NoneColdWarm*Hot'));
}

for (const id of ['written', 'computed', 'through']) {
	test(`browser: the ${id} options are chosen from`, async () => {
		await render(Page);
		await chooses(id);
	});
	test(`server: the ${id} options are chosen from`, async () => {
		await renderSSR(Page);
		await chooses(id);
	});
}
