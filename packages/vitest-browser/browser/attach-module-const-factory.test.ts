import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import { Form } from './attach-module-const-factory/page.tsrx';

// An attach= value built by a factory the module keeps in a const runs, updates, and leaves the handlers working.
afterEach(() => cleanup());

const WAIT = { timeout: 3_000, interval: 10 };

test.each([
	['CSR', () => render(Form)],
	['SSR', () => renderSSR(Form)],
] as const)('a module-level attach factory draws and redraws its element (%s)', async (_mode, mount) => {
	const errors: unknown[] = [];
	const onError = (event: PromiseRejectionEvent | ErrorEvent) =>
		errors.push('reason' in event ? event.reason : event.error);
	addEventListener('unhandledrejection', onError);
	addEventListener('error', onError);
	try {
		const container = (await mount()).container as HTMLElement;
		const items = () => [...container.querySelectorAll('[data-item]')].map((item) => item.textContent);
		await expect.poll(items, WAIT).toEqual(['a']);
		await expect.poll(() => container.querySelector<HTMLElement>('[data-picked]')?.dataset.mark, WAIT).toBe('ready');
		await expect.poll(() => container.querySelector<HTMLElement>('[data-add]')?.dataset.stamped, WAIT).toBe('yes');
		container.querySelector<HTMLElement>('[data-add]')!.click();
		await expect.poll(items, WAIT).toEqual(['a', 'b']);
		expect(container.querySelector('[data-extra]')?.textContent).toBe('more');
		container.querySelector<HTMLElement>('[data-item="b"]')!.click();
		await expect.poll(() => container.querySelector('[data-picked]')?.textContent, WAIT).toBe('b');
		expect(errors.map(String)).toEqual([]);
	} finally {
		removeEventListener('unhandledrejection', onError);
		removeEventListener('error', onError);
	}
});
