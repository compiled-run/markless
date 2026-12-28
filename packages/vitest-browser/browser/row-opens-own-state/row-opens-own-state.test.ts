import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const rows = (at: string) =>
	[...document.querySelectorAll(`[data-at="${at}"] > li`)].map((row) => row.textContent!.trim());
const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();

for (const [mode, open] of Object.entries({ browser: () => render(Page), server: () => renderSSR(Page) })) {
	test.each([
		['plain', ''],
		['wrapped', ''],
		['either', '-'],
	])(`${mode}: page state opens a component with its own state in a row's @if (%s)`, async (at, shut) => {
		await open();
		const row = (index: number) => `[data-at="${at}"] > li:nth-of-type(${index})`;
		expect(rows(at)).toEqual([`ann${shut}`, `bob${shut}`]);
		press(`${row(2)} [data-open]`);
		await expect.poll(() => rows(at)).toEqual([`ann${shut}`, 'bobbob0']);
		press(`${row(2)} [data-edit]`);
		await expect.poll(() => rows(at)).toEqual([`ann${shut}`, 'bobbob1']);
		press(`${row(1)} [data-open]`);
		await expect.poll(() => rows(at)).toEqual(['annann0', `bob${shut}`]);
	});

	test(`${mode}: a row's place opens a component with its own state in the row's @if`, async () => {
		await open();
		expect(rows('first')).toEqual(['annann0', 'bob']);
		press('[data-turn]');
		await expect.poll(() => rows('first')).toEqual(['bobbob0', 'ann']);
		press('[data-at="first"] [data-edit]');
		await expect.poll(() => rows('first')).toEqual(['bobbob1', 'ann']);
	});
}
