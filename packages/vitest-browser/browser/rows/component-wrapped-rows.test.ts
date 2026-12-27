import { expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import App from '../fixtures/component-wrapped-rows.tsui';
import CardPage from '../fixtures/rows-in-a-card.tsui';

// A dropped row leaves from its own place, whatever the card draws around its children.
async function dropsTheRightRow({ container }: { readonly container: ParentNode }) {
	const cards = () => [...container.querySelectorAll('section')].map((card) => [...card.children].map((child) => child.textContent));
	const click = (name: string) => container.querySelector<HTMLElement>(`[data-${name}]`)!.click();
	click('drop');
	await expect.poll(cards).toEqual([['heading', 'b', 'c', 'foot'], ['heading', 'b', 'c', 'foot']]);
	click('heading');
	await expect.poll(cards).toEqual([['b', 'c', 'foot'], ['heading', 'b', 'c', 'foot']]);
	click('drop');
	await expect.poll(cards).toEqual([['c', 'foot'], ['heading', 'c', 'foot']]);
	await cleanup();
}

test('CSR: rows passed to a card leave from their own place', async () => dropsTheRightRow(await render(CardPage)));

test('SSR: rows passed to a card leave from their own place', async () => dropsTheRightRow(await renderSSR(CardPage)));

// Ledger need 6, link 4 (dashboard-migration): pages that compose ANY component
// must still SSR keyed-repeat rows and dispatch row events after resume.
test('SSR: component-wrapped page renders repeat rows and dispatches row events', async () => {
	const screen = await renderSSR(App);
	const rows = screen.container.querySelectorAll('[data-row-id]');
	expect(rows.length).toBe(2);
	expect(rows[0]?.getAttribute('data-row-id')).toBe('row-alpha');

	(rows[1] as HTMLElement).click();
	await expect
		.poll(() => screen.container.querySelector('[data-picks]')?.textContent)
		.toBe('Picks 1');
	await cleanup();
});
