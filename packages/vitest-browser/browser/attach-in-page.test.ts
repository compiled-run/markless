import { render as mountPage } from '@markless/web/render';
import { afterEach, expect, onTestFinished, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Fixed from './attach-in-page/fixed.tsui';
import OneRoot from './attach-in-page/one-root.tsui';
import Rows from './attach-in-page/rows.tsui';
import RowsBesideTry from './attach-in-page/rows-beside-try.tsui';
import TwoRoots from './attach-in-page/two-roots.tsui';

afterEach(cleanup);

// Whether attach found its element connected, in a document with a window, and laid out.
async function expectInPage(root: ParentNode) {
	await expect
		.poll(() => root.querySelector('[data-seen]')?.textContent, { timeout: 5000 })
		.toBe('true true 120');
}

test('attach on a page drawn in the browser gets an element that is in the page', async () => {
	await expectInPage((await render(OneRoot)).container);
});

test('attach that uses no state gets an element that is in the page', async () => {
	await expectInPage((await render(Fixed)).container);
});

test('attach in a page of several top elements gets one that is in the page', async () => {
	await expectInPage((await render(TwoRoots)).container);
});

test('attach in a list row gets an element that is in the page', async () => {
	await expectInPage((await render(Rows)).container);
});

test('attach on a served page gets an element that is in the page', async () => {
	await expectInPage((await renderSSR(OneRoot)).container);
});

// The router keeps the page a visitor leaves on screen until the next one has its values.
async function heldPage(Page: unknown, mounts: boolean) {
	const target = document.createElement('div');
	document.body.append(target);
	const page = await mountPage(Page as never, {
		target,
		async beforeMount({ runtime }) {
			expect(target.childNodes.length).toBe(0);
			await (runtime as { whenAsyncBoundariesSettled?(): Promise<void> }).whenAsyncBoundariesSettled?.();
			return mounts;
		},
	});
	onTestFinished(() => {
		(page.runtime as { dispose?(): void }).dispose?.();
		target.remove();
	});
	return { page, target };
}

for (const [shape, Page] of Object.entries({ OneRoot, Fixed, TwoRoots, Rows, RowsBesideTry }))
	test(`attach on a page the router held back gets an element that is in the page: ${shape}`, async () => {
		await expectInPage((await heldPage(Page, true)).target);
	});

test('attach never runs on a page that was called off before it was shown', async () => {
	const { page, target } = await heldPage(Fixed, false);
	expect(target.childNodes.length).toBe(0);
	expect((page.root as unknown as Element).querySelector('[data-seen]')).toBe(null);
});
