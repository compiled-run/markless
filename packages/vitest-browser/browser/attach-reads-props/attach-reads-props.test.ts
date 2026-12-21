import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import BadgedPage from './badged-page.tsrx';
import LaterPage from './later-page.tsrx';
import ServedPage from './served-page.tsrx';

// An inline attach in a composed child's @if arm reads the child's props where the caller keeps them,
// not from the copy the child was served with, which is stale or absent.
afterEach(cleanup);

const card = () => document.querySelector<HTMLElement>('[data-card]');
const attached = () => card()?.getAttribute('data-attached') ?? null;
const hidden = () => document.querySelector('[data-hidden]')?.textContent;

for (const mode of ['CSR', 'SSR'] as const) {
	test(`${mode}: an inline attach in an @if arm the browser renders reads its component's prop`, async () => {
		if (mode === 'CSR') await render(LaterPage);
		else await renderSSR(LaterPage);
		document.querySelector<HTMLElement>('[data-show]')!.click();
		await expect.poll(attached).toBe('c1');
		card()!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		await expect.poll(hidden).toBe('c1');
		await expect.poll(card).toBe(null);
	});

	test(`${mode}: an inline attach in an @if arm the browser renders by running it reads its component's prop`, async () => {
		if (mode === 'CSR') await render(BadgedPage);
		else await renderSSR(BadgedPage);
		document.querySelector<HTMLElement>('[data-show]')!.click();
		await expect.poll(attached).toBe('c1');
		card()!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		await expect.poll(hidden).toBe('c1');
		await expect.poll(card).toBe(null);
	});

	test(`${mode}: an inline attach in an @if arm the page served reads its component's prop`, async () => {
		if (mode === 'CSR') await render(ServedPage);
		else await renderSSR(ServedPage);
		await expect.poll(attached).toBe('c0');
		card()!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		await expect.poll(hidden).toBe('c0');
		await expect.poll(card).toBe(null);
	});
}
