import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { cleanup, render, renderSSR } from '../../../../src/index.ts';
import FieldRow from './field-row.tsui';
import CoalesceRow from './coalesce-row.tsui';
import BracketRow from './bracket-row.tsui';
import OptionalIndexRow from './optional-index-row.tsui';
import BranchRow from './branch-row.tsui';
import GroupRows from './group-rows.tsui';
import HandlerRow from './handler-row.tsui';

// A keyed list in an @if inside another @if follows its state after the inner @if opens late, whatever its rows read.
afterEach(cleanup);

const poll = { timeout: 2_000 };
const rows = () => Array.from(document.querySelectorAll('[data-list] [data-row]'), (row) => row.textContent?.trim());
const bold = () => Array.from(document.querySelectorAll('[data-list] [data-row] b'), (row) => row.textContent?.trim());
const press = (name: string) => userEvent.click(document.querySelector<HTMLElement>(`[data-${name}]`)!);

async function rowsFollowTheList() {
	expect(rows()).toEqual([]);
	await press('open');
	await expect.poll(rows, poll).toEqual(['A', 'B']);
	await press('add');
	await expect.poll(rows, poll).toEqual(['A', 'B', 'C']);
	await press('rename');
	await expect.poll(rows, poll).toEqual(['A', 'Bee', 'C']);
	await press('reorder');
	await expect.poll(rows, poll).toEqual(['C', 'Bee', 'A']);
	await press('remove');
	await expect.poll(rows, poll).toEqual(['C', 'Bee']);
	await press('shown');
	await expect.poll(rows, poll).toEqual([]);
	await press('add-later');
	await press('shown');
	await expect.poll(rows, poll).toEqual(['C', 'Bee', 'D']);
	await press('reorder');
	await expect.poll(rows, poll).toEqual(['D', 'Bee', 'C']);
}

test('CSR: rows reading a field follow the list', async () => {
	await render(FieldRow);
	await rowsFollowTheList();
});
test('SSR: rows reading a field follow the list', async () => {
	await renderSSR(FieldRow);
	await rowsFollowTheList();
});
test('CSR: rows reading a field ?? a fallback follow the list', async () => {
	await render(CoalesceRow);
	await rowsFollowTheList();
});
test('SSR: rows reading a field ?? a fallback follow the list', async () => {
	await renderSSR(CoalesceRow);
	await rowsFollowTheList();
});
test('CSR: rows reading row["field"] ?? a fallback follow the list', async () => {
	await render(BracketRow);
	await rowsFollowTheList();
});
test('SSR: rows reading row["field"] ?? a fallback follow the list', async () => {
	await renderSSR(BracketRow);
	await rowsFollowTheList();
});
test('CSR: rows reading row.list?.[0] ?? a fallback follow the list', async () => {
	await render(OptionalIndexRow);
	await rowsFollowTheList();
});
test('SSR: rows reading row.list?.[0] ?? a fallback follow the list', async () => {
	await renderSSR(OptionalIndexRow);
	await rowsFollowTheList();
});
test('CSR: rows reading an @if picking markup by a field follow the list', async () => {
	await render(BranchRow);
	await rowsFollowTheList();
});
test('SSR: rows reading an @if picking markup by a field follow the list', async () => {
	await renderSSR(BranchRow);
	await rowsFollowTheList();
});
test('CSR: rows reading a nested @for of grouped rows follow the list', async () => {
	await render(GroupRows);
	await rowsFollowTheList();
});
test('SSR: rows reading a nested @for of grouped rows follow the list', async () => {
	await renderSSR(GroupRows);
	await rowsFollowTheList();
});

async function rowMarkupFollowsItsField() {
	await press('open');
	await expect.poll(bold, poll).toEqual(['B']);
	await press('add');
	await expect.poll(rows, poll).toEqual(['A', 'B', 'C']);
	await press('rename');
	await expect.poll(rows, poll).toEqual(['A', 'Bee', 'C']);
	expect(bold()).toEqual([]);
}

test('CSR: a row @if switches its markup when its field changes', async () => {
	await render(BranchRow);
	await rowMarkupFollowsItsField();
});
test('SSR: a row @if switches its markup when its field changes', async () => {
	await renderSSR(BranchRow);
	await rowMarkupFollowsItsField();
});

const picked = () => document.querySelector('[data-picked]')?.textContent ?? null;

async function addedRowTakesItsPress() {
	await press('open');
	await press('add');
	await expect.poll(rows, poll).toEqual(['A', 'B', 'C']);
	await userEvent.click(document.querySelector<HTMLElement>('[data-pick="c"]')!);
	await expect.poll(picked, poll).toBe('c');
	await press('reorder');
	await expect.poll(rows, poll).toEqual(['C', 'B', 'A']);
	await userEvent.click(document.querySelector<HTMLElement>('[data-pick="a"]')!);
	await expect.poll(picked, poll).toBe('a');
}

test('CSR: a row added while the arm is shown runs its own handler', async () => {
	await render(HandlerRow);
	await addedRowTakesItsPress();
});
test('SSR: a row added while the arm is shown runs its own handler', async () => {
	await renderSSR(HandlerRow);
	await addedRowTakesItsPress();
});
