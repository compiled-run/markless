import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import Page from './ff-page.tsui';

afterEach(() => cleanup());

for (const mode of ['SSR', 'CSR'] as const) {
	const open = async () => {
		const { container } = await (mode === 'SSR' ? renderSSR(Page) : render(Page));
		const field = (name: string) => container.querySelector<HTMLInputElement>(`[data-case="${name}"]`)!;
		const type = (name: string, text: string) => {
			field(name).value = text;
			field(name).dispatchEvent(new InputEvent('input', { bubbles: true }));
		};
		return { field, type, out: () => container.querySelector('output')!.textContent };
	};

	test.each([
		['clamped', '100', '10', '1000'],
		['computed', '100', '10', '1000'],
		['inline', '100', '10', '1000'],
		['word', 'b ', 'b', 'b  '],
		['row-1', '100', '10', '1000'],
		['row-2', '100', '10', '1000'],
	])(`${mode}: a field shows its state again: %s`, async (name, first, shown, again) => {
		const { field, type } = await open();
		type(name, first);
		await expect.poll(() => field(name).value).toBe(shown);
		// Now the state stays as it is.
		type(name, again);
		await expect.poll(() => field(name).value).toBe(shown);
	});

	test(`${mode}: a checkbox its handler keeps on stays on`, async () => {
		const { field } = await open();
		field('kept-on').click();
		await expect.poll(() => field('kept-on').checked).toBe(true);
	});

	test(`${mode}: a box, a choice and a radio button its handler refuses go back, each time`, async () => {
		const { field } = await open();
		const choose = (value: string) => {
			field('size').value = value;
			field('size').dispatchEvent(new Event('change', { bubbles: true }));
		};
		for (let turn = 0; turn < 2; turn++) {
			field('kept-off').click();
			field('radio-b').click();
			choose('l');
			await expect.poll(() => [field('kept-off').checked, field('radio-a').checked, field('radio-b').checked, field('size').value]).toEqual([false, true, false, 'm']);
		}
	});

	test(`${mode}: text a handler does not store stays, and so does a number still being typed`, async () => {
		const { field, type, out } = await open();
		type('refused', 'abcd');
		type('clamped', '7');
		await expect.poll(out).toBe('7 5 a abc true');
		type('clamped', '7.');
		await new Promise((done) => setTimeout(done, 50));
		expect(field('refused').value).toBe('abcd');
		expect(field('clamped').value).toBe('7.');
	});
}
