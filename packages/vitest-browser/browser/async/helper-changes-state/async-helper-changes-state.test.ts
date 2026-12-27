import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
const shown = () => [
	document.querySelector('output')!.textContent,
	...[...document.querySelectorAll('li')].map((row) => row.textContent),
];

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const) {
	for (const [what, selector, after] of [
		['is not awaited', '[data-refresh]', ['', '1 sent', '2 sent']],
		['is awaited', '[data-awaited]', ['sent', '1 sent', '2 sent']],
		['fails after changing it', '[data-refuse]', ['refused', '1 refused', '2 new']],
		['answers with a value', '[data-count]', ['3', '1 new', '2 new', '3 new']],
	] as const)
		test(`${mode}: state an async function changes after waiting reaches the page when the call ${what}`, async () => {
			await open();
			press(selector);
			await expect.poll(shown).toEqual(after);
		});

	test(`${mode}: a row handed to an async function shows its change after the list turned round meanwhile`, async () => {
		await open();
		press('[data-ship="1"]');
		press('[data-turn]');
		await expect.poll(shown).toEqual(['', '2 new', '1 sent']);
	});
}
