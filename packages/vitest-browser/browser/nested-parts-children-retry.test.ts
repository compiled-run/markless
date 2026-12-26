import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import { ListWithDrawer } from './nested-parts-children-retry/page.tsui';
import { service } from './nested-parts-children-retry/service.ts';

// A component that renders its children inside nested modal parts leaves the page's own @try able to retry.
afterEach(() => cleanup());
beforeEach(() => {
	service.listDown = true;
});

const WAIT = { timeout: 3_000, interval: 10 };

test.each([
	['CSR', () => render(ListWithDrawer)],
	['SSR', () => renderSSR(ListWithDrawer)],
] as const)('Try again loads the list beside a drawer that wraps its children in modal parts (%s)', async (_mode, mount) => {
	const errors: unknown[] = [];
	const onError = (event: PromiseRejectionEvent | ErrorEvent) =>
		errors.push('reason' in event ? event.reason : event.error);
	addEventListener('unhandledrejection', onError);
	addEventListener('error', onError);
	try {
		const container = (await mount()).container as HTMLElement;
		await expect.poll(() => container.querySelector('[data-error]')?.textContent, WAIT).toMatch('list offline');
		expect(container.querySelector('[data-drawer-body] [data-ticket]')?.textContent).toBe('ticket 12');
		service.listDown = false;
		container.querySelector<HTMLElement>('[data-reset]')!.click();
		await expect
			.poll(() => [...container.querySelectorAll('[data-list] li')].map((item) => item.textContent), WAIT)
			.toEqual(['first', 'second']);
		expect(container.querySelector('[data-error]')).toBeNull();
		expect(container.querySelector('[data-drawer-body] [data-ticket]')?.textContent).toBe('ticket 12');
		expect(errors.map(String)).toEqual([]);
	} finally {
		removeEventListener('unhandledrejection', onError);
		removeEventListener('error', onError);
	}
});
