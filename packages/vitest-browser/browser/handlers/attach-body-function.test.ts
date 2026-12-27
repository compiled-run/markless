import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import { App } from '../fixtures/attach-body-function.tsui';

// Functions declared in the component body and passed to `attach` run in the browser, where there is no body to find them in.
afterEach(() => cleanup());

function requireElement(container: ParentNode, selector: string): HTMLElement {
	const element = container.querySelector<HTMLElement>(selector);
	if (!element) throw new Error(`Expected "${selector}" in the rendered DOM.`);
	return element;
}

async function expectStamped(container: ParentNode) {
	await expect
		.poll(() => requireElement(container, 'p[data-named]').getAttribute('data-mood'))
		.toBe('calm-teal');
	await expect
		.poll(() => requireElement(container, 'p[data-inline]').getAttribute('data-said'))
		.toBe('calm!');
	await expect
		.poll(() => requireElement(container, 'p[data-factory]').getAttribute('data-tint'))
		.toBe('deep-teal');
	await expect
		.poll(() => requireElement(container, 'p[data-bare-factory]').getAttribute('data-ready'))
		.toBe('teal');
	await expect
		.poll(() => requireElement(container, 'p[data-module-factory]').getAttribute('data-armed'))
		.toBe('yes');
}

test('CSR: attach runs functions declared in the component body', async () => {
	const screen = await render(App);
	await expectStamped(screen.container as HTMLElement);
});

test('SSR resume: attach runs functions declared in the component body', async () => {
	const screen = await renderSSR(App);
	const container = screen.container;
	expect(requireElement(container, 'p[data-named]').getAttribute('data-mood')).toBe(null);

	for (const selector of ['p[data-named]', 'p[data-inline]', 'p[data-factory]', 'p[data-bare-factory]', 'p[data-module-factory]']) requireElement(container, selector).click();

	await expectStamped(container);
});
