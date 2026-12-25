import { afterEach, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './wrapped-widget-callback/page.tsui';

// A component of its own wraps a dialog and hands its `onChange` on; Escape runs the callback the wrapper was given.

// The first press of each shape loads its code cold.
vi.setConfig({ testTimeout: 60_000, expect: { poll: { timeout: 10_000 } } } as Parameters<typeof vi.setConfig>[0]);

afterEach(() => cleanup());

async function escapeRunsTheGivenCallback(container: HTMLElement, ids: readonly string[]) {
	const find = (selector: string) => container.querySelector<HTMLElement>(selector);
	const seen = (id: string) => find(`[data-seen="${id}"]`)?.textContent;
	for (const id of ids) {
		await expect.poll(() => find(`[data-open="${id}"]`)).toBeTruthy();
		if (find(`[data-show="${id}"]`)) {
			find(`[data-show="${id}"]`)!.click();
			await expect.poll(() => find(`[data-shape="${id}"] [data-inside]`)).toBeTruthy();
		}
		find(`[data-open="${id}"]`)!.click();
		await expect.poll(() => seen(id), { message: id }).toBe('opened 2;');
		await expect.poll(() => document.activeElement?.contains(find(`[data-shape="${id}"] [data-inside]`)), { message: `${id} focus` }).toBe(true);
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => seen(id), { message: id }).toBe('opened 2;changed false 2;');
	}
	for (const id of ids) expect(seen(id)).toBe('opened 2;changed false 2;');
}

const barShapes = (at: string) => ['plain', 'sheet', 'arm'].map((shape) => `${at}-${shape}`);
const shapes = ['direct', ...['bar', 'row-a', 'row-b'].flatMap(barShapes)];

test('CSR: Escape in a wrapped dialog runs the callback its wrapper was given', async () => {
	await escapeRunsTheGivenCallback((await render(Page)).container as HTMLElement, shapes);
});
test('SSR resume: Escape in a wrapped dialog runs the callback its wrapper was given', async () => {
	await escapeRunsTheGivenCallback((await renderSSR(Page)).container as HTMLElement, [...shapes, ...barShapes('late')]);
});
