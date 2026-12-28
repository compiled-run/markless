import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import TakenAway from './fixtures/overlay-taken-away.tsui';

afterEach(async () => {
	vi.restoreAllMocks();
	await cleanup();
	document.body.removeAttribute('style');
});

const at = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const rows = () => [...document.querySelectorAll('[data-row]')].map((row) => row.getAttribute('data-row'));

for (const mode of ['CSR', 'SSR']) {
	test(`${mode}: an open dialog that goes away with its list row gives the page back`, async () => {
		const said = vi.spyOn(console, 'error');
		await (mode === 'CSR' ? render(TakenAway) : renderSSR(TakenAway));
		for (const name of ['b', 'a']) {
			at(`[data-row=${name}] [data-ask]`).click();
			await expect.poll(() => at('[data-behind]').inert).toBe(true);
			at(`[data-row=${name}] [data-delete]`).click();
			await expect.poll(rows).not.toContain(name);
			await expect.poll(() => at('[data-behind]').inert).toBe(false);
			expect(at('[data-behind]').hasAttribute('aria-hidden')).toBe(false);
			expect(document.body.style.overflow).toBe('');
		}
		document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		expect(said.mock.calls.filter(([text]) => String(text).includes('overlay'))).toEqual([]);
	});

	test(`${mode}: a list that closes and takes its own row away leaves nothing open`, async () => {
		const said = vi.spyOn(console, 'error');
		await (mode === 'CSR' ? render(TakenAway) : renderSSR(TakenAway));
		at('[data-row=b] [data-pick]').click();
		await expect.poll(() => at('[data-row=b] [data-list]').hidden).toBe(false);
		at('[data-row=b] [data-choose]').click();
		await expect.poll(rows).toEqual(['a', 'c']);
		at('[data-behind]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		expect(said.mock.calls.filter(([text]) => String(text).includes('overlay'))).toEqual([]);
	});
}
