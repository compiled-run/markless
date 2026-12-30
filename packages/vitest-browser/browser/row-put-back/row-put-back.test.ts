import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import Page from './page.tsui';
import Racers from './racers.tsui';
import Words from './words.tsui';

// A row is its item's: it keeps its elements, and what the visitor typed in them, wherever the item goes.
afterEach(() => cleanup());

const LISTS = ['plain', 'parts', 'paired', 'chosen', 'watched', 'numbered'];
const FRUITS = ['Apple', 'Banana', 'Cherry'];
const press = (name: string) => document.querySelector<HTMLElement>(`[data-${name}]`)!.click();
const rows = (list = '') => [...document.querySelectorAll<HTMLElement>(`${list && `[data-list="${list}"] > `}li`)];
const names = (list?: string) => rows(list).map((row) => row.textContent!.replace(/^[\d. ]+/, ''));

// What each row held before, by the name it shows.
function held(list?: string) {
	const before = new Map(rows(list).map((row, at) => [names(list)[at], row]));
	for (const [name, row] of before) row.querySelector('input')!.value = `typed ${name}`;
	return () => {
		for (const [at, row] of rows(list).entries()) {
			const name = names(list)[at];
			expect(row, `${list} ${name}`).toBe(before.get(name));
			expect(row.querySelector('input')!.value).toBe(`typed ${name}`);
		}
	};
}

for (const mode of ['served', 'drawn in the browser'] as const) {
	test(`${mode}: a row taken out and put back in one handler keeps its elements`, async () => {
		await (mode === 'served' ? renderSSR(Page) : render(Page));
		await expect.poll(() => rows('watched').map((row) => row.dataset.on)).toEqual(['yes', 'yes', 'yes']);
		const kept = LISTS.map(held);
		rows('parts')[0]!.querySelector('button')!.click();
		await expect.poll(() => rows('parts')[0]!.textContent).toBe('1Apple');
		let order = [...FRUITS];
		for (const how of ['rotate', 'rotate', 'drag', 'rotate', 'rotate']) {
			press(how);
			order = how === 'drag' ? [order[0]!, order[2]!, order[1]!] : [...order.slice(1), order[0]!];
			for (const list of LISTS) await expect.poll(() => names(list), { message: list }).toEqual(order);
			for (const keeps of kept) keeps();
		}
		expect(rows('parts').map((row) => row.textContent)).toEqual(order.map((name) => (name === 'Apple' ? 1 : 0) + name));
		expect(rows('numbered').map((row) => row.textContent)).toEqual(order.map((name, at) => `${at + 1}. ${name}`));
		expect(rows('watched').map((row) => row.dataset.on)).toEqual(['yes', 'yes', 'yes']);
		expect([...document.querySelectorAll('[data-list="paired"] > *')].map((node) => node.textContent)).toEqual(
			order.flatMap((name) => [name, name === 'Banana' ? 'yellow' : 'red']),
		);
	});

	test(`${mode}: so does one put back in a new array, and one whose item was replaced`, async () => {
		await (mode === 'served' ? renderSSR(Page) : render(Page));
		const kept = LISTS.map(held);
		press('filtered');
		for (const list of LISTS) await expect.poll(() => names(list), { message: list }).toEqual(['Banana', 'Cherry', 'Apple']);
		for (const keeps of kept) keeps();
		const banana = LISTS.map((list) => rows(list)[0]);
		press('replace');
		for (const list of LISTS) await expect.poll(() => names(list), { message: list }).toEqual(['Cherry', 'Apple', 'Banana!']);
		expect(LISTS.map((list) => rows(list)[2])).toEqual(banana);
		press('remove');
		for (const list of LISTS) await expect.poll(() => names(list), { message: list }).toEqual(['Apple', 'Banana!']);
	});

	test(`${mode}: a row that shows its index keeps its elements when the index changes`, async () => {
		await (mode === 'served' ? renderSSR(Racers) : render(Racers));
		const kept = held();
		for (const [how, order] of [
			['reverse', 'CBA'],
			['new', 'ABC'],
		] as const) {
			press(how);
			await expect.poll(() => rows().map((row) => row.textContent)).toEqual([...order].map((name, at) => `${at + 1}. ${name}`));
			kept();
		}
		const before = rows();
		press('add');
		await expect.poll(() => rows().map((row) => row.textContent)).toEqual(['1. N', '2. A', '3. B', '4. C']);
		expect(rows().slice(1)).toEqual(before);
		expect(rows().slice(1).map((row) => row.querySelector('input')!.value)).toEqual(['typed A', 'typed B', 'typed C']);
	});

	test(`${mode}: a row with two texts side by side keeps its elements when one changes`, async () => {
		await (mode === 'served' ? renderSSR(Words) : render(Words));
		const before = rows();
		for (const [at, texts] of [[0, ['x! y', 'p q']], [1, ['x! y', 'p! q']], [0, ['x!! y', 'p! q']]] as const) {
			rows()[at]!.click();
			await expect.poll(() => rows().map((row) => row.textContent)).toEqual(texts);
			for (const [index, row] of rows().entries()) expect(row).toBe(before[index]);
		}
	});
}
