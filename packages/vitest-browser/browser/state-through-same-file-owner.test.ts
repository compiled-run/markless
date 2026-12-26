import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './state-through-same-file-owner/page.tsrx';

// The component that holds the state is placed by another component of its file, and hands the state on through two more.

// The first press of each shape loads its code cold.
vi.setConfig({ testTimeout: 60_000, expect: { poll: { timeout: 10_000 } } } as Parameters<typeof vi.setConfig>[0]);

afterEach(() => cleanup());

async function eachPanelFollowsItsOwner(container: HTMLElement) {
	const find = (selector: string) => container.querySelector<HTMLElement>(selector);
	const open = (id: string) => find(`[data-owner="${id}"] [data-panel]`)?.hidden === false;
	const opened = (id: string, now: boolean) => expect.poll(() => open(id), { message: `${id} ${now}` }).toBe(now);
	for (const name of ['first', 'late']) {
		await expect.poll(() => find(`[data-ask="${name}"]`)).toBeTruthy();
		find(`[data-show="${name}-arm"]`)!.click();
		await expect.poll(() => find(`[data-owner="${name}-arm"] [data-panel]`)).toBeTruthy();
		for (const id of [name, `${name}-deeper`, `${name}-arm`, `${name}-rows-one`]) {
			expect(open(id), id).toBe(false);
			find(`[data-ask="${id}"]`)!.click();
			await opened(id, true);
			find(`[data-owner="${id}"] [data-close]`)!.click();
			await opened(id, false);
			find(`[data-ask="${id}"]`)!.click();
			await opened(id, true);
		}
		await opened(`${name}-rows-two`, true);
	}
	for (const id of ['second', 'second-deeper', 'second-rows-one']) expect(open(id), id).toBe(false);
}

test('CSR: state handed on through two imported components reaches the last one', async () => {
	await eachPanelFollowsItsOwner((await render(Page)).container as HTMLElement);
});
test('SSR resume: state handed on through two imported components reaches the last one', async () => {
	await eachPanelFollowsItsOwner((await renderSSR(Page)).container as HTMLElement);
});
