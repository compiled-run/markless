import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import { Neighbours } from './neighbours.tsui';
import { Page } from './page.tsui';

afterEach(() => cleanup());

const field = (id: string) => document.querySelector<HTMLInputElement>(`#${id}`)!;
const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
const shown = () => ['one', 'two'].map((id) => [field(id).value, field(id).title, field(id).parentElement!.dataset.empty]);

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const)
	test(`${mode}: a row keeps its field while the shared state it reads takes the row's new item`, async () => {
		await open();
		const [one, two] = [field('one'), field('two')];
		const atFirst = shown()[1];
		press('[data-tries]');
		await expect.poll(() => document.querySelector('[data-tries]')!.textContent).toBe('1');
		one.focus();
		let typed = '';
		for (const letter of 'joe') {
			document.execCommand('insertText', false, letter);
			typed += letter;
			await expect.poll(() => document.querySelector('output')!.textContent).toBe(`${typed}|`);
			await expect.poll(() => one.title).toBe(`${typed.length} letters`);
			expect(field('one')).toBe(one);
			expect(document.activeElement).toBe(one);
			expect(one.value).toBe(typed);
		}
		expect(shown()[1]).toEqual(atFirst);
		press('[data-set]');
		await expect.poll(() => shown().map(([value, title]) => [value, title])).toEqual([['one', '3 letters'], ['two', '3 letters']]);
		expect([field('one'), field('two')]).toEqual([one, two]);
		expect(document.querySelector('[data-tries]')!.textContent).toBe('1');
	});

const beside: Record<string, (value: string, on: boolean) => string> = {
	texts: (value) => `${value ? '' : '*'}shut`,
	clearable: (value) => (value ? 'x' : ''),
	around: (value, on) => (on ? 'here*' : '') + (value ? '' : 'required'),
	free: (_, on) => `${on ? '*' : ''}shut`,
};

for (const [mode, open] of [
	['browser', () => render(Neighbours)],
	['server', () => renderSSR(Neighbours)],
] as const)
	test.each(Object.keys(beside))(`${mode}: so does one with something else beside the field (%s)`, async (kind) => {
		await open();
		const rows = () => [...document.querySelector(`[data-at="${kind}"]`)!.children].map((row) => row.textContent);
		const first = field(`${kind}-one`);
		first.focus();
		let typed = '';
		for (const letter of 'joe') {
			document.execCommand('insertText', false, letter);
			typed += letter;
			await expect.poll(rows).toEqual([beside[kind]!(typed, true), beside[kind]!('', false)]);
			expect(document.activeElement).toBe(first);
			expect(first.value).toBe(typed);
		}
		for (typed of ['jo', 'j', '']) {
			document.execCommand('delete');
			await expect.poll(rows).toEqual([beside[kind]!(typed, true), beside[kind]!('', false)]);
			expect(document.activeElement).toBe(first);
			expect(first.value).toBe(typed);
		}
	});
