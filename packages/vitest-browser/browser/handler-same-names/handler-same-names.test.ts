import { userEvent } from 'vite-plus/test/browser';
import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import SameNames from './page.tsui';

afterEach(cleanup);

const text = (selector: string) => document.querySelector(selector)?.textContent;

async function pressBoth() {
	await userEvent.click(document.querySelector('[data-tick]')!);
	await expect.poll(() => [text('[data-count]'), text('[data-shown]')]).toEqual(['6', 'tick 11']);

	await userEvent.click(document.querySelector('[data-row="b"]')!);
	await expect.poll(() => text('[data-shown]')).toBe('b 6');
	expect(text('[data-count]')).toBe('6');
}

test('SSR: a parameter and a row named as a state leave the state alone', async () => {
	await renderSSR(SameNames);
	await pressBoth();
});

test('CSR: a parameter and a row named as a state leave the state alone', async () => {
	await render(SameNames);
	await pressBoth();
});
