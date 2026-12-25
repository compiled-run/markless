import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import App from './shared-spread/app.tsrx';

// A shared() field spread inside a computed, read directly from another file.
afterEach(() => cleanup());

const text = (root: ParentNode, selector: string) => root.querySelector(selector)?.textContent?.trim();

async function award(container: HTMLElement) {
	expect([text(container, '[data-newest]'), text(container, '[data-copied]')]).toEqual(['Cool dog', 'Gold']);
	container.querySelector<HTMLButtonElement>('[data-award]')!.click();
	await expect
		.poll(() => [text(container, '[data-newest]'), text(container, '[data-copied]')])
		.toEqual(['Silver', 'Silver,Gold']);
}

test('SSR: a spread of a shared() Set and array follows a write', async () => {
	const { container } = await renderSSR(App);
	await award(container);
});

test('CSR: a spread of a shared() Set and array follows a write', async () => {
	const { container } = await render(App);
	await award(container);
});
