import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import SameModulePage from './same-module.tsui';
import SplitModulesPage from './split-modules.tsui';

// A keyed row's item stores its prop in a subtree-scoped shared(); its click reads it back, rendered directly or as another component's children.
afterEach(() => cleanup());

const picked = (name: string) => document.querySelector(`[data-picker="${name}"] output`)!.textContent;

async function eachRowReadsItsOwnValue() {
	for (const name of ['direct', 'child'])
		document.querySelector<HTMLButtonElement>(`[data-picker="${name}"] [data-value="banana"]`)!.click();
	await expect.poll(() => ({ direct: picked('direct'), child: picked('child') })).toEqual({ direct: 'banana', child: 'banana' });
}

test('CSR: the picker in its own module', async () => {
	await render(SplitModulesPage);
	await eachRowReadsItsOwnValue();
});

test('SSR: the picker in its own module', async () => {
	await renderSSR(SplitModulesPage);
	await eachRowReadsItsOwnValue();
});

test('CSR: the picker beside the page', async () => {
	await render(SameModulePage);
	await eachRowReadsItsOwnValue();
});

test('SSR: the picker beside the page', async () => {
	await renderSSR(SameModulePage);
	await eachRowReadsItsOwnValue();
});
