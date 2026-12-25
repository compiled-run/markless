import { afterEach, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Added from './overlay-arrives-later/added.tsrx';
import Late from './overlay-arrives-later/late.tsrx';
import Shown from './overlay-arrives-later/shown.tsrx';

// The page holds no marked element when it starts; the browser draws the first one later.

vi.setConfig({ testTimeout: 60_000, expect: { poll: { timeout: 10_000 } } } as Parameters<typeof vi.setConfig>[0]);

afterEach(() => cleanup());

async function escapeCloses(container: HTMLElement) {
	const find = (part: string) => container.querySelector<HTMLElement>(`[data-sheet="only"] ${part}`);
	container.querySelector<HTMLElement>('[data-show]')?.click();
	await expect.poll(() => find('[data-open]')).toBeTruthy();
	for (const times of ['1', '2']) {
		find('[data-open]')!.click();
		await expect.poll(() => document.body.style.overflow, { message: `opened ${times}` }).toBe('hidden');
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => find('output')!.textContent).toBe(times);
		await expect.poll(() => document.body.style.overflow, { message: `closed ${times}` }).toBe('');
	}
}

test('CSR: Escape is reported to a surface an @if shows', async () => escapeCloses((await render(Shown)).container as HTMLElement));
test('SSR resume: Escape is reported to a surface an @if shows', async () => escapeCloses((await renderSSR(Shown)).container as HTMLElement));
test('CSR: Escape is reported to a surface a @try shows', async () => escapeCloses((await render(Late)).container as HTMLElement));
test('SSR resume: Escape is reported to a surface a @try shows', async () => escapeCloses((await renderSSR(Late)).container as HTMLElement));
test('CSR: Escape is reported to a surface in an added row', async () => escapeCloses((await render(Added)).container as HTMLElement));
test('SSR resume: Escape is reported to a surface in an added row', async () => escapeCloses((await renderSSR(Added)).container as HTMLElement));

test('SSR resume: a surface taken away while it is open gives the page back', async () => {
	const container = (await renderSSR(Shown)).container as HTMLElement;
	const show = container.querySelector<HTMLElement>('[data-show]')!;
	show.click();
	await expect.poll(() => container.querySelector('[data-open]')).toBeTruthy();
	container.querySelector<HTMLElement>('[data-open]')!.click();
	await expect.poll(() => show.inert).toBe(true);
	show.click();
	await expect.poll(() => container.querySelector('[data-sheet]')).toBeNull();
	await expect.poll(() => [show.inert, document.body.style.overflow]).toEqual([false, '']);
});
