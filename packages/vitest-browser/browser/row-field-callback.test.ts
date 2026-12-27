import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import TalkPage from './row-field-callback/talk-page.tsui';
import TalkFurtherPage from './row-field-callback/talk-further-page.tsui';
import TalkListPage from './row-field-callback/talk-list-page.tsui';
import TalkArmPage from './row-field-callback/talk-arm-page.tsui';

afterEach(() => cleanup());

async function namesItsRow({ container }: { readonly container: HTMLElement }) {
	const press = (selector: string) => container.querySelector<HTMLElement>(selector)!.click();
	const last = () => container.querySelector('[data-last]')?.textContent;
	press('[data-sign="a"]');
	await expect.poll(last).toBe('a-1:up');
	press('[data-more]');
	await expect.poll(() => container.querySelector('[data-sign="b"]')).not.toBeNull();
	press('[data-sign="b"]');
	await expect.poll(last).toBe('b-1:up');
}

test("CSR: a callback in a component of a row reads a field of the row's object", async () => {
	await namesItsRow(await render(TalkPage));
});

test("SSR: a callback in a component of a row reads a field of the row's object", async () => {
	await namesItsRow(await renderSSR(TalkPage));
});

test("CSR: a callback in an @if of a row reads a field of the row's object", async () => {
	await namesItsRow(await render(TalkArmPage));
});

test("SSR: a callback in an @if of a row reads a field of the row's object", async () => {
	await namesItsRow(await renderSSR(TalkArmPage));
});

test("CSR: a callback in a list of a row reads a field of the row's object", async () => {
	await namesItsRow(await render(TalkListPage));
});

test("SSR: a callback in a list of a row reads a field of the row's object", async () => {
	await namesItsRow(await renderSSR(TalkListPage));
});

test("CSR: a callback handed on to a list of a row reads a field of the row's object", async () => {
	await namesItsRow(await render(TalkFurtherPage));
});

test("SSR: a callback handed on to a list of a row reads a field of the row's object", async () => {
	await namesItsRow(await renderSSR(TalkFurtherPage));
});
