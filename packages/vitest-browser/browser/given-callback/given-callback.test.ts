import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import Page from './page.tsui';

// A component that asks whether it was given a callback hears the truth, however it asks and however the callback came.
afterEach(() => cleanup());

const SHAPES = ['plain', 'negated', 'whole', 'renamed', 'compared', 'typeof', 'kept', 'handler'];

for (const mode of ['served', 'drawn in the browser'] as const) {
	const show = async () => {
		const { container } = await (mode === 'served' ? renderSSR(Page) : render(Page));
		const card = (name: string) => container.querySelector(`[data-card="${name}"]`);
		return {
			container,
			text: (name: string) => card(name)?.textContent?.trim(),
			pick: (name: string) => card(name)!.querySelector('button')!.click(),
			press: (selector: string) => container.querySelector<HTMLElement>(selector)!.click(),
			said: () => container.querySelector('output')!.textContent,
		};
	};

	test.for(SHAPES)(`${mode}: a %s test tells a given callback from none`, async (shape) => {
		const { text, pick, said } = await show();
		expect([text(`${shape} a`), text(`${shape} b`)]).toEqual(['pick', 'none']);
		pick(`${shape} a`);
		await expect.poll(said).toBe(shape === 'handler' ? 'handler' : 'a');
	});

	test.for([
		['two components', 'whole handed through', 'handed through '],
		['the whole props', 'whole spread', 'spread '],
		['the rest of the props', 'plain rest', 'rest '],
	] as const)(`${mode}: a callback handed on through %s is told from none`, async ([, card, says]) => {
		const { text, pick, said } = await show();
		expect([text(`${card} a`), text(`${card} b`)]).toEqual(['pick', 'none']);
		pick(`${card} a`);
		await expect.poll(said).toBe(`${says}a`);
	});

	test(`${mode}: a component that hands a callback on and tests it hears the same`, async () => {
		const { container } = await show();
		expect([...container.querySelectorAll('[data-says]')].map((node) => node.textContent)).toEqual(['given', 'missing']);
	});

	test(`${mode}: attributes follow whether a callback was given`, async () => {
		const { container } = await show();
		const attributes = (name: string) => {
			const button = container.querySelector<HTMLButtonElement>(`[data-attributes="${name}"]`)!;
			return [button.disabled, button.getAttribute('aria-label'), button.hidden];
		};
		expect(attributes('a')).toEqual([false, 'on', false]);
		expect(attributes('b')).toEqual([true, 'off', true]);
	});

	test(`${mode}: a test that also reads state keeps knowing when the state moves`, async () => {
		const { container, text, pick, press, said } = await show();
		const classOf = (name: string) => container.querySelector(`[data-open="${name}"]`)!.className;
		expect([classOf('a'), classOf('b')]).toEqual(['can', 'cannot']);
		press('[data-open="a"]');
		await expect.poll(() => text('state a')).toBe('pick');
		press('[data-open="b"]');
		await expect.poll(() => text('state b')).toBe('none');
		pick('state a');
		await expect.poll(said).toBe('a');
	});

	test(`${mode}: a component an @if draws later is told`, async () => {
		const { text, pick, press, said } = await show();
		press('[data-late="a"]');
		await expect.poll(() => text('negated late a')).toBe('pick');
		press('[data-late="b"]');
		await expect.poll(() => text('negated late b')).toBe('none');
		pick('negated late a');
		await expect.poll(said).toBe('late a');
	});

	test(`${mode}: every level of a component that renders itself is told`, async () => {
		const { text, pick, said } = await show();
		expect(['given', 'givenb', 'givenc'].map((id) => text(`tree ${id}`))).toEqual(['pick', 'pick', 'pick']);
		expect(['none', 'noneb', 'nonec'].map((id) => text(`tree ${id}`))).toEqual(['none', 'none', 'none']);
		pick('tree givenc');
		await expect.poll(said).toBe('givenc');
	});

	test(`${mode}: a list row is told, one added later too`, async () => {
		const { text, pick, press, said } = await show();
		expect([text('plain first'), text('whole first')]).toEqual(['pick', 'none']);
		press('[data-add]');
		await expect.poll(() => text('plain added')).toBe('pick');
		expect(text('whole added')).toBe('none');
		pick('plain added');
		await expect.poll(said).toBe('row added');
	});
}
