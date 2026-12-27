import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import OacPage from './oac-page.tsui';

const failures: string[] = [];
const onFailure = (event: PromiseRejectionEvent | ErrorEvent) => {
	event.preventDefault();
	failures.push(String('reason' in event ? event.reason : event.message));
};

afterEach(() => {
	window.removeEventListener('unhandledrejection', onFailure);
	window.removeEventListener('error', onFailure);
	failures.length = 0;
	return cleanup();
});

const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
const shown = () => document.querySelector('[data-row]')!.textContent!.trim();

// A nested @if redraws while a write a moment later closes the @if around it.
for (const [mode, mount] of [
	['CSR', () => render(OacPage)],
	['SSR', () => renderSSR(OacPage)],
] as const) {
	for (const when of ['same', 'next', 'later']) {
		test(`${mode}: the outer @if replaces a nested one that was still being redrawn (${when})`, async () => {
			window.addEventListener('unhandledrejection', onFailure);
			window.addEventListener('error', onFailure);
			await mount();
			for (let round = 0; round < 3; round++) {
				press(`[data-${when}]`);
				await expect.poll(shown).toBe('Working');
				press('[data-back]');
				await expect.poll(shown).toBe('Saved');
				press('[data-clear]');
				await expect.poll(shown).toBe('Idle');
				press('[data-back]');
				await expect.poll(shown).toBe('Saved');
			}
			expect(failures).toEqual([]);
		});
	}
}
