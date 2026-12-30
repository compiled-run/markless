import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsrx';

// An added row holds a list and then a component whose own rows show a component by @if.
afterEach(cleanup);

const press = (element: Element | null) => userEvent.click(element as HTMLElement);
const pictures = () =>
	Array.from(document.querySelectorAll('ul > li'), (row) =>
		Array.from(
			row.children,
			(child) => child.querySelector('b')?.textContent ?? child.localName,
		),
	);

for (const [mode, mount] of [
	['CSR', () => render(Page)],
	['SSR', () => renderSSR(Page)],
] as const)
	test(`${mode}: after a list in an added row, a component shown by @if changes its own @if inside itself`, async () => {
		await mount();
		await press(document.querySelector('[data-load]'));
		await expect.poll(pictures).toEqual([['div'], [], ['div']]);

		for (const open of Array.from(document.querySelectorAll('[data-open]'))) await press(open);

		await expect.poll(pictures).toEqual([['red.png'], [], ['blue.png']]);
	});
