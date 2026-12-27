import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import AttachAwaitsPage from './attach-awaits-page.tsui';

const page = globalThis as { __answer?: Promise<string>; __stopped?: number };
const panel = () => document.querySelector<HTMLElement>('[data-panel]')!;
const phase = () => document.querySelector('[data-phase]')!.textContent;
const press = () => document.querySelector<HTMLElement>('[data-toggle]')!.click();

afterEach(() => cleanup());

for (const [mode, mount] of [
	['CSR', () => render(AttachAwaitsPage)],
	['SSR', () => renderSSR(AttachAwaitsPage)],
] as const) {
	test(`${mode}: the page shows while an attach waits, and shows what it waited for`, async () => {
		let answer!: (text: string) => void;
		page.__answer = new Promise((resolve) => (answer = resolve));
		page.__stopped = 0;
		await mount();
		press();
		await expect.poll(() => panel().hidden).toBe(false);
		await expect.poll(phase).toBe('Looking');
		answer('Found');
		await expect.poll(phase).toBe('Found');
		expect(page.__stopped).toBe(0);
		press();
		await expect.poll(() => page.__stopped).toBe(1);
	});

	test(`${mode}: an attach that ends after its element left still cleans up`, async () => {
		let answer!: (text: string) => void;
		page.__answer = new Promise((resolve) => (answer = resolve));
		page.__stopped = 0;
		await mount();
		press();
		await expect.poll(() => panel().hidden).toBe(false);
		press();
		await expect.poll(() => panel().hidden).toBe(true);
		answer('Late');
		await expect.poll(() => page.__stopped).toBe(1);
	});
}
