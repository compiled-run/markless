import { page } from 'vite-plus/test/browser';
import { afterEach, expect, test } from 'vitest';
import { cleanup, renderSSR } from '../../../src/index.ts';
import TypedAheadOfFirstPressPage from './typed-ahead-of-first-press-page.tsui';

// Its own file: only the first page of a file still has to load the code a press needs.

afterEach(async () => {
	await cleanup();
});

test('text typed while the first press of a page is still handled stays', async () => {
	await renderSSR(TypedAheadOfFirstPressPage);
	const field = page.getByTestId('field').element() as HTMLInputElement;
	(page.getByTestId('remove-alpha').element() as HTMLElement).click();
	for (const text of ['n', 'ne', 'new']) {
		field.value = text;
		field.dispatchEvent(new InputEvent('input', { bubbles: true, data: text.at(-1)! }));
	}

	await expect.poll(() => page.getByTestId('text').element().textContent).toBe('new');
	expect(page.getByTestId('names').element().textContent).toBe('beta×');
	expect(field.value).toBe('new');
});
