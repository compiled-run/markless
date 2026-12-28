import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import AlwaysPage from './list-in-if-keeps-row/always-page.tsui';
import HandedPage from './list-in-if-keeps-row/handed-page.tsui';
import PlainPage from './list-in-if-keeps-row/plain-page.tsui';

// A list a row shows through an @if updates by itself: the row keeps its elements.
afterEach(() => cleanup());

async function theRowStays({ container }: { readonly container: HTMLElement }) {
	const row = (id: string) => container.querySelector<HTMLElement>(`[data-row="${id}"]`)!;
	const press = (name: string) => container.querySelector<HTMLElement>(`[data-${name}]`)!.click();
	const signs = (id: string) => [...row(id).querySelectorAll('b')].map((sign) => sign.textContent).join(' ');
	const kept = row('a');
	row('a').querySelector('input')!.value = 'typed';
	press('more');
	await expect.poll(() => signs('a')).toBe('x1 y1');
	press('count');
	await expect.poll(() => signs('a')).toBe('x2 y2');
	expect(row('a')).toBe(kept);
	expect(row('a').querySelector('input')!.value).toBe('typed');
	press('open');
	await expect.poll(() => signs('b')).toBe('y2');
	press('count');
	await expect.poll(() => signs('b')).toBe('y3');
	expect(signs('a')).toBe('x3 y3');
}

test('CSR: a list of its own', async () => {
	await theRowStays(await render(PlainPage));
});

test('SSR: a list of its own', async () => {
	await theRowStays(await renderSSR(PlainPage));
});

test('CSR: a list of a component it shows', async () => {
	await theRowStays(await render(HandedPage));
});

test('SSR: a list of a component it shows', async () => {
	await theRowStays(await renderSSR(HandedPage));
});

test('CSR: a list of a component always shown', async () => {
	await theRowStays(await render(AlwaysPage));
});

test('SSR: a list of a component always shown', async () => {
	await theRowStays(await renderSSR(AlwaysPage));
});
