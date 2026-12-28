import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './row-if-reads-list-prop/page.tsui';

afterEach(() => cleanup());

const press = (name: string) => document.querySelector<HTMLElement>(`[data-${name}]`)!.click();
const rows = () =>
	[...document.querySelectorAll('li')].map((row) => [
		row.querySelector('input')!.getAttribute('aria-invalid'),
		row.querySelector('p')?.textContent ?? '',
		row.querySelector('[data-kind]')!.textContent,
	]);

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const)
	test(`${mode}: an @if in a row beside a component reads the prop its list was given, in a form an @if opened`, async () => {
		await open();
		press('open');
		await expect.poll(rows).toEqual([['false', '', 'work'], ['false', '', 'work']]);
		press('kind');
		await expect.poll(rows).toEqual([['false', '', 'home'], ['false', '', 'work']]);
		press('send');
		await expect.poll(rows).toEqual([['false', '', 'home'], ['true', 'Not an email', 'work']]);
		press('fix');
		await expect.poll(rows).toEqual([['false', '', 'home'], ['false', '', 'work']]);
	});
