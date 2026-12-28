import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';
import Places from './places.tsui';
import StartsEmpty from './starts-empty.tsui';

afterEach(() => cleanup());

const find = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const press = (selector: string) => find(selector).click();
const lists = () =>
	Object.fromEntries(
		[...document.querySelectorAll<HTMLElement>('[data-list]')].map((list) => [
			list.dataset.list,
			[...list.children].map((row) => row.textContent),
		]),
	);
const filled = (name: string) =>
	Object.fromEntries(['button', 'count', 'class', 'style', 'attach', 'child', 'table'].map((list) => [list, [name]]));
const empty = (tone = 'calm') => ({
	...filled('None'),
	button: ['None, refill'],
	count: [`None ${tone}`],
	child: [`None ${tone}`],
});

for (const [mode, open, openEmpty, openPlaces] of [
	['browser', () => render(Page), () => render(StartsEmpty), () => render(Places)],
	['server', () => renderSSR(Page), () => renderSSR(StartsEmpty), () => renderSSR(Places)],
] as const) {
	test(`${mode}: an @empty block with a button, a chosen class or an attach shows each time its list empties`, async () => {
		await open();
		expect(lists()).toEqual(filled('A'));
		for (const [round, refill] of [[1, '[data-refill]'], [2, '[data-list="table"] button'], [3, '[data-child-refill]']] as const) {
			press('[data-clear]');
			await expect.poll(lists).toEqual(empty());
			await expect.poll(() => find('output').textContent).toBe(`${round} ${round - 1}`);
			press('[data-press]');
			await expect.poll(() => find('output').textContent).toBe(`${round} ${round}`);
			press(refill);
			await expect.poll(lists).toEqual(filled('B'));
		}
	});

	test(`${mode}: what the @empty block shows follows its state while it shows`, async () => {
		await open();
		press('[data-clear]');
		await expect.poll(lists).toEqual(empty());
		const look = () => [
			find('[data-list="class"] li').className,
			find('[data-list="style"] li').style.color,
		];
		expect(look()).toEqual(['grey', 'grey']);
		press('[data-tone]');
		await expect.poll(lists).toEqual(empty('loud'));
		await expect.poll(look).toEqual(['red', 'red']);
	});

	test(`${mode}: a list that starts empty shows its @empty button, and the button fills it`, async () => {
		await openEmpty();
		expect(lists()).toEqual({ button: ['None, refill'] });
		press('[data-refill]');
		await expect.poll(lists).toEqual({ button: ['B'] });
	});

	test(`${mode}: the @empty button works over a computed, a Set, a missing list, in an @if and in another list's rows`, async () => {
		await openPlaces();
		const all = (name: string) => ({ computed: [name], set: [name], bare: [name], 'in an @if': [name], 'group 1': [name] });
		expect(lists()).toEqual({ ...all('A'), missing: ['None'] });
		press('[data-clear]');
		await expect.poll(lists).toEqual({ ...all('None'), missing: ['None'] });
		press('[data-group]');
		await expect.poll(lists).toEqual({ ...all('None'), missing: ['None'], 'group 2': ['None'] });
		for (const list of ['in an @if', 'set', 'missing', 'group 1', 'group 2']) press(`[data-list="${list}"] button`);
		await expect.poll(lists).toEqual({ ...all('B'), missing: ['B'], 'group 2': ['B'] });
		press('[data-clear]');
		await expect.poll(lists).toEqual({ ...all('None'), missing: ['B'], 'group 2': ['B'] });
		press('[data-list="bare"] button');
		await expect.poll(() => lists().computed).toEqual(['B']);
	});
}
