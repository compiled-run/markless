import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './row-function-reads/page.tsui';

afterEach(cleanup);

const first = {
	own: ['true 1', 'true 2'],
	named: ['object true 1', 'object true 2'],
	called: ['true 1', 'true 2'],
	picked: ['true true 1', 'true true 2'],
	nested: ['true 1', 'true 2'],
	moving: ['true 1'],
	imported: ['true lit 1', 'true lit 2'],
	label: ['LIT 1', 'LIT 2'],
	'label-near': ['lit 1', 'lit 2'],
	'label-only': ['lit 1', 'lit 2'],
	made: ['true 1', 'true 2'],
	defaulted: ['true 1', 'true 2'],
};

const steps = {
	box: {
		named: ['object false 1', 'object false 2'],
		called: ['false 1', 'false 2'],
		picked: ['false false 1', 'false false 2'],
		nested: ['false 1', 'false 2'],
		moving: ['false 1'],
	},
	own: { own: ['false 1', 'false 2'] },
	moving: { moving: ['false 1', 'false 2'] },
	imported: {
		imported: ['false dark 1', 'false dark 2'],
		label: ['DARK 1', 'DARK 2'],
		'label-near': ['dark 1', 'dark 2'],
	},
	'label-only': { 'label-only': ['dark 1', 'dark 2'] },
	made: { made: ['false 1', 'false 2'] },
	defaulted: { defaulted: ['false 1', 'false 2'] },
};

const rows = (root: ParentNode) =>
	Object.fromEntries(
		Object.keys(first).map((name) => [
			name,
			[...root.querySelectorAll(`[data-${name}] li`)].map((row) => row.textContent),
		]),
	);

async function pressEach(root: ParentNode) {
	let shown: Record<string, string[]> = first;
	expect(rows(root)).toEqual(shown);
	for (const [name, changed] of Object.entries(steps)) {
		root.querySelector<HTMLElement>(`[data-press-${name}]`)!.click();
		shown = { ...shown, ...changed };
		await expect.poll(() => rows(root)).toEqual(shown);
	}
}

test('CSR: a row that calls a function of the component shows the state it reads, first and after a change', async () => {
	await pressEach((await render(Page)).container);
});

test('SSR: a row that calls a function of the component shows the state it reads, first and after a change', async () => {
	await pressEach((await renderSSR(Page)).container);
});
