import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import { Form } from './form.tsui';
import { Page } from './page.tsui';

afterEach(() => cleanup());

const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
const sections = () => [...document.querySelectorAll<HTMLElement>('[data-at]')];
const shown = () =>
	Object.fromEntries(sections().map((list) => [list.dataset.at, [...list.children].map((row) => row.textContent).join('|')]));
const fields = () => Object.fromEntries(sections().map((list) => [list.dataset.at, [...list.querySelectorAll('input')]]));

const expected = (ann: string, on: boolean) => {
	const both = (row: (name: string, on: boolean) => string) => `${row(ann, on)}|${row('bob', !on)}`;
	return {
		'text-after': both((_, on) => (on ? '*' : '')),
		'text-before': both((_, on) => (on ? '*' : '')),
		'text-between': both((name, on) => `${name}: ${on ? '*' : ''} for ${name}!${on ? 'yes' : 'no'}`),
		if: both((_, on) => (on ? 'x' : '')),
		'if-first': both((_, on) => (on ? 'x' : '')),
		'if-not': both((_, on) => (on ? '' : 'required')),
		'if-else': both((_, on) => (on ? 'x' : 'y')),
		'if-reads': both((name, on) => (on ? name : '')),
		'if-text': both((name, on) => `${name}${on ? 'x*' : ''}`),
		'if-then-text': both((name, on) => `${on ? 'x' : ''}${name}${name}`),
		'if-two': both((name, on) => (on ? 'x' : name)),
		'if-inside': both((name, on) => (on && name !== 'bob' ? name : '')),
		'if-handler': both((_, on) => (on ? 'clear' : '')),
		'if-part': both((_, on) => (on ? '*' : '')),
		'if-part-text': both((name, on) => `${name}${on ? '*' : ''}${name}`),
		'if-twins': both(() => 'go'),
		part: both((_, on) => (on ? '*yes' : '-')),
		switch: both((name, on) => (!on ? 'none' : name === 'ann' ? 'first' : name === 'bob' ? 'second' : 'none')),
	};
};

const beside = (kind: string) => [...document.querySelector(`[data-at="${kind}"]`)!.children].map((row) => row.textContent);
const besideField: Record<string, (value: string) => string> = {
	required: (value) => (value ? '' : 'required'),
	area: (value) => (value ? '' : 'required'),
	far: (value) => (value ? '' : 'required'),
	'far-whole': (value) => (value ? '' : 'required'),
	short: (value) => (value.length < 3 ? 'too short' : ''),
	clearable: (value) => (value ? 'clear' : ''),
	cleared: (value) => (value ? 'clear' : ''),
	'counted-within': (value) => (value ? 'tried 0' : ''),
	counted: (value) => (value ? 'tried 0' : ''),
	letters: (value) => value,
};

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const) {
	test(`${mode}: a row keeps its field, and what is typed in it, while its text and its @if follow the item`, async () => {
		await open();
		expect(shown()).toEqual(expected('ann', false));
		const before = fields();
		for (const [at, inputs] of Object.entries(before)) for (const [index, input] of inputs.entries()) input.value = `${at} ${index}`;
		const kept = () =>
			Object.entries(fields()).flatMap(([at, inputs]) =>
				inputs.every((input, index) => input === before[at]![index] && input.value === `${at} ${index}`) ? [] : [at],
			);
		let on = false;
		for (let turn = 0; turn < 3; turn++) {
			press('[data-flip]');
			on = !on;
			await expect.poll(shown).toEqual(expected('ann', on));
			expect(kept()).toEqual([]);
		}
		press('[data-rename]');
		await expect.poll(shown).toEqual(expected('amy', on));
		press('[data-flip]');
		press('[data-flip]');
		await expect.poll(shown).toEqual(expected('amy', on));
		expect(kept()).toEqual([]);
		press('[data-flip]');
		await expect.poll(shown).toEqual(expected('amy', !on));
		press('[data-at="if-twins"] button');
		await expect.poll(() => document.querySelector('output')!.textContent).toBe('amy off ');
		press('[data-flip]');
		await expect.poll(shown).toEqual(expected('amy', on));
		press('[data-at="if-twins"] button');
		await expect.poll(() => document.querySelector('output')!.textContent).toBe('amy off amy on ');
		press('[data-flip]');
		await expect.poll(shown).toEqual(expected('amy', !on));
		press('[data-at="if-handler"] button');
		await expect.poll(() => shown()['if-handler']).toBe('|');
		expect(kept()).toEqual([]);
	});

	test(`${mode}: a row whose text and @if change together keeps its field`, async () => {
		await open();
		const before = fields();
		press('[data-flip]');
		await expect.poll(shown).toEqual(expected('ann', true));
		press('[data-both]');
		await expect.poll(shown).toEqual(expected('amy', false));
		for (const [at, inputs] of Object.entries(fields()))
			for (const [index, input] of inputs.entries()) expect(input, at).toBe(before[at]![index]);
	});

	test.each(['required', 'area', 'far', 'far-whole', 'short', 'clearable', 'cleared', 'counted-within', 'counted', 'letters'])(`${mode}: every letter typed in a row's field lands in order (%s)`, async (kind) => {
		await (mode === 'browser' ? render(Form) : renderSSR(Form));
		const first = document.querySelector<HTMLInputElement>(`#${kind}-name`)!;
		first.focus();
		let typed = '';
		for (const letter of 'joe') {
			document.execCommand('insertText', false, letter);
			typed += letter;
			await expect.poll(() => beside(kind)[0]).toBe(besideField[kind]!(typed));
			expect(document.activeElement).toBe(first);
			expect(first.value).toBe(typed);
		}
		for (typed of ['jo', 'j', '']) {
			document.execCommand('delete');
			await expect.poll(() => beside(kind)[0]).toBe(besideField[kind]!(typed));
			expect(document.activeElement).toBe(first);
			expect(first.value).toBe(typed);
		}
		expect(beside(kind)[1]).toBe(besideField[kind]!(''));
	});

	test.each(['required', 'area', 'far', 'far-whole'])(`${mode}: a word typed before the page's code runs arrives whole (%s)`, async (kind) => {
		await (mode === 'browser' ? render(Form) : renderSSR(Form));
		const first = document.querySelector<HTMLInputElement>(`#${kind}-name`)!;
		first.focus();
		for (const letter of 'joe') document.execCommand('insertText', false, letter);
		await expect.poll(() => beside(kind)[0]).toBe('');
		await expect.poll(() => first.value).toBe('joe');
		document.execCommand('insertText', false, 'y');
		await new Promise((done) => setTimeout(done, 100));
		expect(first.value).toBe('joey');
		expect(document.activeElement).toBe(first);
	});
}
