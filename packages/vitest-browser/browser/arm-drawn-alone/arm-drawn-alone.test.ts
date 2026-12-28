import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import { drawn } from './api.ts';
import DialPage from './dial-page.tsui';
import PlainPage from './plain-page.tsui';
import RowsPage from './rows-page.tsui';
import SeatsPage from './seats-page.tsui';
import TreePage from './tree-page.tsui';
import TryPage from './try-page.tsui';

// An @if that draws a component runs what its arm shows, not the components and lists beside it.
beforeEach(() => void (drawn.length = 0));
afterEach(cleanup);

const click = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
const texts = () => [...document.querySelectorAll('[data-counter]')].map((one) => one.textContent);
const total = () => document.querySelector('[data-total]')?.textContent ?? null;
const places = () => [...document.querySelectorAll('[data-member]')].map((one) => one.getAttribute('ui-pos'));
const members = () => [...document.querySelectorAll('[data-member]')].map((one) => one.textContent);
const seats = () => [...document.querySelectorAll('[data-seat]')].map((one) => `${one.textContent} ${one.getAttribute('aria-disabled')}`);
const taken = () => [...new Set(drawn.splice(0))].sort();

for (const mode of ['CSR', 'SSR'] as const) {
	test(`${mode}: a flip runs only its arm, and what stands around it keeps its values and handlers`, async () => {
		await (mode === 'CSR' ? render(PlainPage) : renderSSR(PlainPage));
		for (const name of ['above', 'one', 'beside', 'below']) click(`[data-counter="${name}"]`);
		await expect.poll(texts).toEqual(['above 1', 'one 1', 'two 0', 'beside 1', 'closed 0', 'below 1']);
		taken();

		click('[data-open]');
		await expect.poll(texts).toEqual(['above 1', 'one 1', 'two 0', 'beside 1', 'inside 0', 'shallow 0', 'below 1']);
		expect(taken()).toEqual(['frame', 'inside', 'shallow']);

		click('[data-counter="inside"]');
		await expect.poll(texts).toContain('inside 1');
		taken();
		click('[data-deep]');
		await expect.poll(texts).toEqual(['above 1', 'one 1', 'two 0', 'beside 1', 'inside 1', 'deep 0', 'below 1']);
		expect(taken()).toEqual(['deep', 'frame']);

		click('[data-open]');
		await expect.poll(texts).toEqual(['above 1', 'one 1', 'two 0', 'beside 1', 'closed 0', 'below 1']);
		for (const name of ['above', 'one', 'two', 'beside', 'closed', 'below']) click(`[data-counter="${name}"]`);
		await expect.poll(texts).toEqual(['above 2', 'one 2', 'two 1', 'beside 2', 'closed 1', 'below 2']);

		click('[data-open]');
		await expect.poll(texts).toEqual(['above 2', 'one 2', 'two 1', 'beside 2', 'inside 0', 'deep 0', 'below 2']);
	});

	test(`${mode}: in a @try a flip runs only its arm, and a later answer keeps every value`, async () => {
		await (mode === 'CSR' ? render(TryPage) : renderSSR(TryPage));
		await expect.poll(() => document.querySelector('[data-answer]')?.textContent).toBe('loaded a');
		click('[data-counter="above"]');
		click('[data-counter="beside"]');
		await expect.poll(texts).toEqual(['above 1', 'beside 1', 'closed 0']);
		taken();

		click('[data-open]');
		await expect.poll(texts).toEqual(['above 1', 'beside 1', 'inside 0']);
		expect(taken()).toEqual(['inside']);

		click('[data-counter="inside"]');
		click('[data-ask]');
		await expect.poll(() => document.querySelector('[data-answer]')?.textContent).toBe('loaded aa');
		await expect.poll(texts).toEqual(['above 1', 'beside 1', 'inside 1']);
		click('[data-counter="beside"]');
		await expect.poll(texts).toEqual(['above 1', 'beside 2', 'inside 1']);
	});

	test(`${mode}: a row's own @if leaves its row and the other rows alone`, async () => {
		await (mode === 'CSR' ? render(RowsPage) : renderSSR(RowsPage));
		click('[data-counter="one"]');
		click('[data-counter="two"]');
		await expect.poll(texts).toEqual(['above 0', 'one 1', 'closed 0', 'two 1', 'closed 0']);
		taken();

		click('[data-open]');
		await expect.poll(texts).toEqual(['above 0', 'one 1', 'closed 0', 'two 1', 'inside 0']);
		expect(taken()).not.toContain('above');
		click('[data-counter="two"]');
		click('[data-counter="inside"]');
		await expect.poll(texts).toEqual(['above 0', 'one 1', 'closed 0', 'two 2', 'inside 1']);
	});

	test(`${mode}: a component that shows itself in its @if is drawn whole there`, async () => {
		await (mode === 'CSR' ? render(TreePage) : renderSSR(TreePage));
		click('[data-counter]');
		await expect.poll(texts).toEqual(['own 1']);
		click('[data-open="1"]');
		await expect.poll(texts).toEqual(['own 1', 'own 0']);
		click('[data-open="2"]');
		await expect.poll(texts).toEqual(['own 1', 'own 0', 'own 0']);
	});

	test(`${mode}: a part in the arm counts and is placed among the parts outside it`, async () => {
		await (mode === 'CSR' ? render(DialPage) : renderSSR(DialPage));
		await expect.poll(places).toEqual(['0', '1']);
		click('[data-open-total]');
		await expect.poll(total).toBe('3');
		click('[data-member]');
		await expect.poll(members).toEqual(['alpha x 1', 'delta x 0']);
		click('[data-open-extra]');
		await expect.poll(texts).toEqual(['above 0', 'extra 0']);
		click('[data-open-member]');
		await expect.poll(places).toEqual(['0', '1', '2']);
		expect(members()).toEqual(['alpha x 1', 'delta x 0', 'charlie x 0']);
		click('[data-member]');
		await expect.poll(members).toEqual(['alpha x 2', 'delta x 0', 'charlie x 0']);
	});

	test(`${mode}: rows that arrive as an @if beside them flips follow the page afterwards`, async () => {
		await (mode === 'CSR' ? render(SeatsPage) : renderSSR(SeatsPage));
		click('[data-ask]');
		await expect.poll(seats).toEqual(['one off true']);
		await expect.poll(texts).toEqual(['reading 0']);
		click('[data-answered]');
		await expect.poll(seats).toEqual(['two off true', 'three off true']);
		await expect.poll(texts).toEqual(['read 0']);
		click('[data-done]');
		await expect.poll(seats).toEqual(['two on false', 'three on false']);
	});
}
