import { userEvent } from 'vite-plus/test/browser';
import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

afterEach(cleanup);

const text = (selector: string) => document.querySelector(selector)?.textContent;

async function pressBoth() {
	await userEvent.click(document.querySelector('[data-own]')!);
	await expect.poll(() => text('[data-shown]')).toBe('open');

	await userEvent.click(document.querySelector('[data-child]')!);
	await expect.poll(() => text('[data-from]')).toBe('click');
	expect(text('[data-shown]')).toBe('open');
}

test('SSR: onClick with a method of a shared state calls it', async () => {
	await renderSSR(Page);
	await pressBoth();
});

test('CSR: onClick with a method of a shared state calls it', async () => {
	await render(Page);
	await pressBoth();
});
