import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import LoudPage from './loud-page.tsui';
import OneFilePage from './one-file-page.tsui';
import Page from './page.tsui';

// A component passes a callback to a child two @ifs deep: the press runs it.

afterEach(cleanup);

const text = (selector: string) => document.querySelector(selector)?.textContent;
const click = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();

async function pressDone() {
	click('[data-open]');
	await expect.poll(() => text('[data-done]')).toBe('done');
	click('[data-done]');
	await expect.poll(() => text('[data-state]')).toBe('closed');
	click('[data-member]');
	await expect.poll(() => text('[data-who]')).toBe('member');
	click('[data-open]');
	await expect.poll(() => text('[data-state]')).toBe('open');
	click('[data-member]');
	await expect.poll(() => text('[data-done]')).toBe('done');
	click('[data-done]');
	await expect.poll(() => text('[data-state]')).toBe('closed');
}

test('CSR: the press runs the callback', async () => {
	await render(Page);
	await pressDone();
});

test('SSR: the press runs the callback', async () => {
	await renderSSR(Page);
	await pressDone();
});

// Each arm places the child with its own callback and value, and the page places the component twice.
async function pressBothPlacements(place: string) {
	const label = () => document.querySelector(`${place} [data-done]`)?.getAttribute('data-label');
	const shown = () => text(`${place} [data-state]`);
	click(`${place} [data-open]`);
	await expect.poll(label).toBe('open');
	click(`${place} [data-done]`);
	await expect.poll(shown).toBe('closed');
	await expect.poll(label).toBe('closed');
	click(`${place} [data-member]`);
	await expect.poll(() => document.querySelector(`${place} [data-who] [data-done]`)).not.toBeNull();
	click(`${place} [data-done]`);
	await expect.poll(shown).toBe('member done');
	await expect.poll(label).toBe('member done');
	click(`${place} [data-member]`);
	await expect.poll(() => document.querySelector(`${place} [data-who]`)).toBeNull();
	click(`${place} [data-done]`);
	await expect.poll(shown).toBe('closed');
}

async function pressEachPlace() {
	await pressBothPlacements('section');
	expect(text('aside [data-state]')).toBe('gone');
	await pressBothPlacements('aside');
	expect(text('section [data-state]')).toBe('closed');
}

// The child's own computed value makes the inner @if draw its content by running the child.
async function pressLoud() {
	const label = () => document.querySelector('[data-done]')?.getAttribute('data-label');
	click('[data-open]');
	await expect.poll(label).toBe('OPEN');
	click('[data-done]');
	await expect.poll(label).toBe('CLOSED');
	click('[data-member]');
	await expect.poll(() => text('[data-who]')).toBe('member');
	click('[data-open]');
	await expect.poll(() => text('[data-state]')).toBe('open');
	click('[data-member]');
	await expect.poll(label).toBe('OPEN');
	click('[data-done]');
	await expect.poll(() => text('[data-state]')).toBe('closed');
	await expect.poll(label).toBe('CLOSED');
}

test('SSR: the press runs the callback of a child with a computed value', async () => {
	await renderSSR(LoudPage);
	await pressLoud();
});

test('CSR: the press runs the callback of a child with a computed value', async () => {
	await render(LoudPage);
	await pressLoud();
});

test('SSR: the press runs the callback when page, component and child share a file', async () => {
	await renderSSR(OneFilePage);
	await pressEachPlace();
});

test('CSR: the press runs the callback when page, component and child share a file', async () => {
	await render(OneFilePage);
	await pressEachPlace();
});
