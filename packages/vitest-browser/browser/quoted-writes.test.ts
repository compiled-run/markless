import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './quoted-writes/page.tsui';

afterEach(cleanup);

const shown = {
	joined: '[1,2]',
	chosen: 'yes',
	compared: 'ab',
	escaped: 'it\'s "here"\\',
	plain: 'done',
};

async function pressEach(root: ParentNode) {
	for (const [name, text] of Object.entries(shown)) {
		const button = root.querySelector<HTMLButtonElement>(`[data-${name}]`)!;
		button.click();
		await expect.poll(() => button.textContent).toBe(text);
	}
}

test('CSR: a handler that writes text between quotes shows its value, never its code', async () => {
	await pressEach((await render(Page)).container);
});

test('SSR: a handler that writes text between quotes shows its value, never its code', async () => {
	await pressEach((await renderSSR(Page)).container);
});
