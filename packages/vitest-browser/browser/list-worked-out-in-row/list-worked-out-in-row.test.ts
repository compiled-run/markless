import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

// A computed read by nothing but a list inside a row has its value when that list is wired.

afterEach(() => cleanup());

const shown = () =>
	Object.fromEntries([...document.querySelectorAll('[data-at]')].map((at) => [at.getAttribute('data-at'), at.textContent]));

async function follows(): Promise<void> {
	expect(shown()).toEqual({ sliced: 'aa', counted: 'aac', names: 'caca', chained: 'aa', arm: 'aa', fixed: 'xxy' });
	document.querySelector<HTMLElement>('[data-change]')!.click();
	await vi.waitFor(() =>
		expect(shown()).toEqual({ sliced: 'bb', counted: 'bbc', names: 'cbcb', chained: 'bb', arm: 'bb', fixed: 'xxy' }),
	);
	document.querySelector<HTMLElement>('[data-add]')!.click();
	await vi.waitFor(() =>
		expect(shown()).toEqual({ sliced: 'bbb', counted: 'bbcbc', names: 'cbcbcb', chained: 'bbb', arm: 'bbb', fixed: 'xxyxy' }),
	);
}

test('browser: a list inside a row follows the computed it works on', async () => {
	await render(Page);
	await follows();
});

test('server: a list inside a row follows the computed it works on', async () => {
	await renderSSR(Page);
	await follows();
});
