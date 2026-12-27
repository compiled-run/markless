import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import RowsPage from './draft-row-again/rows.tsui';
import PlainRowsPage from './draft-row-again/plainrows.tsui';
import ArmPage from './draft-row-again/arm.tsui';

// A row that left and came back under its key keeps following its values, whatever they were when it left.
afterEach(() => cleanup());

const pages = [
	['rows CSR', () => render(RowsPage)],
	['rows SSR', () => renderSSR(RowsPage)],
	['plain rows CSR', () => render(PlainRowsPage)],
	['plain rows SSR', () => renderSSR(PlainRowsPage)],
	['@if CSR', () => render(ArmPage)],
	['@if SSR', () => renderSSR(ArmPage)],
] as const;

for (const [name, draw] of pages)
	for (const [how, last] of [
		['drop', ''],
		['leave', 'two words'],
	] as const)
		test(`${name}: ${how}`, async () => {
			const { container } = await draw();
			const press = (button: string) => container.querySelector<HTMLElement>(`[data-${button}]`)!.click();
			const drawn = () => {
				const row = container.querySelector('textarea')?.parentElement;
				return row ? [row.querySelector('p')!.textContent, row.querySelector('b')?.textContent ?? '', [...row.querySelectorAll('i')].map((each) => each.textContent).join('+'), row.querySelector('button')!.disabled].join(' | ') : 'gone';
			};
			const type = (words: string) => {
				const box = container.querySelector('textarea')!;
				box.value = words;
				box.dispatchEvent(new InputEvent('input', { bubbles: true }));
			};
			let held = '';
			for (const [button, place] of [['begin', 'line 3'], ['other', 'line 9'], ['begin', 'line 3']] as const) {
				const shown = (words: string) => (words === '' ? `${place}: none |  |  | true` : `${place}: ${words.length} | ready | ${words.split(' ').join('+')} | false`);
				press(button);
				await expect.poll(drawn).toBe(shown(held));
				await new Promise((done) => setTimeout(done, 60));
				type('one');
				await expect.poll(drawn).toBe(shown('one'));
				type('');
				await expect.poll(drawn).toBe(shown(''));
				type('two words');
				await expect.poll(drawn).toBe(shown('two words'));
				press(how);
				await expect.poll(drawn).toBe('gone');
				held = last;
			}
		});
