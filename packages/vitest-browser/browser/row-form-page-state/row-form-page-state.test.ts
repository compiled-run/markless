import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const beside = (kind: string) => [...document.querySelector(`[data-at="${kind}"]`)!.children].map((row) => row.textContent!.trim());
const besideField: Record<string, (value: string) => string> = {
	required: (value) => (value ? '' : 'required'),
	area: (value) => (value ? '' : 'required'),
	cleared: (value) => (value ? 'clear' : ''),
	counted: (value) => (value ? 'tried 0' : ''),
};

for (const [mode, open] of Object.entries({ browser: () => render(Page), server: () => renderSSR(Page) }))
	test.each(Object.keys(besideField))(`${mode}: a field of a fixed list keeps every letter written to page state (%s)`, async (kind) => {
		await open();
		const [first, second] = ['name', 'email'].map((id) => document.querySelector<HTMLInputElement>(`#${kind}-${id}`)!);
		const typed = ['', ''];
		const settled = async (at: number, field: HTMLInputElement) => {
			await expect.poll(() => beside(kind)).toEqual(typed.map((value) => besideField[kind]!(value)));
			expect(document.activeElement).toBe(field);
			expect(field.value).toBe(typed[at]);
		};
		first!.focus();
		for (const letter of 'joe') {
			document.execCommand('insertText', false, letter);
			typed[0] += letter;
			await settled(0, first!);
		}
		second!.focus();
		for (const letter of 'ann') document.execCommand('insertText', false, letter);
		typed[1] = 'ann';
		await settled(1, second!);
		first!.focus();
		for (typed[0] of ['jo', 'j', '']) {
			document.execCommand('delete');
			await settled(0, first!);
		}
		expect(second!.value).toBe('ann');
	});
