import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import Page from './page.tsui';

// Text written beside {children} changes in its own place, in an element and in a dynamic tag.
afterEach(() => cleanup());

for (const mode of ['served', 'drawn in the browser'] as const) {
	test(`${mode}: text beside children leaves the children as they are`, async () => {
		const { container } = await (mode === 'served' ? renderSSR(Page) : render(Page));
		const notes = [...container.querySelectorAll<HTMLElement>('[data-note]')];
		const texts = () => notes.map((note) => note.textContent);
		const tapAll = () => notes.forEach((note) => note.click());

		expect(texts()).toEqual(['plain tapped 0', 'tagged tapped 0', 'is bold tapped 0', 'live tapped 0', '0 taps on before']);
		tapAll();
		await expect.poll(texts).toEqual(['plain tapped 1', 'tagged tapped 1', 'is bold tapped 1', 'live tapped 1', '1 taps on before']);
		container.querySelector('button')!.click();
		await expect.poll(() => texts()[3]).toBe('live! tapped 1');
		tapAll();
		await expect.poll(texts).toEqual(['plain tapped 2', 'tagged tapped 2', 'is bold tapped 2', 'live! tapped 2', '2 taps on before']);
	});
}
