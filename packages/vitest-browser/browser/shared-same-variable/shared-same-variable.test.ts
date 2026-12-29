import { userEvent } from 'vite-plus/test/browser';
import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

afterEach(cleanup);

const shown = () =>
	['[data-menu]', '[data-dialog]'].map((button) => document.querySelector(button)?.textContent);

async function pressBoth() {
	await userEvent.click(document.querySelector('[data-dialog]')!);
	await expect.poll(shown).toEqual(['closed', 'open']);

	await userEvent.click(document.querySelector('[data-menu]')!);
	await expect.poll(shown).toEqual(['open', 'open']);
}

test('SSR: two components with a shared state under the same name each toggle their own', async () => {
	await renderSSR(Page);
	await pressBoth();
});

test('CSR: two components with a shared state under the same name each toggle their own', async () => {
	await render(Page);
	await pressBoth();
});
