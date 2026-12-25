import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './shared-state-in-late-try/page.tsrx';

// A component fills its shared() state from a prop, and a @try shows it once its value has arrived.

vi.setConfig({ testTimeout: 60_000, expect: { poll: { timeout: 10_000 } } } as Parameters<typeof vi.setConfig>[0]);

afterEach(() => cleanup());

const names = ['late', 'row-a', 'row-b', 'inside'];

async function eachBoxFollowsItsProp(container: HTMLElement) {
	const find = (name: string, part: string) => container.querySelector<HTMLElement>(`[data-box="${name}"] ${part}`);
	const shows = (name: string) => [find(name, '[data-root]')?.hidden, find(name, 'b')?.hidden];
	for (const name of names) await expect.poll(() => shows(name), { message: name }).toEqual([true, true]);
	for (const [at, name] of names.entries()) {
		find(name, '[data-toggle]')!.click();
		await expect.poll(() => shows(name), { message: name }).toEqual([false, false]);
		for (const later of names.slice(at + 1)) expect(shows(later), later).toEqual([true, true]);
		find(name, '[data-close]')!.click();
		await expect.poll(() => shows(name), { message: name }).toEqual([true, true]);
	}
}

test('CSR: shared state in a @try follows the prop that fills it', async () => {
	await eachBoxFollowsItsProp((await render(Page)).container as HTMLElement);
});
test('SSR resume: shared state in a @try follows the prop that fills it', async () => {
	await eachBoxFollowsItsProp((await renderSSR(Page)).container as HTMLElement);
});
