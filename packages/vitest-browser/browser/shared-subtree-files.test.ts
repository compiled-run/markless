import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './shared-subtree-files/page.tsrx';
import SplitPage from './shared-subtree-files/split-page.tsrx';
import BadgePage from './shared-subtree-files/badge-page.tsrx';

// A subtree shared() value declared in a file of its own and used by a widget in another file.
afterEach(() => cleanup());

const text = (root: ParentNode, selector: string) => root.querySelector(selector)?.textContent?.trim();

async function pressFirst(container: HTMLElement) {
	const panel = (group: string) => text(container, `[data-group="${group}"] [data-panel]`);
	expect([panel('one'), panel('two')]).toEqual(['open 0', 'open 0']);
	container.querySelector<HTMLButtonElement>('[data-group="one"] [data-next]')!.click();
	await expect.poll(() => panel('one')).toBe('open 1');
	expect(panel('two')).toBe('open 0');
}

test('SSR: two widgets keep their own value, and a handler reads it', async () => {
	const { container } = await renderSSR(Page);
	await pressFirst(container);
});

test('CSR: two widgets keep their own value, and a handler reads it', async () => {
	const { container } = await render(Page);
	await pressFirst(container);
});

// Known gap: each file roots its own part, so the panel starts a second copy inside the tabs.
test.fails("SSR: the widget's parts in two more files still share one value per widget", async () => {
	const { container } = await renderSSR(SplitPage);
	await pressFirst(container);
});

test.fails("CSR: the widget's parts in two more files still share one value per widget", async () => {
	const { container } = await render(SplitPage);
	await pressFirst(container);
});

test('SSR: a part that is not the first user, rendered alone, re-derives a computed after a write', async () => {
	const { container } = await renderSSR(BadgePage);
	expect(text(container, '[data-badge]')).toBe('2');
	container.querySelector<HTMLButtonElement>('[data-bump]')!.click();
	await expect.poll(() => text(container, '[data-badge]')).toBe('4');
});

test('CSR: a part that is not the first user, rendered alone, re-derives a computed after a write', async () => {
	const { container } = await render(BadgePage);
	expect(text(container, '[data-badge]')).toBe('2');
	container.querySelector<HTMLButtonElement>('[data-bump]')!.click();
	await expect.poll(() => text(container, '[data-badge]')).toBe('4');
});
