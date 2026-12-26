import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import BasketPage from './shared-direct/basket.tsui';
import PlainPage from './shared-direct/plain-page.tsui';
import ReadersPage from './shared-direct/readers-page.tsui';
import SeededPage from './shared-direct/seeded-page.tsui';
import TabsPage from './shared-direct/tabs-page.tsui';

// A shared() value read by its own name, with no call, in every place a component reads it.
afterEach(() => cleanup());

const text = (root: ParentNode, selector: string) => root.querySelector(selector)?.textContent?.trim();
const click = (root: ParentNode, selector: string) =>
	root.querySelector<HTMLButtonElement>(selector)!.click();

test('SSR: readers through a renamed re-export, in a computed, an @if arm and a @for row, repaint on a write', async () => {
	const { container } = await renderSSR(ReadersPage);
	const shown = () => [
		text(container, '[data-reader]'),
		text(container, '[data-loud]'),
		text(container, '[data-arm-reader]'),
	];
	expect(shown()).toEqual(['paper', 'PAPER!', 'paper']);
	click(container, '[data-flip]');
	await expect.poll(shown).toEqual(['ink', 'INK!', 'ink']);
	click(container, '[data-mark]');
	await expect
		.poll(() => [...container.querySelectorAll('[data-mark-row]')].map((row) => row.textContent?.trim()))
		.toEqual(['x ink']);
	expect(text(container, '[data-desk-reader]')).toBe('oak');
	click(container, '[data-swap]');
	await expect.poll(() => text(container, '[data-desk-reader]')).toBe('pine');
});

test.each([
	['CSR', () => render(ReadersPage)],
	['SSR', () => renderSSR(ReadersPage)],
])('%s: values taken out of the instance with a pattern show and follow a write', async (_way, show) => {
	const { container } = await show();
	const shown = () => [
		text(container, '[data-parts-reader]'),
		container.querySelector('[data-parts-reader]')?.getAttribute('title'),
	];
	const before = shown()[1] === 'ink' ? 'ink' : 'paper';
	const after = before === 'ink' ? 'paper' : 'ink';
	const line = (name: string, loud: string) => `${name} ${loud} ${name}?${loud} ${name}${loud} ${name} ${loud}`;
	expect(shown()).toEqual([line(before, before.toUpperCase()), before]);
	click(container, '[data-flip]');
	await expect.poll(shown).toEqual([line(after, after.toUpperCase()), after]);
});

test('SSR: a component seeds the value from its props and a sibling reads the seed; another request does not see it', async () => {
	const seeded = await renderSSR(SeededPage);
	expect([text(seeded.container, '[data-seeded]'), text(seeded.container, '[data-reader]')]).toEqual([
		'ink',
		'ink',
	]);
	cleanup();
	const plain = await renderSSR(PlainPage);
	expect(text(plain.container, '[data-reader]')).toBe('paper');
});

test('SSR: two subtree widgets read directly stay separate', async () => {
	const { container } = await renderSSR(TabsPage);
	const panel = (group: string) => text(container, `[data-group="${group}"] [data-panel]`);
	expect([panel('one'), panel('two')]).toEqual(['a', 'b']);
	click(container, '[data-group="one"] [data-tab="b"]');
	await expect.poll(() => panel('one')).toBe('b');
	expect(panel('two')).toBe('b');
	click(container, '[data-group="two"] [data-tab="a"]');
	await expect.poll(() => panel('two')).toBe('a');
	expect(panel('one')).toBe('b');
});

test('SSR: a function changes the shared() value a handler passes it whole', async () => {
	const { container } = await renderSSR(BasketPage);
	expect([text(container, '[data-count]'), text(container, '[data-note]')]).toEqual(['0', 'empty']);
	click(container, '[data-fill]');
	await expect.poll(() => [text(container, '[data-count]'), text(container, '[data-note]')]).toEqual([
		'2',
		'holds 2',
	]);
});
