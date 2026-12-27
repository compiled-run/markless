import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vite-plus/test/browser';
import { cleanup, renderSSR } from '../../src/index.ts';
import { App } from '../fixtures/same-arm-keeps-controls.tsui';

afterEach(() => cleanup());

// An update that leaves an arm's condition and a row's key alone rewrites only what changed: the person's controls stay.
async function typeIntoControls(scope: Element) {
	const typed = scope.querySelector('[data-typed]') as HTMLInputElement;
	const said = scope.querySelector('[data-said]') as HTMLTextAreaElement;
	const more = scope.querySelector('[data-more]') as HTMLDetailsElement;
	const pick = scope.querySelector('[data-pick]') as HTMLSelectElement | null;
	await userEvent.click(more.querySelector('summary')!);
	if (pick) await userEvent.selectOptions(pick, 'b');
	await userEvent.click(said);
	await userEvent.keyboard('half a sentence');
	await userEvent.click(typed);
	await userEvent.keyboard('Thursday 9');
	typed.setSelectionRange(3, 5);
	return { typed, said, more, pick };
}

for (const [name, selector] of [
	['a stateless row child whose item changed under its key', '[data-rows]'],
	['an @if arm whose condition stayed true', '[data-arm]'],
] as const)
	test(`SSR: ${name} keeps its controls, focus, caret and typed text`, async () => {
		const { container } = await renderSSR(App);
		const scope = container.querySelector(selector)!;
		const before = await typeIntoControls(scope);
		const form = scope.querySelector('form') ?? scope.firstElementChild;

		(container.querySelector('[data-bump]') as HTMLButtonElement).click();
		await expect.poll(() => scope.querySelector('[data-note]')?.textContent).toBe('note 2');
		const hidden = scope.querySelector('input[type="hidden"]') as HTMLInputElement | null;
		expect(hidden?.value).toBe('2');

		expect(scope.querySelector('form') ?? scope.firstElementChild).toBe(form);
		expect(scope.querySelector('[data-typed]')).toBe(before.typed);
		expect(before.typed.value).toBe('Thursday 9');
		expect(document.activeElement).toBe(before.typed);
		expect([before.typed.selectionStart, before.typed.selectionEnd]).toEqual([3, 5]);
		expect(scope.querySelector('[data-said]')).toBe(before.said);
		expect(before.said.value).toBe('half a sentence');
		expect(scope.querySelector('[data-more]')).toBe(before.more);
		expect(before.more.open).toBe(true);
		if (before.pick) {
			expect(scope.querySelector('[data-pick]')).toBe(before.pick);
			expect(before.pick.value).toBe('b');
		}
	});
