import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from '../props/handed-on-prop/page.tsui';

// A handler that calls a callback its parent wrote also reads a prop that parent only hands on from its own props.

// The first press of each shape loads its code cold.
vi.setConfig({ testTimeout: 60_000, expect: { poll: { timeout: 10_000 } } } as Parameters<typeof vi.setConfig>[0]);

afterEach(() => cleanup());

async function everyPickReadsItsBooks(container: HTMLElement) {
	const find = (selector: string) => container.querySelector<HTMLElement>(selector)!;
	const picked = (name: string) => find(`[data-picked="${name}"]`).textContent;
	const pick = async (button: string, shown: string, text: string) => {
		await expect.poll(() => find(`[data-pick="${button}"]`)).toBeTruthy();
		find(`[data-pick="${button}"]`).click();
		await expect.poll(() => picked(shown), { message: button }).toBe(text);
	};
	await pick('fixed', 'fixed', 'fixed atlas of 2');
	await pick('live', 'live', 'live poems of 1');
	await pick('late', 'late', 'late late of 1');
	await pick('row-a', 'row-a', 'row-a red of 1');
	await pick('row-b', 'row-b', 'row-b blue of 2');
	expect(picked('row-a')).toBe('row-a red of 1');
	find('[data-add]').click();
	await expect.poll(() => find('[data-count="live"]').textContent).toBe('2');
	await pick('live', 'live', 'live essays of 2');
	await pick('rows-one', 'rows', 'rows-one: rows-one essays of 2');
	await pick('rows-two', 'rows', 'rows-two: rows-two essays of 2');
	await pick('building-deep', 'building-deep', 'building-deep essays of 2');
	await pick('building-relay', 'building-taken', 'relay building-relay essays of 2');
	await pick('pair', 'pair-taken', 'taken pair');
	await expect.poll(() => picked('pair-ended')).toBe('1');
	find('[data-open="opened"]').click();
	await pick('opened', 'opened', 'opened essays of 2');
	expect(picked('fixed')).toBe('fixed atlas of 2');
}

test('CSR: a handler reads the prop its parent hands on beside a callback', async () => {
	await everyPickReadsItsBooks((await render(Page)).container as HTMLElement);
});
test('SSR resume: a handler reads the prop its parent hands on beside a callback', async () => {
	await everyPickReadsItsBooks((await renderSSR(Page)).container as HTMLElement);
});
