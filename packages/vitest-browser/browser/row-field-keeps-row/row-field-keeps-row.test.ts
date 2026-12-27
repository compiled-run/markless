import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

const LISTS = ['pressed', 'shown', 'field', 'nested', 'plain', 'tells', 'mixed'];
const find = <E extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<E>(selector)!;
const rows = (list: string) => [...document.querySelectorAll<HTMLElement>(`[data-list="${list}"] > li`)];
const texts = () => LISTS.map((list) => rows(list).map((row) => row.textContent));
const shown = (...values: number[]) =>
	LISTS.map((list) => values.map((n) => (list === 'mixed' ? `${n} pcs ${n * 2}` : `${n}`)));

function typeInto() {
	const inputs = LISTS.flatMap((list) => rows(list).map((row) => row.querySelector('input')!));
	inputs.forEach((input, at) => (input.value = `typed ${at}`));
	return () => {
		const now = LISTS.flatMap((list) => rows(list).map((row) => row.querySelector('input')));
		expect(now.map((input, at) => input === inputs[at] && input.value)).toEqual(inputs.map((_, at) => `typed ${at}`));
	};
}

for (const [mode, open] of [
	['browser', () => render(Page)],
	['server', () => renderSSR(Page)],
] as const) {
	for (const how of ['write', 'replace'])
		test(`${mode}: ${how} of an item's field keeps each row's elements and typed text`, async () => {
			await open();
			const kept = typeInto();
			for (const n of [2, 3]) {
				find(`[data-${how}]`).click();
				await expect.poll(texts).toEqual(shown(n));
			}
			kept();
			expect([rows('nested')[0]!.className, find('[data-badge]').title]).toEqual(['big', 'n3']);
			find('[data-tell]').click();
			await expect.poll(() => find('output').textContent).toBe('3');
			find('[data-badge]').click();
			await expect.poll(() => find('output').textContent).toBe('-3');
		});

	test(`${mode}: a press inside the row keeps the row it was made in`, async () => {
		await open();
		const kept = typeInto();
		for (const n of [2, 3]) {
			find('[data-list="pressed"] button').click();
			await expect.poll(texts).toEqual(shown(n));
		}
		kept();
	});

	test(`${mode}: a row added in the browser is kept beside a row of the page`, async () => {
		await open();
		find('[data-add]').click();
		await expect.poll(texts).toEqual(shown(1, 1));
		const kept = typeInto();
		find('[data-write]').click();
		await expect.poll(texts).toEqual(shown(2, 2));
		find('[data-list="pressed"] li:last-child button').click();
		await expect.poll(texts).toEqual(shown(2, 3));
		kept();
	});
}
