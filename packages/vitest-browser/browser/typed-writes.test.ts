import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './typed-writes/page.tsui';

afterEach(cleanup);

const shown = {
	pushed: '1 2 3',
	cast: '1 2 3 4',
	named: 'zed',
	counted: '2',
	assigned: 'last',
	row: 'a!',
};

async function pressEach(root: ParentNode) {
	const press = (name: string) => root.querySelector<HTMLButtonElement>(`[data-press-${name}]`)!.click();
	for (const [name, text] of Object.entries(shown)) {
		press(name);
		await expect.poll(() => root.querySelector(`[data-shows-${name}]`)!.textContent).toBe(text);
	}
	press('field');
	await expect.poll(() => root.querySelector<HTMLInputElement>('[data-field]')!.value).toBe('typed');
}

test('CSR: a write through a cast, a `!` or parentheses reaches the page', async () => {
	await pressEach((await render(Page)).container);
});

test('SSR: a write through a cast, a `!` or parentheses reaches the page', async () => {
	await pressEach((await renderSSR(Page)).container);
});
