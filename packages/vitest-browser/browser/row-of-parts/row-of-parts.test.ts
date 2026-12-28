import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import { Page } from './page.tsui';

afterEach(() => cleanup());

type Rows = ReadonlyArray<readonly [id: number, name: string]>;

const lists = () => [...document.querySelectorAll<HTMLElement>('[data-at]')];
const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
const pick = (at: string, row: number) => document.querySelectorAll<HTMLElement>(`[data-at="${at}"] button`)[row]!.click();
const unspaced = (text: string) => text.replaceAll(/\s+/g, '');
const shown = () => ({
	current: document.querySelector('output')!.textContent,
	...Object.fromEntries(
		lists().map((list) => [
			list.dataset.at,
			[
				unspaced(list.textContent!),
				...[...list.querySelectorAll('p, input, b')].map((node) => node.className || (node as HTMLElement).title),
			],
		]),
	),
});

const expected = (rows: Rows, now: number) => {
	const list = (text: (name: string, on: boolean) => string, marks: (name: string, on: string) => string[]) => [
		unspaced(rows.map(([id, name]) => text(name, id === now)).join('')),
		...rows.flatMap(([id, name]) => marks(name, id === now ? 'on' : '')),
	];
	return {
		current: String(now),
		attribute: list(() => 'Pick', (_, on) => [on]),
		'text-first': list((name, on) => `${name}:${on ? '*' : ''}Pick`, () => ['']),
		'text-between': list((name, on) => `Pick${name}${on ? 'now' : ''}`, () => ['']),
		inside: list((name) => `Pick${name}`, (name, on) => ['', name, on]),
		'space-before': list(() => 'Pick', (_, on) => [on, '']),
		'space-arm': list(() => 'Pick', (_, on) => ['', on]),
	};
};

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const) {
	test(`${mode}: a row of several parts, or with a space before its element, answers its button and keeps its field`, async () => {
		await open();
		let rows: Rows = [[1, 'ann'], [2, 'bob']];
		let now = 1;
		expect(shown()).toEqual(expected(rows, now));
		const fields = [...document.querySelectorAll('input')];
		for (const [index, field] of fields.entries()) field.value = `typed ${index}`;
		fields[1]!.focus();
		const kept = () => {
			expect(fields.map((field) => field.isConnected && field.value)).toEqual(fields.map((_, index) => `typed ${index}`));
			expect(document.activeElement).toBe(fields[1]);
		};
		const names = lists().map((list) => list.dataset.at!);
		for (const at of names) {
			now = 3 - now;
			pick(at, now - 1);
			await expect.poll(shown, { message: at }).toEqual(expected(rows, now));
			kept();
		}
		for (const [button, next] of [
			['rename', [[1, 'ann!'], [2, 'bob!']]],
			['clear', [[1, ''], [2, '']]],
			['rename', [[1, '!'], [2, '!']]],
			['add', [[3, 'cat'], [1, '!'], [2, '!']]],
		] as ReadonlyArray<[string, Rows]>) {
			press(`[data-${button}]`);
			rows = next;
			await expect.poll(shown, { message: button }).toEqual(expected(rows, now));
			kept();
		}
		for (const at of names)
			for (const row of [0, 2]) {
				pick(at, row);
				await expect.poll(shown, { message: at }).toEqual(expected(rows, rows[row]![0]));
				kept();
			}
	});
}
