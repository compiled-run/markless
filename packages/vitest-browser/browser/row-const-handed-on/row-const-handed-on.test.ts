import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import { Page } from './page.tsui';

afterEach(() => cleanup());

const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
const shown = () =>
	Object.fromEntries(
		['marks', 'words', 'both', 'same', 'arms', 'filled', 'written'].map((id) => [
			id,
			[...document.querySelectorAll(`#${id} > li`)].map((row) => row.textContent!.trim()).join('|'),
		]),
	);

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const) {
	test(`${mode}: a const of a @for row handed to a component follows what it was worked out from`, async () => {
		await open();
		await expect.poll(shown).toEqual({
			marks: 'ann*|bob|cat',
			words: 'ANN|BOB|CAT',
			both: 'ann!1|bob1|cat1',
			same: '1|1|1',
			arms: '+|none|-',
			filled: '+-||-',
			written: 'ann?|bob?|cat?',
		});
		press('#next');
		await expect.poll(shown).toEqual({
			marks: 'ann|bob*|cat',
			words: 'ANN|BOB|CAT',
			both: 'ann2|bob!2|cat2',
			same: '2|2|2',
			arms: '-|none|-',
			filled: '-|+|-',
			written: 'ann?|bob?|cat?',
		});
		press('#rename');
		press('#picks > li:nth-child(3) button');
		await expect.poll(shown).toEqual({
			marks: 'amy|bob|cat*',
			words: 'AMY|BOB|CAT',
			both: 'amy3|bob3|cat!3',
			same: '3|3|3',
			arms: '-|none|+',
			filled: '-||+-',
			written: 'amy?|bob?|cat?',
		});
		press('#add');
		await expect.poll(() => document.querySelectorAll('#picks > li').length).toBe(4);
		press('#picks > li:nth-child(4) button');
		await expect.poll(shown).toEqual({
			marks: 'amy|bob|cat|dan*',
			words: 'AMY|BOB|CAT|DAN',
			both: 'amy4|bob4|cat4|dan!4',
			same: '4|4|4|4',
			arms: '-|none|-|+',
			filled: '-||-|+-',
			written: 'amy?|bob?|cat?|dan?',
		});
	});
}
