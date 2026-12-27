import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vite-plus/test/browser';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from './attach-start-page.tsui';

afterEach(async () => {
	await cleanup();
	document.body.removeAttribute('data-cleanups');
});

const runs = (selector: string) =>
	document.querySelector(selector)?.getAttribute('data-runs') ?? null;
const text = (selector: string) => document.querySelector(selector)?.textContent;
const settle = (ms = 150) => new Promise((done) => setTimeout(done, ms));
const rowRuns = () =>
	[...document.querySelectorAll('[data-default-row]')].map((row) => row.getAttribute('data-runs'));
const press = (selector: string) => userEvent.click(document.querySelector<HTMLElement>(selector)!);

// A server-rendered attach starts when onVisible or onIdle on its element fires, and with neither, once the page is idle,
// whatever handlers sit on or inside it; an element the browser renders starts when it is created.
test('SSR: attach with no onVisible or onIdle starts once the page is idle, with no press, in a row too', async () => {
	await renderSSR(Page);
	for (const selector of ['[data-default]', '[data-host]', '[data-self]', '[data-zero]'])
		await expect.poll(() => runs(selector)).toBe('1');
	await expect.poll(rowRuns).toEqual(['1', '1']);
	expect(text('[data-plain]')).toBe('no');
});

test('SSR: an attach starting at idle does not wait for its element to show or scroll into view', async () => {
	await renderSSR(Page);
	await expect.poll(() => runs('[data-later]')).toBe('1');
	await expect.poll(() => runs('[data-below]')).toBe('1');
	expect(document.querySelector('[data-later]')!.hasAttribute('hidden')).toBe(true);
});

test('SSR: a press on or inside an element that already started does not start it again', async () => {
	await renderSSR(Page);
	await expect.poll(() => runs('[data-host]')).toBe('1');
	await press('[data-inside]');
	await expect.poll(() => text('[data-plain]')).toBe('inside');
	await press('[data-self]');
	await expect.poll(() => text('[data-plain]')).toBe('self');
	await settle();
	expect(runs('[data-host]')).toBe('1');
	expect(runs('[data-self]')).toBe('1');
});

test('SSR: an element that still has the empty onIdle starts once, as before', async () => {
	await renderSSR(Page);
	await expect.poll(() => runs('[data-old]')).toBe('1');
	await press('[data-old-inside]');
	await expect.poll(() => text('[data-plain]')).toBe('old');
	await settle();
	expect(runs('[data-old]')).toBe('1');
});

test('SSR: onVisible on the same element still starts attach only once it is on screen', async () => {
	await renderSSR(Page);
	await expect.poll(() => runs('[data-visible]')).toBe('1');
	await expect.poll(() => runs('[data-below]')).toBe('1');
	await settle();
	expect(runs('[data-below-visible]')).toBe(null);
	document.querySelector('[data-below-visible]')!.scrollIntoView();
	await expect.poll(() => runs('[data-below-visible]')).toBe('1');
});

test('SSR: onIdle on the same element starts attach at idle', async () => {
	await renderSSR(Page);
	await expect.poll(() => runs('[data-idle]')).toBe('1');
});

test('CSR: every attach starts when the browser creates its element', async () => {
	await render(Page);
	for (const selector of [
		'[data-host]',
		'[data-self]',
		'[data-visible]',
		'[data-idle]',
		'[data-old]',
		'[data-default]',
	])
		await expect.poll(() => runs(selector)).toBe('1');
	await expect.poll(rowRuns).toEqual(['1', '1']);
	await press('[data-outside]');
	await expect.poll(() => text('[data-plain]')).toBe('clicked');
	await settle();
	expect(runs('[data-host]')).toBe('1');
});

for (const mode of ['SSR', 'CSR'] as const) {
	test(`${mode}: an element a state change renders starts its attach when it is inserted, and cleans up when the arm closes`, async () => {
		await (mode === 'SSR' ? renderSSR(Page) : render(Page));
		await press('[data-show]');
		await expect.poll(() => runs('[data-shown-plain]')).toBe('1');
		await expect.poll(() => runs('[data-shown-visible]')).toBe('1');
		await press('[data-show]');
		await expect.poll(() => document.querySelector('[data-shown-plain]')).toBe(null);
		await expect.poll(() => document.body.getAttribute('data-cleanups')).toBe('1');
		await press('[data-show]');
		await expect.poll(() => runs('[data-shown-plain]')).toBe('1');
		await expect.poll(() => runs('[data-shown-visible]')).toBe('1');
		await press('[data-outside]');
		await expect.poll(() => text('[data-plain]')).toBe('clicked');
		await settle();
		expect(runs('[data-shown-plain]')).toBe('1');
		expect(document.body.getAttribute('data-cleanups')).toBe('1');
	});
}
