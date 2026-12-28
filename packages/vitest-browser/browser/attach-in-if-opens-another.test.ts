import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './attach-in-if-opens-another/page.tsui';

afterEach(cleanup);

async function starts(container: HTMLElement) {
	const find = (selector: string) => container.querySelector<HTMLElement>(selector);
	await expect.poll(() => find('.more')?.textContent).toBe('More');
	find('.count')!.click();
	await expect.poll(() => find('.count')!.textContent).toBe('1');
	find('.more')!.click();
	await expect.poll(() => find('.long')?.textContent).toBe('All of it');
	find('.close')!.click();
	await expect.poll(() => find('.open')).toBeNull();
}

// The attach runs while the page starts its @ifs, and the @if it opens holds one of its own.
test('CSR: a page starts when an attach in an @if opens another', async () => {
	await starts((await render(Page)).container);
});

test('SSR: a page starts when an attach in an @if opens another', async () => {
	await starts((await renderSSR(Page)).container);
});
