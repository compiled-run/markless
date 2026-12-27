import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import NestedPage from './awcs-nested-page.tsui';
import Page from './awcs-page.tsui';
import RowsPage from './awcs-rows-page.tsui';

// A widget an `@if` arm renders in the browser is as rendered as one the page served: an empty callback slot is a no-op, not an unresolved instance.
afterEach(() => cleanup());

const triggers = () => document.querySelectorAll<HTMLElement>('[data-fold-trigger]');
const contents = () =>
	[...document.querySelectorAll<HTMLElement>('[data-fold-content]')].map((one) => one.hidden);
const toggles = () => document.querySelector('[data-toggles]')?.textContent;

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

for (const mode of ['CSR', 'SSR'] as const) {
	test(`${mode}: widgets an arm renders answer their triggers, with and without a consumer callback`, async () => {
		const errors = await collectingErrors(async () => {
			if (mode === 'CSR') await render(Page);
			else await renderSSR(Page);
			document.querySelector<HTMLElement>('[data-open]')!.click();
			await expect.poll(toggles).toBe('0');

			triggers()[1]!.click();
			await expect.poll(toggles).toBe('1');
			await expect.poll(contents).toEqual([true, false, true]);

			triggers()[2]!.click();
			await expect.poll(contents).toEqual([true, false, false]);
		});
		expect(errors).toEqual([]);
	});

	test(`${mode}: a widget in an arm inside another widget's content, in a keyed row, answers its trigger`, async () => {
		const errors = await collectingErrors(async () => {
			if (mode === 'CSR') await render(RowsPage);
			else await renderSSR(RowsPage);
			document.querySelector<HTMLElement>('[data-drawer-trigger]')!.click();
			await expect.poll(() => triggers().length).toBe(1);

			triggers()[0]!.click();
			await expect.poll(contents).toEqual([false]);
		});
		expect(errors).toEqual([]);
	});

	test(`${mode}: a widget in an arm of a component the page composes tells the component that wrote its callback`, async () => {
		const errors = await collectingErrors(async () => {
			if (mode === 'CSR') await render(NestedPage);
			else await renderSSR(NestedPage);
			document.querySelector<HTMLElement>('[data-open]')!.click();
			await expect.poll(toggles).toBe('0');

			triggers()[0]!.click();
			await expect.poll(contents).toEqual([false]);
			await expect.poll(toggles).toBe('1');
			expect(document.querySelector('[data-pressed]')!.textContent).toBe('1');
		});
		expect(errors).toEqual([]);
	});
}
