import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import CwaNestedPage from './cwa-nested-page.tsui';
import CwaPage from './cwa-page.tsui';

afterEach(() => cleanup());

const one = (selector: string) => document.querySelector<HTMLElement>(selector)!;

async function follows(name: string) {
	const within = (selector: string) => one(`[data-name="${name}"] ${selector}`);
	const isOpen = () => !within('[data-fold-content]').hidden;
	for (let round = 0; round < 2; round++) {
		within('[data-fold-trigger]').click();
		await expect.poll(isOpen).toBe(true);
		await expect.poll(() => one(`[data-name="${name}"]`).dataset.showing).toBe('yes');
		within('[data-close]').click();
		await expect.poll(() => one(`[data-name="${name}"]`).dataset.showing).toBe('no');
		await expect.poll(isOpen).toBe(false);
	}
}

// The state its owner passes in as `open` closes the widget, wherever the widget was drawn.
for (const [mode, mount] of [
	['CSR', () => render(CwaPage)],
	['SSR', () => renderSSR(CwaPage)],
	['CSR, one component deeper', () => render(CwaNestedPage)],
	['SSR, one component deeper', () => renderSSR(CwaNestedPage)],
] as const) {
	test(`${mode}: a widget on the page follows the prop that controls it`, async () => {
		await mount();
		await follows('served');
	});

	test(`${mode}: a widget in content an @if draws follows the prop that controls it, also when drawn again`, async () => {
		await mount();
		const isDrawn = () => document.querySelector('[data-name="drawn"]') !== null;
		one('[data-show]').click();
		await expect.poll(isDrawn).toBe(true);
		await follows('drawn');
		one('[data-show]').click();
		await expect.poll(isDrawn).toBe(false);
		one('[data-show]').click();
		await expect.poll(isDrawn).toBe(true);
		await follows('drawn');
	});

	test(`${mode}: a widget in each row of a list an @if draws follows its own row's prop`, async () => {
		await mount();
		one('[data-show]').click();
		await expect.poll(() => document.querySelector('[data-name="second"]') !== null).toBe(true);
		await follows('first');
		await follows('second');
	});

	test(`${mode}: an @if inside the widget's content leaves the widget's own state alone`, async () => {
		await mount();
		one('[data-show]').click();
		await expect.poll(() => document.querySelector('[data-name="drawn"]') !== null).toBe(true);
		for (const name of ['served', 'drawn']) {
			const mark = () => one(`[data-name="${name}"] [data-fold-mark]`).textContent;
			one(`[data-name="${name}"] [data-add]`).click();
			await expect.poll(() => document.querySelector(`[data-name="${name}"] [data-extra]`) !== null).toBe(true);
			one(`[data-name="${name}"] [data-extra]`).click();
			await expect.poll(() => one(`[data-name="${name}"] [data-extra]`).textContent).toBe(`${name} 1`);
			await follows(name);
			await expect.poll(mark).toBe('kept shut');
			one(`[data-name="${name}"] [data-fold-trigger]`).click();
			await expect.poll(mark).toBe('kept open');
		}
	});
}
