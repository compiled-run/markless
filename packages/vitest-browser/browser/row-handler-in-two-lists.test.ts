import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './row-handler-in-two-lists/page.tsui';
import PanelPage from './row-handler-in-two-lists/panel-page.tsui';

// A row added to a list that is itself inside a row: its handler reads its props and its own state.
afterEach(() => cleanup());

async function eachRowKeepsItsState({ container }: { readonly container: HTMLElement }) {
	container.querySelector<HTMLElement>('[data-show]')?.click();
	container.querySelector<HTMLElement>('[data-more]')!.click();
	for (const id of ['a', 'b']) {
		await expect.poll(() => container.querySelector(`[data-open="${id}"]`)).not.toBeNull();
		container.querySelector<HTMLElement>(`[data-open="${id}"]`)!.click();
		await expect.poll(() => container.querySelector(`[data-opened="${id}"]`)?.textContent).toBe(id);
	}
}

test('CSR: a list in a row', async () => {
	await eachRowKeepsItsState(await render(Page));
});

test('SSR: a list in a row', async () => {
	await eachRowKeepsItsState(await renderSSR(Page));
});

test("CSR: a list in a row of a component's children", async () => {
	await eachRowKeepsItsState(await render(PanelPage));
});

test("SSR: a list in a row of a component's children", async () => {
	await eachRowKeepsItsState(await renderSSR(PanelPage));
});
