import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from '../reads/outer-read/ror-opened.tsui';

afterEach(() => cleanup());

const rows = (container: ParentNode) =>
	[...container.querySelectorAll('[data-row]')].map((li) =>
		['data-row', 'data-at', 'data-front'].map((name) => li.getAttribute(name)).join(' '),
	);

// The @if opens with the write that brings the first row, whose place in the list decides an attribute.
async function firstRowFollows(container: HTMLElement) {
	const add = () => container.querySelector<HTMLButtonElement>('[data-add]')!.click();
	add();
	await expect.poll(() => rows(container)).toEqual(['1 0 yes']);
	add();
	await expect.poll(() => rows(container)).toEqual(['2 0 yes', '1 1 no']);
	add();
	await expect.poll(() => rows(container)).toEqual(['3 0 yes', '2 1 no', '1 2 no']);
}

test('CSR: the row a list opens with follows the rows that come before it', async () => {
	await firstRowFollows((await render(Page)).container as HTMLElement);
});

test('SSR: the row a list opens with follows the rows that come before it', async () => {
	await firstRowFollows((await renderSSR(Page)).container as HTMLElement);
});
