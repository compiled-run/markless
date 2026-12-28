import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

// A handler of a row's component gets the value its row works out, as the page is when the handler reads it.

afterEach(() => cleanup());

const find = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const soon = (check: () => void) => vi.waitFor(check, { interval: 5 });
const said = () => find('output').textContent;

async function press(at: string, button = '[data-own]'): Promise<string | null> {
	find('[data-clear]').click();
	await soon(() => expect(said()).toBe(''));
	const count = document.querySelectorAll(`[data-at="${at}"] ${button}`).length;
	for (let row = 0; row < count; row++) {
		const before = said();
		document.querySelectorAll<HTMLElement>(`[data-at="${at}"] ${button}`)[row]!.click();
		await soon(() => expect(said()).not.toBe(before));
	}
	return said();
}

async function eachList(): Promise<void> {
	for (const at of ['own', 'helper', 'nested', 'arm', 'list']) expect(await press(at), at).toMatch(/^false(, false)+$/);
	find('[data-select]').click();
	for (const at of ['own', 'helper', 'arm', 'list']) expect(await press(at), at).toBe('false, true');
	expect(await press('list', '[data-inner]')).toBe('false, true');
	expect(await press('rowonly')).toBe('10, 20');
	expect(await press('spread')).toBe('"1a", "2b"');
	expect(await press('field')).toBe('"not picked", "picked"');
	for (const button of ['[data-own]', '[data-inner]'])
		expect(await press('imported', button)).toBe('{"id":1,"at":0,"on":false}, {"id":2,"at":1,"on":true}');
	find('[data-part]').click();
	expect(await press('nested')).toBe('false, true, false');
	find('[data-rename]').click();
	expect(await press('spread')).toBe('"1a", "2new"');
	find('[data-add]').click();
	for (const at of ['own', 'arm', 'list']) expect(await press(at), at).toBe('true, false, false');
	expect(await press('imported')).toBe('{"id":3,"at":0,"on":true}, {"id":1,"at":1,"on":false}, {"id":2,"at":2,"on":false}');
	expect(await press('spread')).toBe('"3c", "1a", "2new"');
	find('[data-select]').click();
	find('[data-clear]').click();
	await soon(() => expect(said()).toBe(''));
	find('[data-at="again"] li:nth-child(2) [data-own]').click();
	await soon(() => expect(said()).toBe('false, "true BUTTON"'));
	find('[data-clear]').click();
	await soon(() => expect(said()).toBe(''));
	for (const button of document.querySelectorAll<HTMLElement>('[data-at="choosing"] [data-own]')) button.click();
	await soon(() => expect(said()).toBe('"ctrue", "atrue", "newtrue"'));
}

test("browser: a row component's handler reads the value its row works out", async () => {
	await render(Page);
	await eachList();
});

test("server: a row component's handler reads the value its row works out", async () => {
	await renderSSR(Page);
	await eachList();
});
