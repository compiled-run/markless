import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import ListPassedOnPage from './list-passed-on/page.tsui';

afterEach(() => cleanup());

// A list written in the page and passed on through one, two and three components: each button still knows its word.
async function everyButtonSaysItsWord(container: HTMLElement) {
	const buttons = [...container.querySelectorAll<HTMLElement>('[data-word]')];
	expect(buttons).toHaveLength(8);
	for (const [at, button] of buttons.entries()) {
		button.click();
		await expect
			.poll(() => container.querySelector('output')!.textContent)
			.toBe(`${Math.floor(at / 2) + 1} ${button.dataset.word}`);
	}
}

test('CSR: a fixed list passed on through components reaches the handlers of its rows', async () => {
	await everyButtonSaysItsWord((await render(ListPassedOnPage)).container);
});

test('SSR: a fixed list passed on through components reaches the handlers of its rows', async () => {
	await everyButtonSaysItsWord((await renderSSR(ListPassedOnPage)).container);
});
