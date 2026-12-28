import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './rest-through/page.tsui';
import Shelves from './rest-through/shelf.tsui';

afterEach(cleanup);

const at = (name: string) => document.querySelector<HTMLElement>(`[data-at="${name}"]`)!;
const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
const said = () => document.querySelector('output')!.textContent;

for (const mode of ['CSR', 'SSR']) {
	const show = () => (mode === 'CSR' ? render(Page) : renderSSR(Page));

	for (const name of ['two', 'three', 'other', 'here', 'whole', 'fixed', 'counted', 'row-a', 'row-b'])
		test(`${mode}: a press on "${name}" runs the handler of its own call, once`, async () => {
			await show();
			at(name).click();
			await expect.poll(said).toBe(name);
			at(name).click();
			await expect.poll(said).toBe(`${name} ${name}`);
		});

	test(`${mode}: a row added later runs its own handler`, async () => {
		await show();
		press('[data-more]');
		await expect.poll(() => at('row-c')).not.toBeNull();
		at('row-c').click();
		await expect.poll(said).toBe('row-c');
		at('inner-c').click();
		await expect.poll(said).toBe('row-c picked-c');
	});

	test(`${mode}: attributes follow their state at every depth`, async () => {
		await show();
		press('[data-change]');
		for (const name of ['two', 'three', 'other', 'here', 'whole', 'row-a'])
			await expect.poll(() => [name, at(name).title]).toEqual([name, 'two']);
		expect(at('two').getAttribute('aria-disabled')).toBe('true');
		await expect.poll(() => at('field').classList.contains('two')).toBe(true);
	});

	test(`${mode}: a name the middle component takes or writes itself does not pass`, async () => {
		await show();
		press('[data-change]');
		await expect.poll(() => at('two').title).toBe('two');
		expect(at('fixed').title).toBe('own');
		at('fixed').focus();
		at('fixed').dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
		at('fixed').click();
		await expect.poll(said).toBe('fixed');
	});

	test(`${mode}: the middle component keeps its own handler`, async () => {
		await show();
		at('counted').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		await expect.poll(() => document.querySelector('[data-count]')!.textContent).toBe('1');
	});

	test(`${mode}: a form two components down is cancelled in time and a field follows its state`, async () => {
		await show();
		const field = at('field') as HTMLInputElement;
		field.value = 'ab';
		field.dispatchEvent(new InputEvent('input', { bubbles: true }));
		await expect.poll(() => field.value).toBe('AB');
		press('[data-send]');
		await expect.poll(said).toBe('sent:AB');
	});

	test(`${mode}: an element handle reaches the element`, async () => {
		await show();
		press('[data-reach]');
		await expect.poll(() => document.activeElement).toBe(at('three'));
	});

	test(`${mode}: a handler in a row writes the shared value of its own row`, async () => {
		await (mode === 'CSR' ? render(Shelves) : renderSSR(Shelves));
		const sold = () => [...document.querySelectorAll('[data-sold]')].map((one) => one.textContent);
		at('sell-b').click();
		await expect.poll(sold).toEqual(['0', '1']);
		at('sell-a').click();
		at('sell-a').click();
		await expect.poll(sold).toEqual(['2', '1']);
	});
}
