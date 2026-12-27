import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from './page.tsui';

// A value changes while the @if hides its reader; back on the page, the reader follows the change that undoes it.

afterEach(cleanup);

const text = (selector: string) => document.querySelector(selector)?.textContent;
const click = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();

async function changeWhileAway() {
	click('[data-open]');
	await expect.poll(() => text('[data-badge]')).toBe('OPEN');
	click('[data-close]');
	await expect.poll(() => text('[data-badge]')).toBe('CLOSED');
	click('[data-member]');
	await expect.poll(() => text('[data-who]')).toBe('member');
	click('[data-open]');
	click('[data-member]');
	await expect.poll(() => text('[data-badge]')).toBe('OPEN');
	click('[data-close]');
	await expect.poll(() => text('[data-badge]')).toBe('CLOSED');
}

test('SSR: a computed value changed while its reader was away changes back', async () => {
	await renderSSR(Page);
	await changeWhileAway();
});

test('CSR: a computed value changed while its reader was away changes back', async () => {
	await render(Page);
	await changeWhileAway();
});
