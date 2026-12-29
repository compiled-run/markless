import { render as mountPage } from '@markless/web/render';
import { afterEach, expect, onTestFinished, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Fixed from './attach-in-page/fixed.tsui';
import LeftEarly from './attach-in-page/left-early.tsui';
import OneRoot from './attach-in-page/one-root.tsui';
import PressedEarly from './attach-in-page/pressed-early.tsui';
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

test('attach runs once when its element is pressed the moment the page is shown', async () => {
	const target = document.createElement('div');
	document.body.append(target);
	const shown = new MutationObserver(() => target.querySelector('button')?.click());
	shown.observe(target, { childList: true });
	const page = await mountPage(PressedEarly as never, { target });
	onTestFinished(() => {
		shown.disconnect();
		(page.runtime as { dispose?(): void }).dispose?.();
		target.remove();
	});
	await expect.poll(() => target.querySelector('button')!.textContent, { timeout: 5000 }).toBe('yes');
	expect(target.querySelector('i')!.hasAttribute('data-ready')).toBe(true);
	expect(target.querySelector('button')!.getAttribute('data-runs')).toBe('1');
	expect(target.querySelector('output')!.textContent).toBe('yes');
});

test('attach never runs on a page that was called off before it was shown', async () => {
	const { page, target } = await heldPage(Fixed, false);
	expect(target.childNodes.length).toBe(0);
	expect((page.root as unknown as Element).querySelector('[data-seen]')).toBe(null);
});

test('a page taken away while its attaches start cleans up at once and starts no more of them', async () => {
	const target = document.createElement('div');
	document.body.append(target);
	onTestFinished(() => target.remove());
	let dispose: (() => void) | undefined;
	const mounting = mountPage(LeftEarly as never, {
		target,
		beforeMount: ({ runtime }) => void (dispose = (runtime as { dispose(): void }).dispose),
	});
	await expect.poll(() => target.querySelector('i')?.textContent).toBe('waiting');
	const [first, second, third] = ['b', 'i', 'u'].map((tag) => target.querySelector(tag)!);
	expect(first!.textContent).toBe('on');

	dispose!();
	target.replaceChildren();
	expect(first!.textContent).toBe('off');
	second!.dispatchEvent(new Event('go'));
	await mounting;
	expect([second!.textContent, third!.textContent]).toEqual(['off', 'third']);
});
