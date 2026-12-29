import { cleanup, render, renderSSR } from '../../src/index.ts';
import { afterEach, expect, test } from 'vitest';
import HandedOn from './handed.tsui';
import NearShapes from './near.tsui';
import Page from './page.tsui';

afterEach(() => cleanup());

const NAMES = ['own', 'file', 'list', 'block', 'blockPart', 'wrapped', 'wrappedPart', 'filled', 'arm', 'row', 'rowFilled', 'rowWrapped'];
/** The label of the option each select shows; empty when it shows none. */
const shown = () =>
	Object.fromEntries(
		[...document.querySelectorAll('select')].map((select) => [select.dataset.name, select.selectedOptions[0]?.text ?? '']),
	);
const named = Object.fromEntries(NAMES.map((name) => [name, 'Ann']));
const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();

const PAGES = {
	CSR: { page: () => render(Page), near: () => render(NearShapes), handed: () => render(HandedOn) },
	SSR: { page: () => renderSSR(Page), near: () => renderSSR(NearShapes), handed: () => renderSSR(HandedOn) },
};

for (const [mode, draw] of Object.entries(PAGES)) {
	test(`${mode}: a select starts on the option its value names, whichever component wrote it`, async () => {
		await draw.page();
		expect(shown()).toEqual(named);
	});

	test(`${mode}: and shows it again when a block brings the option or the select back`, async () => {
		await draw.page();
		const arm = () => document.querySelector('[data-name="arm"]');
		press('[data-toggle]');
		await expect.poll(arm).toBeNull();
		press('[data-toggle]');
		await expect.poll(arm).not.toBeNull();
		await expect.poll(shown).toEqual(named);
	});

	test(`${mode}: with values and children passed on, numbers, groups and lists`, async () => {
		await draw.near();
		expect(shown()).toEqual({
			spread: 'Beta',
			static: 'Beta',
			number: 'Two',
			text: 'Salt & "pepper"',
			textOnly: 'Beta',
			group: 'Beta',
			literal: 'Beta',
			cities: 'Rome',
			free: 'Alpha',
			inner: 'Rome',
		});
	});

	test(`${mode}: and children handed on once more, which stay live`, async () => {
		await draw.handed();
		expect(shown()).toEqual({ handed: 'Ann', whole: 'Ann', beside: 'Ann', live: '0', row1: 'Ann' });
		press('[data-add]');
		await expect.poll(() => shown().row2).toBe('Bob');
		press('[data-name="live"] option[value="Ann"]');
		await expect.poll(() => shown().live).toBe('1');
		press('[data-open]');
		await expect.poll(() => [...document.querySelectorAll('[data-name="closed"] option')].map((option) => option.textContent)).toEqual(['Zoe', 'Ann']);
	});
}

test('the served page marks the option and nothing else', async () => {
	const { container } = await renderSSR(NearShapes);
	expect(container.querySelector('[data-name="spread"]')!.innerHTML).toBe(
		'<option value="a">Alpha</option><option value="b" selected="">Beta</option>',
	);
});
