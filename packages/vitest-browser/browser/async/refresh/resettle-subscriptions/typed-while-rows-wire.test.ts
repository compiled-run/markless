import { afterEach, expect, test } from 'vitest';
import { cleanup, render } from '../../../../src/index.ts';
import Finder from './rs-inline-rows.tsui';

afterEach(cleanup);

type Graph = {
	readonly subscribe: (subscription: {
		readonly id: string;
		readonly graphNodeId: string;
		readonly path: readonly string[];
		readonly run: (answer: { readonly status: string }) => Promise<void> | void;
	}) => () => void;
	readonly peekAsyncSnapshot: (graphNodeId: string) => unknown;
};

const FRUIT = 'computed:fruit';
const names = () => [...document.querySelectorAll('[data-result]')].map((node) => node.textContent?.trim());
const failed = () => document.querySelector('[data-failed]');
const type = (value: string) => {
	const query = document.querySelector<HTMLInputElement>('[data-query]')!;
	query.value = value;
	query.dispatchEvent(new Event('input', { bubbles: true }));
};

test('CSR: an answer that arrives before the rows of the last one are shown replaces them', async () => {
	const { runtime } = await render(Finder);
	// From @catch the next answer draws every row anew.
	type('x');
	await expect.poll(failed, { timeout: 5_000 }).not.toBeNull();
	const graph = runtime.graph as unknown as Graph;
	// Another reader of the answer, still loading its code: both show together, once it is done.
	let load!: () => void;
	const loaded = new Promise<void>((resolve) => (load = resolve));
	let waits = false;
	const release = graph.subscribe({
		id: 'test:slow-reader',
		graphNodeId: FRUIT,
		path: [],
		run(answer) {
			if (answer.status !== 'fulfilled') return;
			waits = true;
			return loaded;
		},
	});
	type('');
	await expect.poll(() => waits).toBe(true);
	type('g');
	await expect.poll(() => graph.peekAsyncSnapshot(FRUIT)).toMatchObject({ status: 'fulfilled', key: 'g' });
	load();
	release();

	await expect.poll(names).toEqual(['Grape', 'Guava']);
	document.querySelector<HTMLElement>('[data-result]')!.click();
	await expect.poll(() => document.querySelector('[data-picked]')!.textContent).toBe('Grape');
	type('');
	await expect.poll(names).toEqual(['Fig', 'Grape', 'Guava', 'Kiwi', 'Lime', 'Mango']);
	type('m');
	await expect.poll(names).toEqual(['Mango']);
});
