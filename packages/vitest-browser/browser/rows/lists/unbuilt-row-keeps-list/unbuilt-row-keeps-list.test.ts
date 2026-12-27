import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, renderSSR } from '../../../../src/index.ts';
import App from './page.tsui';
import Refetched from './refetched-page.tsui';
import { resetEntries } from './store.ts';

// The row holds a component beside a nested list with an @empty block, a shape the browser cannot build a new row for.
const rows = (container: Element): string[] =>
	Array.from(container.querySelectorAll('[data-row]')).map((row) => row.getAttribute('data-row') ?? '');
const click = (container: Element, selector: string): void =>
	(container.querySelector(selector) as HTMLElement).click();

afterEach(async () => {
	vi.restoreAllMocks();
	await cleanup();
});

test('after an item it cannot draw arrives, the list still drops its first row', async () => {
	const { container } = await renderSSR(App);
	expect(rows(container)).toEqual(['one', 'two']);

	click(container, '[data-add]');
	click(container, '[data-drop]');
	await expect.poll(() => rows(container)).toEqual(['two']);
});

test('after an item it cannot draw arrives, the list still reorders and each row deletes its own item', async () => {
	const { container } = await renderSSR(App);

	click(container, '[data-add]');
	click(container, '[data-reverse]');
	await expect.poll(() => rows(container)).toEqual(['two', 'one']);
	// The skipped item sits first in the list, so a row placed by position would delete the wrong one.
	click(container, '[data-row="one"] [data-delete]');
	await expect.poll(() => rows(container)).toEqual(['two']);
	click(container, '[data-row="two"] [data-delete]');
	await expect.poll(() => rows(container)).toEqual([]);
});

test('a development build names the list and the item it could not draw, once', async () => {
	const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
	const { container } = await renderSSR(App);

	click(container, '[data-add]');
	click(container, '[data-reverse]');
	await expect.poll(() => rows(container)).toEqual(['two', 'one']);
	const reports = () =>
		errors.mock.calls.map((call) => String(call[0])).filter((text) => text.includes('"three"'));
	await expect.poll(reports).toHaveLength(1);
	expect(reports()[0]).toContain('MARKLESS_KEYED_REPEAT_ROW_MINT_UNSUPPORTED');
	expect(reports()[0]).toContain('of items)');
});

test('a refetched list that gains an item after a save shows it and still removes a deleted row', async () => {
	resetEntries();
	const { container } = await renderSSR(Refetched);
	expect(rows(container)).toEqual(['one', 'two']);

	click(container, '[data-add]');
	await expect.poll(() => rows(container)).toEqual(['one', 'two', 'three']);
	click(container, '[data-row="one"] [data-delete]');
	await expect.poll(() => rows(container)).toEqual(['two', 'three']);
	click(container, '[data-row="three"] [data-delete]');
	await expect.poll(() => rows(container)).toEqual(['two']);
});
