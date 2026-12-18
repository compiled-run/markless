import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vite-plus/test/browser';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './arm-direct-text.tsrx';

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
