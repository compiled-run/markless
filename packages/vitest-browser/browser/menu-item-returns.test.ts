import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './menu-item-returns/page.tsui';

const errors: string[] = [];
const keep = (event: ErrorEvent | PromiseRejectionEvent) => {
	errors.push(String('reason' in event ? event.reason : event.error).slice(0, 400));
	event.preventDefault();
};
addEventListener('error', keep);
addEventListener('unhandledrejection', keep);

afterEach(() => {
	errors.length = 0;
	return cleanup();
});

const words = (root: ParentNode) => [...root.querySelectorAll('[role=menuitem]')].map((each) => each.textContent).join();

async function turns(container: HTMLElement) {
	await expect.poll(() => words(container)).toBe('Hold,Send');
	for (const [press, want] of [
		['#turn', 'Hold'],
		['#turn', 'Hold,Send'],
		['#hold', 'Resume,Hold,Send'],
		['#turn', 'Resume,Hold'],
		['#turn', 'Resume,Hold,Send'],
		['#hold', 'Hold,Send'],
	] as const) {
		container.querySelector<HTMLElement>(press)!.click();
		await expect.poll(() => `${words(container)}${errors.join()}`).toBe(want);
	}
}

// The @if's item looks for a toolbar around it, and there is none: showing it must not file one.
test('CSR: a menu item comes back to its list after an @if beside it showed another', async () => {
	await turns((await render(Page)).container);
});

test('SSR: a menu item comes back to its list after an @if beside it showed another', async () => {
	await turns((await renderSSR(Page)).container);
});
