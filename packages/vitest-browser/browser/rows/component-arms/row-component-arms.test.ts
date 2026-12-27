import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import DirectPage from './direct-page.tsui';
import RowComponentArmsPage from './page.tsui';

// Rows of a component whose child draws a list inside an @if/@else arm, over a refreshed @try value:
// a row rebuilt because its item changed, a row added after load, and an arm flipped in a built row.

let pageErrors: string[] = [];
const onError = (event: ErrorEvent) => pageErrors.push(String(event.error ?? event.message));
const onRejection = (event: PromiseRejectionEvent) => pageErrors.push(String(event.reason));
beforeEach(() => {
	pageErrors = [];
	window.addEventListener('error', onError);
	window.addEventListener('unhandledrejection', onRejection);
});
afterEach(() => {
	window.removeEventListener('error', onError);
	window.removeEventListener('unhandledrejection', onRejection);
	cleanup();
});

// Per row: its title, which arm shows (plain or confirm), and the hidden fields that arm's list drew.
const rows = () =>
	[...document.querySelectorAll('[data-rows] > li')].map((row) => {
		const arm = row.querySelector('[data-confirm]') ? 'confirm' : row.querySelector('[data-plain]') ? 'plain' : 'none';
		const fields = [...row.querySelectorAll<HTMLInputElement>('input[type="hidden"]')].map((input) => `${input.name}=${input.value}`);
		return `${row.querySelector('[data-title]')?.textContent} ${arm} ${fields.join('&')}`;
	});
const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();

async function rowsFollow() {
	await expect.poll(rows).toEqual(['job 1 plain id=1', 'job 2 v0 plain id=2&step=step-0', 'job 3 confirm id=3']);
	press('[data-rename]');
	await expect
		.poll(rows)
		.toEqual(['job 1 plain id=1', 'job 2 v1 plain id=2&step=step-1', 'job 3 confirm id=3', 'job 4 plain id=4']);
	press('[data-rename]');
	await expect
		.poll(rows)
		.toEqual(['job 1 plain id=1', 'job 2 v2 plain id=2&step=step-2', 'job 3 confirm id=3', 'job 4 plain id=4']);
	press('[data-warn]');
	await expect
		.poll(rows)
		.toEqual(['job 1 confirm id=1', 'job 2 v2 plain id=2&step=step-2', 'job 3 confirm id=3', 'job 4 plain id=4']);
	press('[data-warn]');
	await expect
		.poll(rows)
		.toEqual(['job 1 plain id=1', 'job 2 v2 plain id=2&step=step-2', 'job 3 confirm id=3', 'job 4 plain id=4']);
	press('[data-rename]');
	await expect
		.poll(rows)
		.toEqual(['job 1 plain id=1', 'job 2 v3 plain id=2&step=step-3', 'job 3 confirm id=3', 'job 4 plain id=4']);
	expect(pageErrors).toEqual([]);
}

const values = () => [...document.querySelectorAll<HTMLInputElement>('input[type="hidden"]')].map((input) => input.value).join(',');

async function directListFollows() {
	await expect.poll(values).toBe('a0');
	press('[data-bump]');
	await expect.poll(values).toBe('a1');
	press('[data-bump]');
	await expect.poll(values).toBe('a2');
	expect(pageErrors).toEqual([]);
}

test('CSR: a component drawing a list in an @if arm inside a @try draws each row once', async () => {
	await render(DirectPage);
	await directListFollows();
});

test('SSR: a component drawing a list in an @if arm inside a @try follows its value after resume', async () => {
	await renderSSR(DirectPage);
	await directListFollows();
});

test('CSR: a row component whose child draws a list in an @if arm follows a refreshed @try value', async () => {
	await render(RowComponentArmsPage);
	await rowsFollow();
});

test('SSR: a row component whose child draws a list in an @if arm follows a refreshed @try value after resume', async () => {
	await renderSSR(RowComponentArmsPage);
	await rowsFollow();
});
