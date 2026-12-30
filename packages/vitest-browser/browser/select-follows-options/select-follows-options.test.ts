import { cleanup, render, renderSSR } from '../../src/index.ts';
import { afterEach, expect, test } from 'vitest';
import Page from './page.tsui';

afterEach(() => cleanup());

const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
/** The label of the option each select shows; empty when it shows none. */
const shown = () =>
	Object.fromEntries(
		[...document.querySelectorAll('select')].map((select) => [Object.keys(select.dataset)[0], select.selectedOptions[0]?.text ?? '']),
	);
const all = (label: string) =>
	Object.fromEntries(['text', 'code', 'group', 'list', 'arm', 'row', 'rowCode', 'rowPage', 'rowArm'].map((name) => [name, label]));

for (const mode of ['CSR', 'SSR']) {
	test(`${mode}: a select keeps showing its option when both change at once`, async () => {
		await (mode === 'CSR' ? render(Page) : renderSSR(Page));
		expect(shown()).toEqual(all('Ann'));

		press('[data-rename]');
		await expect.poll(shown).toEqual(all('Eva'));

		press('[data-toggle]');
		await expect.poll(() => document.querySelector('[data-arm]')).toBeNull();
		press('[data-toggle]');
		await expect.poll(shown).toEqual(all('Eva'));
	});
}
