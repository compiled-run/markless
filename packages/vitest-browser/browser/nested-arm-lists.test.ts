import { afterEach, expect, test } from 'vitest';
import { cleanup, renderSSR } from '../src/index.ts';
import ComponentPage from './nested-arm-lists/component-page.tsrx';
import MarkupPage from './nested-arm-lists/markup-page.tsrx';
import OwnListPage from './nested-arm-lists/own-list-page.tsrx';

// The browser draws an @if whose content holds an @if of its own, with a list inside.
afterEach(() => cleanup());

async function listFollowsItsStore(root: ParentNode) {
	const tags = () => [...root.querySelectorAll('[data-tags] li')].map((item) => item.textContent).join(' ');
	root.querySelector<HTMLButtonElement>('[data-open]')!.click();
	await expect.poll(tags).toBe('a b');
	root.querySelector<HTMLButtonElement>('[data-edit]')!.click();
	await expect.poll(tags).toBe('b c');
	expect(root.querySelector('[data-beside]')?.textContent).toBe('open');
}

test('a list in a nested @if follows its store', async () => {
	const { container } = await renderSSR(MarkupPage);
	await listFollowsItsStore(container);
});

test("a list in the @if of a component the browser draws follows its store", async () => {
	const { container } = await renderSSR(OwnListPage);
	await listFollowsItsStore(container);
});

test("text and a component's list in the @if of a component two levels down follow their store", async () => {
	const { container } = await renderSSR(ComponentPage);
	await listFollowsItsStore(container);
	expect(container.querySelector('[data-text]')?.textContent).toBe('second');
});
