import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../../src/index.ts';
import Page from './page.tsui';

// A row's component keeps its counter when the row's item changes, so the list it draws from that item follows in place.

afterEach(() => cleanup());

const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
const shown = () => {
	const card = document.querySelector('article')!;
	return [
		card.querySelector('[data-count]')!.textContent,
		card.querySelector('b')!.textContent,
		...Array.from(card.querySelectorAll('li'), (tag) => tag.title),
	].join('|');
};

async function listFollowsTheItem() {
	press('[data-count]');
	await expect.poll(shown).toBe('1|1|1-t');
	press('[data-replace]');
	await expect.poll(shown).toBe('1|2|2-t');
	press('[data-tags]');
	await expect.poll(shown).toBe('1|2|2-t|2-u');
	press('[data-field]');
	await expect.poll(shown).toBe('1|3|3-t|3-u');
	press('[data-field-again]');
	await expect.poll(shown).toBe('1|4|4-t|4-u');
}

test(`a list in a row's stateful component follows the row's item, rendered in the browser`, async () => {
	await render(Page);
	await listFollowsTheItem();
});

test(`a list in a row's stateful component follows the row's item, after resume`, async () => {
	await renderSSR(Page);
	await listFollowsTheItem();
});
