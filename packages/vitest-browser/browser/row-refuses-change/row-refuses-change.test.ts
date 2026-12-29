import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import { Page } from './page.tsui';

afterEach(() => cleanup());

const find = <E extends HTMLElement>(selector: string) => document.querySelector<E>(selector)!;
const field = (id: string) => find<HTMLInputElement>(`#${id}`);
const stored = (kind: string) => find(`#${kind}`).textContent;
const type = (id: string, text: string) => {
	field(id).focus();
	for (const letter of text) document.execCommand('insertText', false, letter);
};

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const) {
	test.each(['copy', 'whole', 'pair', 'spread', 'named', 'plain', 'inside', 'bare'])(`${mode}: a row's field goes back to what a callback stored that limits the text (%s)`, async (kind) => {
		await open();
		const [one, two] = [`${kind}-one`, `${kind}-two`];
		const first = field(one);
		if (kind === 'pair' || kind === 'bare') type(`${one}-draft`, 'mine');
		for (const more of ['abc', 'de', 'f']) {
			type(one, more);
			await expect.poll(() => [field(one).value, stored(kind)]).toEqual(['abc', 'abc|']);
		}
		expect(field(one)).toBe(first);
		expect(document.activeElement).toBe(first);
		if (kind === 'pair' || kind === 'bare') expect(field(`${one}-draft`).value).toBe('mine');
		type(two, 'vwxyz');
		await expect.poll(() => [field(two).value, stored(kind)]).toEqual(['vwx', 'abc|vwx']);
	});

	test.each(['copy', 'whole'])(`${mode}: what else the component keeps from the row's item stays (%s)`, async (kind) => {
		await open();
		const one = `${kind}-one`;
		const shown = () => find<HTMLElement>(`[data-open]:has(#${one})`).dataset.open;
		type(one, 'abc');
		await expect.poll(() => stored(kind)).toBe('abc|');
		find(`[data-opens=${one}]`).click();
		await expect.poll(shown).toBe('yes');
		type(one, 'd');
		await expect.poll(() => field(one).value).toBe('abc');
		expect(shown()).toBe('yes');
	});

	test(`${mode}: a field worked out with the component's own state keeps that state, and a field beside it its text`, async () => {
		await open();
		const [kind, one] = ['plain', 'plain-one'];
		type(one, 'abc');
		await expect.poll(() => stored(kind)).toBe('abc|');
		find(`[data-upper=${one}]`).click();
		await expect.poll(() => [field(one).value, !!field(`${one}-draft`)]).toEqual(['ABC', true]);
		type(`${one}-draft`, 'mine');
		type(one, 'd');
		await expect.poll(() => field(one).value).toBe('ABC');
		expect([field(`${one}-draft`).value, stored(kind)]).toEqual(['mine', 'abc|']);
	});

	test.each(['trims', 'trimmedList'])(`${mode}: a field that shows the stored text trimmed drops a space typed after it (%s)`, async (kind) => {
		await open();
		const one = `${kind}-one`;
		type(one, 'ab');
		await expect.poll(() => [field(one).value, stored(kind)]).toEqual(['ab', 'ab|']);
		type(one, ' ');
		await expect.poll(() => field(one).value).toBe('ab');
	});

	test(`${mode}: a callback that stores the text only at times gives it back at others`, async () => {
		await open();
		const [kind, one] = ['locked', 'locked-one'];
		type(one, 'ab');
		await expect.poll(() => [field(one).value, stored(kind)]).toEqual(['ab', 'ab|']);
		find('[data-lock]').click();
		await expect.poll(() => find('[data-lock]').textContent).toBe('locked');
		type(one, 'c');
		await expect.poll(() => [field(one).value, stored(kind)]).toEqual(['ab', 'ab|']);
	});
}
