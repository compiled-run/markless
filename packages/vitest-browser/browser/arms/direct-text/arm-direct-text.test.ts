import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vite-plus/test/browser';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from './arm-direct-text.tsui';
import Beside from './beside.tsui';

// Text written straight into an @if arm follows its value while the condition holds; the arm's controls stay as the person left them.
afterEach(() => cleanup());

async function useControls(scope: Element) {
	const typed = scope.querySelector('[data-typed]') as HTMLInputElement;
	const said = scope.querySelector('[data-said]') as HTMLTextAreaElement;
	const pick = scope.querySelector('[data-pick]') as HTMLSelectElement;
	const more = scope.querySelector('[data-more]') as HTMLDetailsElement;
	await userEvent.click(more.querySelector('summary')!);
	await userEvent.selectOptions(pick, 'b');
	await userEvent.click(said);
	await userEvent.keyboard('half a sentence');
	await userEvent.click(typed);
	await userEvent.keyboard('Thursday 9');
	typed.setSelectionRange(3, 5);
	return { typed, said, pick, more, form: scope.querySelector('form') };
}

async function keepsControls(container: Element) {
	const scope = container.querySelector('[data-arm]')!;
	expect(scope.textContent).toContain('Revision 1');
	const before = await useControls(scope);
	(container.querySelector('[data-bump]') as HTMLButtonElement).click();
	await expect.poll(() => scope.textContent).toContain('Revision 2');
	expect(scope.querySelector('form')).toBe(before.form);
	expect(scope.querySelector('[data-typed]')).toBe(before.typed);
	expect(before.typed.value).toBe('Thursday 9');
	expect(document.activeElement).toBe(before.typed);
	expect([before.typed.selectionStart, before.typed.selectionEnd]).toEqual([3, 5]);
	expect(scope.querySelector('[data-said]')).toBe(before.said);
	expect(before.said.value).toBe('half a sentence');
	expect(scope.querySelector('[data-pick]')).toBe(before.pick);
	expect(before.pick.value).toBe('b');
	expect(scope.querySelector('[data-more]')).toBe(before.more);
	expect(before.more.open).toBe(true);
}

test('SSR: text written straight into an @if arm updates without rebuilding the arm', async () => {
	const { container } = await renderSSR(Page);
	await keepsControls(container);
});

test('CSR: text written straight into an @if arm updates without rebuilding the arm', async () => {
	const { container } = await render(Page);
	await keepsControls(container);
});

test('SSR: a write while the other arm shows leaves that arm alone, and the arm comes back with the new text', async () => {
	const { container } = await renderSSR(Page);
	const scope = container.querySelector('[data-flip]')!;
	const click = (name: string) => (container.querySelector(`[data-${name}]`) as HTMLButtonElement).click();
	click('toggle');
	await expect.poll(() => scope.querySelector('[data-closed]')).not.toBeNull();
	const closed = scope.querySelector('[data-closed]');
	click('bump');
	await expect.poll(() => container.querySelector('[data-arm]')!.textContent).toContain('Revision 2');
	expect(scope.textContent?.trim()).toBe('Closed');
	expect(scope.querySelector('[data-closed]')).toBe(closed);
	click('toggle');
	await expect.poll(() => scope.textContent).toContain('Count 2');
	click('bump');
	await expect.poll(() => scope.textContent).toContain('Count 3');
});

const words = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();

const mounts = [
	['SSR', () => renderSSR(Beside)],
	['CSR', () => render(Beside)],
] as const;
for (const [how, mount] of mounts) {
	test(`${how}: a component in the same @if keeps its state, follows its prop, and the field beside it stays`, async () => {
		const { container } = await mount();
		const scope = container.querySelector('[data-tagged]')!;
		const field = scope.querySelector('input')!;
		const click = (name: string) => (container.querySelector(`[data-${name}]`) as HTMLButtonElement).click();
		field.value = 'typed';
		click('tag');
		await expect.poll(() => words(scope)).toBe('Tagged 1tag 1 1');
		click('bump');
		await expect.poll(() => words(scope)).toBe('Tagged 2tag 2 1');
		click('tag');
		await expect.poll(() => words(scope)).toBe('Tagged 2tag 2 2');
		expect(scope.querySelector('input')).toBe(field);
		expect(field.value).toBe('typed');
	});

	test(`${how}: several texts in one arm each follow their value, one that starts empty included`, async () => {
		const { container } = await mount();
		const scope = container.querySelector('[data-many]')!;
		const click = (name: string) => (container.querySelector(`[data-${name}]`) as HTMLButtonElement).click();
		const [first, second] = scope.querySelectorAll('input');
		first!.value = 'typed one';
		second!.value = 'typed two';
		expect(words(scope)).toBe('1 of');
		click('name');
		await expect.poll(() => words(scope)).toBe('Ada1 of AdaAda');
		click('bump');
		await expect.poll(() => words(scope)).toBe('Ada2 of AdaAda');
		click('name');
		await expect.poll(() => words(scope)).toBe('2 of');
		click('both');
		await expect.poll(() => words(scope)).toBe('Ada3 of AdaAda');
		click('both');
		await expect.poll(() => words(scope)).toBe('4 of');
		expect([...scope.querySelectorAll('input')]).toEqual([first, second]);
		expect(scope.querySelectorAll('input')[0]).toBe(first);
		expect([first!.value, second!.value]).toEqual(['typed one', 'typed two']);
		expect(scope.querySelector('input')!.previousSibling?.textContent ?? '').toBe('');
	});

	test(`${how}: text that follows a prop, or sits in an @if inside @try, keeps the field beside it`, async () => {
		const { container } = await mount();
		await expect.poll(() => container.querySelector('[name="loaded"]')).not.toBeNull();
		const fields = ['child', 'loaded'].map((name) => container.querySelector<HTMLInputElement>(`[name="${name}"]`)!);
		for (const field of fields) field.value = `typed in ${field.name}`;
		(container.querySelector('[data-bump]') as HTMLButtonElement).click();
		await expect.poll(() => words(container.querySelector('[data-child]')!)).toBe('Child 2');
		await expect.poll(() => words(container.querySelector('[data-loaded]')!)).toBe('savedLoaded 2');
		for (const field of fields) {
			expect(container.querySelector(`[name="${field.name}"]`)).toBe(field);
			expect(field.value).toBe(`typed in ${field.name}`);
		}
	});
}
