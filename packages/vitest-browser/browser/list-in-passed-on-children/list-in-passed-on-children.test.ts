import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Inside from './inside.tsui';
import Outermost from './outermost.tsui';
import ThreeDeep from './three-deep.tsui';
import TwoLists from './two-lists.tsui';

afterEach(() => cleanup());

const press = (name: string) => document.querySelector<HTMLElement>(`[data-${name}]`)!.click();
const texts = (tag: string) =>
	[...document.querySelectorAll(tag)].map((element) => element.textContent).join('');
const order = () =>
	[...document.querySelector('section')!.children].map((element) => element.localName).join(' ');

for (const [name, open, tags] of [
	['a layout as the outermost tag, browser', () => render(Outermost), 'b b b b i'],
	['a layout as the outermost tag, server', () => renderSSR(Outermost), 'b b b b i'],
	['a layout inside an element, browser', () => render(Inside), 'b b b b'],
	['a layout inside an element, server', () => renderSSR(Inside), 'b b b b'],
	['three components deep, browser', () => render(ThreeDeep), 'b b b b footer'],
	['three components deep, server', () => renderSSR(ThreeDeep), 'b b b b footer'],
] as const) {
	test(`${name}: a list among children that are passed on shows once and follows its state`, async () => {
		await open();
		await expect.poll(() => texts('b')).toBe('ab');
		press('add');
		await expect.poll(() => texts('b')).toBe('abc');
		press('front');
		await expect.poll(() => texts('b')).toBe('zabc');
		expect(order().endsWith(`output ${tags}`)).toBe(true);
		press('change');
		await expect.poll(() => texts('b')).toBe('zAbc');
		press('remove');
		await expect.poll(() => texts('b')).toBe('zAc');
		document.querySelectorAll('b')[2]!.click();
		await expect.poll(() => texts('output')).toBe('c');
	});
}

for (const [name, open] of [
	['browser', () => render(TwoLists)],
	['server', () => renderSSR(TwoLists)],
] as const) {
	test(`${name}: two lists among children that are passed on keep to their own places`, async () => {
		await open();
		await expect.poll(() => [texts('b'), texts('u')]).toEqual(['ab', 'ab']);
		press('add');
		await expect.poll(() => [texts('b'), texts('u')]).toEqual(['abc', 'abc']);
		press('front');
		await expect.poll(() => [texts('b'), texts('u')]).toEqual(['zabc', 'zabc']);
		expect(order().endsWith('output b b b b u u u u footer')).toBe(true);
	});
}
