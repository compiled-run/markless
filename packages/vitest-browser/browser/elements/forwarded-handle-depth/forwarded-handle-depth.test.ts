import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import DeepFieldPage from './deep-field.tsui';
import DeepRowsPage from './deep-rows.tsui';

// An element() handle passed on as a prop through components that only hand it
// down reaches the element the innermost one binds, however many hops it takes.
afterEach(() => cleanup());

function find<T extends HTMLElement>(container: ParentNode, selector: string): T {
	const node = container.querySelector<T>(selector);
	if (!node) throw new Error(`Expected ${selector}.`);
	return node;
}

async function expectTheFieldFocuses(container: HTMLElement) {
	find(container, '[data-fhd-focus]').click();
	await expect.poll(() => find(container, '[data-fhd-page]').getAttribute('data-seen')).toBe('INPUT');
	expect(document.activeElement).toBe(find(container, '[data-fhd-input]'));
}

test('CSR: a handle passed through three components reaches the input the last one binds', async () => {
	const screen = await render(DeepFieldPage);
	await expectTheFieldFocuses(screen.container as HTMLElement);
});

test('SSR resume: the same handle resolves after resume', async () => {
	const screen = await renderSSR(DeepFieldPage);
	await expectTheFieldFocuses(screen.container as HTMLElement);
});

async function expectTheRowsAnswer(container: HTMLElement) {
	const seen = () => find(container, '[data-fhd-rows]').getAttribute('data-seen');
	find(container, '[data-fhd-last]').click();
	await expect.poll(seen).toBe('j1|j2');
	expect(document.activeElement).toBe(find(container, '[data-fhd-link="j2"]'));

	find(container, '[data-fhd-add]').click();
	await expect.poll(() => container.querySelector('[data-fhd-link="j3"]')).not.toBeNull();
	find(container, '[data-fhd-last]').click();
	await expect.poll(seen).toBe('j1|j2|j3');
	expect(document.activeElement).toBe(find(container, '[data-fhd-link="j3"]'));
}

test('CSR: an array handle passed through two components answers the rows the row component binds', async () => {
	const screen = await render(DeepRowsPage);
	await expectTheRowsAnswer(screen.container as HTMLElement);
});

test('SSR resume: the array handle answers served rows and a row added after resume', async () => {
	const screen = await renderSSR(DeepRowsPage);
	await expectTheRowsAnswer(screen.container as HTMLElement);
});
