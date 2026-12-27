import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../../src/index.ts';
import { ArmPage } from './arm-page.tsui';
import { Page } from './page.tsui';

// A component's list, filled and emptied, shows its @empty words from the component's own values, not the page's.

afterEach(cleanup);

const none = () => document.querySelector('[data-none]')?.textContent;
const title = () => document.querySelector('[data-none]')?.getAttribute('title');
const click = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();

async function fillAndClear() {
	click('[data-fill]');
	await expect.poll(() => document.querySelectorAll('[data-item]').length).toBe(1);
	await expect.poll(none).toBeUndefined();
	click('[data-clear]');
	await expect.poll(() => document.querySelectorAll('[data-item]').length).toBe(0);
}

async function followsItsOwnState() {
	expect(none()).toBe('Nothing found');
	await fillAndClear();
	await expect.poll(none).toBe('Nothing found');
	expect(title()).toBe('idle');
	click('[data-load]');
	await expect.poll(none).toBe('Loading...');
	expect(title()).toBe('busy');
}

async function followsInsideAnArm() {
	click('[data-open]');
	await expect.poll(none).toBe('Nothing found');
	await fillAndClear();
	await expect.poll(none).toBe('Nothing found');
	click('[data-load]');
	await expect.poll(none).toBe('Loading...');
}

test('CSR: the words are the component own and follow its state', async () => {
	await render(Page);
	await followsItsOwnState();
});

test('SSR: the words are the component own and follow its state', async () => {
	await renderSSR(Page);
	await followsItsOwnState();
});

test('CSR: so are those of a list in a component an @if opens', async () => {
	await render(ArmPage);
	await followsInsideAnArm();
});

test('SSR: so are those of a list in a component an @if opens', async () => {
	await renderSSR(ArmPage);
	await followsInsideAnArm();
});
