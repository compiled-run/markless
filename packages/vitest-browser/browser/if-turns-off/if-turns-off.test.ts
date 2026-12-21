import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import NotePage from './note-page.tsrx';
import ServedNotePage from './served-note-page.tsrx';
import TonePage from './tone-page.tsrx';

// An @if holding an @else if chain: when the outer test turns false, the inner
// test reads undefined, which matches no arm. That is no arm showing, not an arm the update failed to resolve.
afterEach(() => cleanup());

async function collectingErrors(run: () => Promise<void>): Promise<unknown[]> {
	const errors: unknown[] = [];
	const onError = (event: ErrorEvent | PromiseRejectionEvent) =>
		errors.push('reason' in event ? event.reason : event.error);
	window.addEventListener('error', onError);
	window.addEventListener('unhandledrejection', onError);
	try {
		await run();
		await new Promise((resolve) => setTimeout(resolve, 50));
	} finally {
		window.removeEventListener('error', onError);
		window.removeEventListener('unhandledrejection', onError);
	}
	return errors;
}

const count = (selector: string) => () => document.querySelectorAll(selector).length;
const click = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();

for (const mode of ['CSR', 'SSR'] as const) {
	test(`${mode}: content the browser first showed goes when its @if turns false`, async () => {
		const errors = await collectingErrors(async () => {
			if (mode === 'CSR') await render(NotePage);
			else await renderSSR(NotePage);
			expect(count('[data-note]')()).toBe(0);
			click('[data-post]');
			await expect.poll(count('[data-note] b')).toBe(1);
			click('[data-dismiss]');
			await expect.poll(count('[data-note]')).toBe(0);
		});
		expect(errors).toEqual([]);
	});

	test(`${mode}: content the page served goes when its @if turns false, and comes back for a new value`, async () => {
		const errors = await collectingErrors(async () => {
			if (mode === 'CSR') await render(ServedNotePage);
			else await renderSSR(ServedNotePage);
			expect(count('[data-note] i')()).toBe(1);
			click('[data-dismiss]');
			await expect.poll(count('[data-note]')).toBe(0);
			click('[data-post]');
			await expect.poll(count('[data-note] b')).toBe(1);
			click('[data-dismiss]');
			await expect.poll(count('[data-note]')).toBe(0);
		});
		expect(errors).toEqual([]);
	});

	test(`${mode}: an @if holding an @else if chain that ends in @else goes when it turns false`, async () => {
		const errors = await collectingErrors(async () => {
			if (mode === 'CSR') await render(TonePage);
			else await renderSSR(TonePage);
			click('[data-raise]');
			await expect.poll(count('[data-alert] em')).toBe(1);
			click('[data-hide]');
			await expect.poll(count('[data-alert]')).toBe(0);
		});
		expect(errors).toEqual([]);
	});
}
