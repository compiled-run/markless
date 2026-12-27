import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import FullDirectLength from './shapes/direct-length-full.tsui';
import EmptyDirectLength from './shapes/direct-length-empty.tsui';
import FullWrappedLength from './shapes/wrapped-length-full.tsui';
import EmptyWrappedLength from './shapes/wrapped-length-empty.tsui';
import FullDirectNotNull from './shapes/direct-not-null-full.tsui';
import EmptyDirectNotNull from './shapes/direct-not-null-empty.tsui';
import FullWrappedNotNull from './shapes/wrapped-not-null-full.tsui';
import EmptyWrappedNotNull from './shapes/wrapped-not-null-empty.tsui';
import FullDirectTruthy from './shapes/direct-truthy-full.tsui';
import EmptyDirectTruthy from './shapes/direct-truthy-empty.tsui';
import FullWrappedTruthy from './shapes/wrapped-truthy-full.tsui';
import EmptyWrappedTruthy from './shapes/wrapped-truthy-empty.tsui';
import FullDirectComputed from './shapes/direct-computed-full.tsui';
import EmptyDirectComputed from './shapes/direct-computed-empty.tsui';
import FullWrappedComputed from './shapes/wrapped-computed-full.tsui';
import EmptyWrappedComputed from './shapes/wrapped-computed-empty.tsui';
import PickList from './row-callback.tsui';

// An @if right inside a @try, or one element in, that tests the async value: by length, against null, truthy, or through a computed.
afterEach(cleanup);

const poll = { timeout: 2_000 };
const text = (selector: string) => document.querySelector(selector)?.textContent?.trim() ?? null;
const press = (selector: string) => userEvent.click(document.querySelector<HTMLElement>(selector)!);
const shapes = [
	{ shape: 'DirectLength', csr: () => render(FullDirectLength), ssr: () => renderSSR(FullDirectLength), csrEmpty: () => render(EmptyDirectLength), ssrEmpty: () => renderSSR(EmptyDirectLength) },
	{ shape: 'WrappedLength', csr: () => render(FullWrappedLength), ssr: () => renderSSR(FullWrappedLength), csrEmpty: () => render(EmptyWrappedLength), ssrEmpty: () => renderSSR(EmptyWrappedLength) },
	{ shape: 'DirectNotNull', csr: () => render(FullDirectNotNull), ssr: () => renderSSR(FullDirectNotNull), csrEmpty: () => render(EmptyDirectNotNull), ssrEmpty: () => renderSSR(EmptyDirectNotNull) },
	{ shape: 'WrappedNotNull', csr: () => render(FullWrappedNotNull), ssr: () => renderSSR(FullWrappedNotNull), csrEmpty: () => render(EmptyWrappedNotNull), ssrEmpty: () => renderSSR(EmptyWrappedNotNull) },
	{ shape: 'DirectTruthy', csr: () => render(FullDirectTruthy), ssr: () => renderSSR(FullDirectTruthy), csrEmpty: () => render(EmptyDirectTruthy), ssrEmpty: () => renderSSR(EmptyDirectTruthy) },
	{ shape: 'WrappedTruthy', csr: () => render(FullWrappedTruthy), ssr: () => renderSSR(FullWrappedTruthy), csrEmpty: () => render(EmptyWrappedTruthy), ssrEmpty: () => renderSSR(EmptyWrappedTruthy) },
	{ shape: 'DirectComputed', csr: () => render(FullDirectComputed), ssr: () => renderSSR(FullDirectComputed), csrEmpty: () => render(EmptyDirectComputed), ssrEmpty: () => renderSSR(EmptyDirectComputed) },
	{ shape: 'WrappedComputed', csr: () => render(FullWrappedComputed), ssr: () => renderSSR(FullWrappedComputed), csrEmpty: () => render(EmptyWrappedComputed), ssrEmpty: () => renderSSR(EmptyWrappedComputed) },
];
const shown = (shape: string, notes: number) =>
	shape.endsWith('Length') ? Array.from({ length: notes }, (_, at) => `note ${'abc'[at]}`).join('') : shape.endsWith('Computed') ? String(notes) : 'note a';

for (const { shape, csr, ssr, csrEmpty, ssrEmpty } of shapes) {
	test(`CSR ${shape}: opens on the first answer`, async () => {
		await csr();
		await expect.poll(() => text('[data-shown]'), poll).toBe(shown(shape, 1));
	});

	test(`SSR ${shape}: opens on the first answer`, async () => {
		await ssr();
		await expect.poll(() => text('[data-shown]'), poll).toBe(shown(shape, 1));
	});

	test(`CSR ${shape}: open from the first answer, follows the next re-fetch`, async () => {
		await csr();
		await expect.poll(() => text('[data-shown]'), poll).toBe(shown(shape, 1));
		await press('[data-more]');
		await expect.poll(() => text('[data-shown]'), poll).toBe(shown(shape, 2));
	});

	test(`SSR ${shape}: open from the first answer, follows the next re-fetch`, async () => {
		await ssr();
		await expect.poll(() => text('[data-shown]'), poll).toBe(shown(shape, 1));
		await press('[data-more]');
		await expect.poll(() => text('[data-shown]'), poll).toBe(shown(shape, 2));
	});

	test(`CSR ${shape}: stays shut on an empty answer and opens after a re-fetch`, async () => {
		await csrEmpty();
		await expect.poll(() => document.querySelector('[data-loading]'), poll).toBe(null);
		expect(document.querySelector('[data-shown]')).toBe(null);
		await press('[data-more]');
		await expect.poll(() => text('[data-shown]'), poll).toBe(shown(shape, 1));
		await press('[data-more]');
		await expect.poll(() => text('[data-shown]'), poll).toBe(shown(shape, 2));
	});

	test(`SSR ${shape}: stays shut on an empty answer and opens after a re-fetch`, async () => {
		await ssrEmpty();
		expect(document.querySelector('[data-shown]')).toBe(null);
		await press('[data-more]');
		await expect.poll(() => text('[data-shown]'), poll).toBe(shown(shape, 1));
		await press('[data-more]');
		await expect.poll(() => text('[data-shown]'), poll).toBe(shown(shape, 2));
	});
}

async function picksItsOwnNote() {
	await expect.poll(() => text('[data-picked]'), poll).toBe('none');
	await press('[data-open]');
	await expect.poll(() => text('[data-pick]'), poll).toBe('pick note a');
	await press('[data-pick]');
	await expect.poll(() => text('[data-picked]'), poll).toBe('note a:1');
}

test('CSR: a row built when its @if opens later passes its own prop to the parent callback', async () => {
	await render(PickList);
	await picksItsOwnNote();
});

test('SSR: a row built when its @if opens later passes its own prop to the parent callback', async () => {
	await renderSSR(PickList);
	await picksItsOwnNote();
});
