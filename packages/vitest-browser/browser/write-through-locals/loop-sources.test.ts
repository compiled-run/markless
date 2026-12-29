import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vite-plus/test/browser';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import { LoopSourcesPage } from './loop-sources-page.tsui';

afterEach(cleanup);

const shown = {
	values: 'xx x',
	entries: 'ox o',
	from: 'xo x',
	named: 'xo o',
	pushed: 'xo ox',
};

async function pressEach(): Promise<void> {
	for (const [name, seats] of Object.entries(shown)) {
		await userEvent.click(document.querySelector<HTMLElement>(`[data-${name}]`)!);
		await expect.poll(() => document.querySelector('[data-seats]')!.textContent).toBe(seats);
	}
}

test('CSR: a write to an item from values(), entries() or Array.from updates the page', async () => {
	await render(LoopSourcesPage);
	await pressEach();
});

test('SSR: a write to an item from values(), entries() or Array.from updates the page', async () => {
	await renderSSR(LoopSourcesPage);
	await pressEach();
});
