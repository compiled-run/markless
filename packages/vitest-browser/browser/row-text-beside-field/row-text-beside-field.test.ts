import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import { Page } from './page.tsui';

afterEach(() => cleanup());

type Rows = ReadonlyArray<readonly [id: number, name: string]>;

const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
const shown = () =>
	Object.fromEntries(
		[...document.querySelectorAll<HTMLElement>('[data-at]')].map((list) => [
			list.dataset.at,
			list.textContent!.replaceAll(/\s+/g, ''),
		]),
	);

const expected = (rows: Rows, now: number) => {
	const list = (text: (name: string, on: boolean) => string) => rows.map(([id, name]) => text(name, id === now)).join('');
	return {
		before: list((name) => name),
		pieces: list((name, on) => `${name}:${on ? 'on' : 'off'}.`),
		after: list((_, on) => `Pick${on ? 'on' : ''}`),
		'own-element': list((name, on) => `${name}is${on ? 'on' : 'off'}`),
		'with-if': list((name, on) => `${name},${on ? name : ''}`),
		'after-if': list((name, on) => `${on ? 'xy' : ''}${name}${name}`),
		parts: list((name) => name),
		textarea: list((name) => name),
		'inner-list': list((name) => name + name),
		...Object.fromEntries(
			['canvas', 'custom-element', 'attach', 'tabindex', 'parts-tabindex'].map((at) => [at, list((name) => name)]),
		),
	};
};

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const)
	test(`${mode}: a row keeps its field, and what is typed in it, while the text beside it changes`, async () => {
		await open();
		let rows: Rows = [[1, 'an'], [2, 'bo']];
		expect(shown()).toEqual(expected(rows, 1));
		const fields = [...document.querySelectorAll<HTMLInputElement>('input, textarea')];
		for (const [index, field] of fields.entries()) field.value = `typed ${index}`;
		fields[3]!.focus();
		const others = [...document.querySelectorAll('[data-keep]')];
		expect(others).toHaveLength(10);
		const kept = () => {
			expect(fields.map((field) => field.isConnected && field.value)).toEqual(fields.map((_, index) => `typed ${index}`));
			expect(document.activeElement).toBe(fields[3]);
			expect(others.filter((node) => !node.isConnected)).toEqual([]);
		};
		press('[data-at="after"] div:last-child button');
		await expect.poll(shown).toEqual(expected(rows, 2));
		kept();
		for (const [button, next] of [
			['rename', [[1, 'an!'], [2, 'bo!']]],
			['clear', [[1, ''], [2, '']]],
			['rename', [[1, '!'], [2, '!']]],
			['add', [[3, 'cat'], [1, '!'], [2, '!']]],
		] as ReadonlyArray<[string, Rows]>) {
			press(`[data-${button}]`);
			rows = next;
			await expect.poll(shown, { message: button }).toEqual(expected(rows, 2));
			kept();
		}
		press('[data-at="after"] div:first-child button');
		await expect.poll(shown).toEqual(expected(rows, 3));
		press('[data-mark]');
		await expect.poll(shown).toEqual(expected([[3, 'cat-'], [1, '!-'], [2, '!-']], 3));
		kept();
	});
