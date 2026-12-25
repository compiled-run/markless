import { describe, expect, test } from 'vitest';
import { START, addressOf, answer, bareText, brokenAddress, dropAt, named, refusal, rowsOf, stepPlace, strayAddress, tidy } from './tree.ts';
import type { File, Id } from './tree.ts';

const get = (files: readonly File[], id: Id) => files.find((file) => file.id === id) ?? START[0]!;
const moved = (files: readonly File[], id: Id, change: Partial<File>) => files.map((file) => (file.id === id ? { ...file, ...change } : file));

describe('the pages tree asks the router', () => {
	test('each starting file answers its own address', () => {
		expect(answer(START, '/')).toEqual({ id: 'home', found: true, status: 200 });
		expect(answer(START, '/about')).toEqual({ id: 'about', found: true, status: 200 });
		expect(answer(START, '/shop/hats')).toEqual({ id: 'hats', found: true, status: 200 });
		expect(answer(START, '/about/')).toEqual({ id: 'about', found: true, status: 200 });
	});

	test('an address with no file shows 404.tsrx, and without it the bare not found', () => {
		expect(answer(START, '/boots')).toEqual({ id: 'missing', found: false, status: 404 });
		expect(answer(START, '/shop')).toEqual({ id: 'missing', found: false, status: 404 });
		expect(answer(moved(START, 'missing', { place: 'loose' }), '/boots')).toEqual({ id: '', found: false, status: 404 });
	});

	test('a file dropped in a folder answers at once, and stops when it is taken out', () => {
		const boots = moved(START, 'boots', { place: 'shop' });
		expect(answer(boots, '/shop/boots').id).toBe('boots');
		expect(addressOf(get(boots, 'boots'))).toBe('/shop/boots');
		expect(answer(moved(boots, 'boots', { place: 'loose' }), '/shop/boots').id).toBe('missing');
	});

	test('index is its folder own address', () => {
		const front = moved(START, 'front', { place: 'shop' });
		expect(answer(front, '/shop').id).toBe('front');
		expect(addressOf(get(START, 'home'))).toBe('/');
	});

	test('a renamed file answers its new address and not the old one', () => {
		const renamed = moved(START, 'hats', { name: 'caps' });
		expect(answer(renamed, '/shop/caps').id).toBe('hats');
		expect(answer(renamed, '/shop/hats').id).toBe('missing');
	});

	test('the router and the folder refuse what a real project would', () => {
		expect(refusal(START, { ...get(START, 'front'), place: 'root' })).toBe('pages already has index.tsrx');
		expect(refusal(START, { ...get(START, 'missing'), place: 'shop' })).toBe('404.tsrx only works in pages');
		const front = moved(START, 'front', { place: 'shop' });
		expect(refusal(front, { ...get(front, 'about'), name: 'shop' })).toBe('/shop would have two files');
		expect(refusal(START, { ...get(START, 'boots'), place: 'shop' })).toBe('');
		expect(addressOf(get(START, 'missing'))).toBe('');
	});

	test('a page that breaks shows 500.tsrx, and without it the bare error text', () => {
		expect(brokenAddress(START)).toBe('/broken');
		expect(answer(START, '/broken')).toEqual({ id: 'error', found: true, status: 500 });
		const bare = answer(moved(START, 'error', { place: 'loose' }), '/broken');
		expect(bare).toEqual({ id: '', found: true, status: 500 });
		expect(bareText(bare.status)).toBe('Internal Server Error');
		expect(answer(moved(START, 'broken', { name: 'cart' }), '/cart').status).toBe(500);
		expect(refusal(START, { ...get(START, 'error'), place: 'shop' })).toBe('500.tsrx only works in pages');
	});

	test('the tree lists folders first, then names in order', () => {
		const { rows, count } = rowsOf(START);
		expect([rows.get('hats'), rows.get('missing'), rows.get('about'), rows.get('home')]).toEqual([2, 3, 5, 7]);
		expect(count).toBe(8);
	});

	test('a drop lands in the folder under the pointer, on the paper, or back from the window', () => {
		expect(dropAt(START, 20, 8).place).toBe('root');
		expect(dropAt(START, 20, 18).place).toBe('shop');
		expect(dropAt(START, 20, 28).place).toBe('shop');
		expect(dropAt(START, 20, 40).place).toBe('root');
		expect(dropAt(START, 150, 50).place).toBe('back');
		expect(dropAt(START, 150, 140)).toEqual({ place: 'loose', x: 137, y: 126 });
		expect(dropAt(START, 55, 135, 'boots')).toEqual({ place: 'loose', x: 8, y: 123 });
		expect(dropAt(START, 20, 135, 'boots').x).toBe(7);
	});

	test('keys step a file in and out, and typing is kept to names and paths', () => {
		expect(stepPlace('loose', true)).toBe('root');
		expect(stepPlace('shop', true)).toBe('shop');
		expect(stepPlace('root', false)).toBe('loose');
		expect(named('Top Hat!')).toBe('tophat');
		expect(tidy('Shop//Boots')).toBe('/shop/boots');
		expect(strayAddress(START)).toBe('/socks');
	});
});
