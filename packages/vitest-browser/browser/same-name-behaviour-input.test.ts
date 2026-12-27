import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './same-name-behaviour-input/page.tsui';

// Every component of one file names a value `label` and hands it to a behaviour; each behaviour gets its own component's.

// The first press of each shape loads its code cold.
vi.setConfig({ testTimeout: 60_000, expect: { poll: { timeout: 10_000 } } } as Parameters<typeof vi.setConfig>[0]);

afterEach(() => cleanup());

async function eachBehaviourGetsItsOwnLabel(container: HTMLElement) {
	const has = (id: string) => container.querySelector<HTMLElement>(`[data-id="${id}"]`)?.dataset.has;
	const press = (id: string) => container.querySelector<HTMLElement>(`[data-more="${id}"]`)!.click();
	const shows = (id: string, text: string) => expect.poll(() => has(id), { message: id }).toBe(text);
	await shows('counted', 'tea 0');
	await shows('loud', 'TEA');
	await shows('stored', 'stored');
	await shows('given', 'tea');
	await shows('renamed', 'tea');
	await shows('listed-a', 'list 0');
	await shows('late', 'late 0');
	press('counted');
	await shows('counted', 'tea 1');
	press('stored');
	await shows('stored', 'stored!');
	press('listed');
	await shows('listed-a', 'list 1');
	await shows('listed-b', 'list 1');
	press('late');
	await shows('late', 'late 1');
	press('opened');
	await shows('opened', 'open tea');
	press('page');
	await shows('counted', 'milk 1');
	await shows('loud', 'MILK');
	await shows('given', 'milk');
	await shows('renamed', 'milk');
	await shows('opened', 'open milk');
	expect(has('stored')).toBe('stored!');
}

test('CSR: a behaviour gets the value its own component names', async () => {
	await eachBehaviourGetsItsOwnLabel((await render(Page)).container as HTMLElement);
});
test('SSR resume: a behaviour gets the value its own component names', async () => {
	await eachBehaviourGetsItsOwnLabel((await renderSSR(Page)).container as HTMLElement);
});
