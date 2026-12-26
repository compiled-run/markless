import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsrx';

// An attach reads a computed as a press handler does: its value at once, and the new one after a write.
afterEach(cleanup);

const cards = () => Array.from(document.querySelectorAll('p'), (card) => card.textContent);

for (const [mode, mount] of [
	['CSR', () => render(Page)],
	['SSR', () => renderSSR(Page)],
] as const)
	test(`${mode}: an attach reads a computed at once and again after its own write`, async () => {
		await mount();
		await expect.poll(cards).toEqual(['Dr Eve / Prof Eve, 8']);

		await userEvent.click(document.querySelector('button')!);

		await expect.poll(cards).toEqual(['Dr Eve / Prof Eve, 8', 'Dr Ada / Prof Ada, 8', 'Dr Bo / Prof Bo, 7']);
	});
