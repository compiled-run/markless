import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Raid from './raid.tsui';

// A condition that names a const, or calls a function, of the component body follows the state it reads.

afterEach(() => cleanup());

const text = (name: string) => document.querySelector(`[data-${name}]`)?.textContent;
const press = (name: string) => document.querySelector<HTMLElement>(`[data-${name}]`)!.click();
const shown = () => ({
	level: text('train'),
	const: text('const'),
	chain: text('chain'),
	switch: text('switch'),
	badge: text('badge'),
	ready: document.querySelectorAll('[data-ready]').length,
});

for (const [name, open] of [
	['CSR', () => render(Raid)],
	['SSR', () => renderSSR(Raid)],
] as const) {
	test(`${name}: @if, @else if and @switch follow the state they compare with a const`, async () => {
		await open();
		expect(shown()).toEqual({ level: '1', const: 'run', chain: 'new', switch: 'uneven', badge: 'none', ready: 0 });
		press('train');
		await expect.poll(shown).toEqual({ level: '2', const: 'run', chain: 'low', switch: 'uneven', badge: 'gold', ready: 0 });
		press('train');
		await expect.poll(shown).toEqual({ level: '3', const: 'fight', chain: 'low', switch: 'even', badge: 'gold', ready: 2 });
		press('train');
		await expect.poll(shown).toEqual({ level: '4', const: 'fight', chain: 'high', switch: 'uneven', badge: 'gold', ready: 2 });
	});

	test(`${name}: @if follows the state a called function reads, also inside another @if`, async () => {
		await open();
		expect(text('function')).toBe('no key');
		press('pack');
		await expect.poll(() => text('function')).toBe('key');
		press('pack');
		await expect.poll(() => text('function')).toBe('no key');
		press('open');
		await expect.poll(() => text('inner')).toBe('weak');
		for (let level = 2; level <= 4; level++) press('train');
		await expect.poll(() => text('inner')).toBe('strong');
	});
}
