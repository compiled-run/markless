import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import NestedIfPage from './nested-if-in-added-row/page.tsrx';

afterEach(() => cleanup());

// A component in a list whose @if holds a list and another @if: every button answers, in the served row and the added one.
async function everyButtonAnswers(container: HTMLElement) {
	container.querySelector<HTMLElement>('[data-add]')!.click();
	await expect.poll(() => container.querySelectorAll('[data-press]').length).toBe(12);
	for (const id of ['b', 'a'])
		for (const button of container.querySelectorAll<HTMLElement>(`[data-card="${id}"] [data-press]`)) {
			const press = button.dataset.press!;
			button.click();
			const said = press === 'plain' || press === 'inner' ? `${press} ${id}` : press;
			await expect.poll(() => container.querySelector('output')!.textContent).toBe(said);
		}
}

test('CSR: a list beside a nested @if in an added row answers its presses', async () => {
	await everyButtonAnswers((await render(NestedIfPage)).container);
});

test('SSR: a list beside a nested @if in an added row answers its presses', async () => {
	await everyButtonAnswers((await renderSSR(NestedIfPage)).container);
});
