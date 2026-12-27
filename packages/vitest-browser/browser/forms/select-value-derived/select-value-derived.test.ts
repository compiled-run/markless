import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR, renderSSRPhased } from '../../../src/index.ts';
import { reset } from '../../rows/reads/matched-values/gates.ts';
import { each, poll, text } from '../../async/uc-witnesses/support.ts';
import { SelectDerived } from './select-derived.tsui';
import { SelectOnly } from './select-only.tsui';

// A <select value> that reads a computed over an async value selects its option in the first HTML.
afterEach(() => {
	reset();
	cleanup();
});

each('a select whose value is a computed over an async value renders and selects its option', { csr: () => render(SelectDerived), ssr: () => renderSSR(SelectDerived) }, async (container) => {
	await expect.poll(() => text(container, '[data-first]'), poll).toBe('s');
	const select = container.querySelector<HTMLSelectElement>('[data-size]')!;
	expect(select.value).toBe('s');
	expect(select.options[0]!.selected).toBe(true);
});

each('a select whose value is a computed over an async value, read nowhere else, selects its option', { csr: () => render(SelectOnly), ssr: () => renderSSR(SelectOnly) }, async (container) => {
	await expect.poll(() => container.querySelector<HTMLSelectElement>('[data-size]')?.value, poll).toBe('m');
});

test('the server HTML already selects the option', async () => {
	const { html } = await renderSSRPhased(SelectOnly);
	const options = new DOMParser().parseFromString(html, 'text/html').querySelectorAll('option');
	expect([...options].map((option) => option.hasAttribute('selected'))).toEqual([false, true, false]);
});
