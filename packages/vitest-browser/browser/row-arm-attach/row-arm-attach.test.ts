// An attach inside an @if arm of a keyed row's component runs when the arm opens, and later events still dispatch.
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import AsyncRowsPage from './async-rows-page.tsrx';
import RowsPage from './rows-page.tsrx';

afterEach(cleanup);

const one = (selector: string) => {
	const found = document.querySelector<HTMLElement>(selector);
	if (!found) throw new Error(`Expected ${selector} on the page.`);
	return found;
};

async function withoutErrors(run: () => Promise<void>) {
	const errors: unknown[] = [];
	const onError = (event: ErrorEvent | PromiseRejectionEvent) =>
		errors.push('reason' in event ? event.reason : event.error);
	const onConsole = console.error;
	console.error = (...args: unknown[]) => {
		errors.push(args);
		onConsole(...args);
	};
	window.addEventListener('error', onError);
	window.addEventListener('unhandledrejection', onError);
	try {
		await run();
		expect(errors).toEqual([]);
	} finally {
		console.error = onConsole;
		window.removeEventListener('error', onError);
		window.removeEventListener('unhandledrejection', onError);
	}
}

async function opensArms() {
	await expect.poll(() => document.querySelector('[data-link="b"]')).not.toBeNull();
	one('[data-return="b"]').click();
	await expect.poll(() => one('[data-link="b"]').dataset.attached).toBe('yes');
	expect(document.activeElement).toBe(one('[data-link="b"]'));

	one('[data-return="c"]').click();
	await expect.poll(() => one('[data-link="c"]').dataset.attached).toBe('yes');
	expect(document.activeElement).toBe(one('[data-link="c"]'));
	expect(one('[data-link="b"]').dataset.attached).toBeUndefined();
}

for (const [mode, draw] of [
	['client-rendered', () => render(RowsPage)],
	['server-rendered', () => renderSSR(RowsPage)],
] as const) {
	test(`${mode}: an attach in a row component's @if arm runs when the arm opens, and later presses still work`, async () => {
		await withoutErrors(async () => {
			await draw();
			await opensArms();
			one('[data-count]').click();
			await expect.poll(() => one('[data-count]').textContent).toBe('pressed 1');
		});
	});
}

for (const [mode, draw] of [
	['client-rendered', () => render(AsyncRowsPage)],
	['server-rendered', () => renderSSR(AsyncRowsPage)],
] as const) {
	test(`${mode}: rows from a @try whose arm reads a shared() store run its attach, and a document key still reaches the rows' handle`, async () => {
		await withoutErrors(async () => {
			await draw();
			await opensArms();
			await userEvent.keyboard('{ArrowDown}');
			await expect.poll(() => one('[data-keys]').textContent).toBe('keys 1');
			expect(document.activeElement).toBe(one('[data-link="a"]'));
			await userEvent.keyboard('{ArrowDown}');
			await expect.poll(() => one('[data-keys]').textContent).toBe('keys 2');
		});
	});
}
