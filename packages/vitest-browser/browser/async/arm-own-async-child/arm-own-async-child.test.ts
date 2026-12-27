import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import { labelLog, resetLoads, settleAll, subjectLog, waitingFor } from './api.ts';
import HeldPicker from './held-panel.tsui';
import LabelPicker from './label-panel.tsui';
import SubjectPicker from './subject-panel.tsui';
import OpenSubjectPicker from './subject-picker-open.tsui';

beforeEach(resetLoads);
afterEach(cleanup);

const text = (selector: string) =>
	document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
const click = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
const panel = () =>
	document.querySelector('[data-panel]')
		? (text('[data-name]') ?? text('[data-loading]') ?? text('[data-failed]'))
		: null;

async function settle(id: number, fail = false) {
	await expect.poll(() => waitingFor(id)).toBeGreaterThan(0);
	settleAll(id, fail);
}

async function shows(content: string) {
	await expect.poll(panel).toBe(content);
	expect(document.querySelectorAll('[data-panel]')).toHaveLength(1);
}

async function refreshesSwitchesClosesAndRetries() {
	click('[data-refresh]');
	await settle(1);
	await shows('subject 1 round 1');

	// The @if stays shown, so the panel keeps its own round while the subject changes.
	click('[data-open-two]');
	await settle(2);
	await shows('subject 2 round 1');

	click('[data-close]');
	await expect.poll(panel).toBeNull();

	click('[data-open-one]');
	await shows('Loading');
	await settle(1, true);
	await shows('Failed Retry');
	click('[data-retry]');
	await settle(1);
	await shows('subject 1 round 0');
}

async function opensClosed() {
	expect(panel()).toBeNull();
	click('[data-open-one]');
	await shows('Loading');
	await settle(1);
	await shows('subject 1 round 0');
	await refreshesSwitchesClosesAndRetries();
}

test('CSR: a child with its own async value inside an @if shows each subject, refreshes and retries', async () => {
	await render(SubjectPicker);
	await opensClosed();
});

test('SSR: a child with its own async value inside an @if shows each subject, refreshes and retries', async () => {
	await renderSSR(SubjectPicker);
	await opensClosed();
});

test('CSR: the same @if open from the first render keeps working after close and reopen', async () => {
	await render(OpenSubjectPicker);
	await settle(1);
	await shows('subject 1 round 0');
	await refreshesSwitchesClosesAndRetries();
});

test('SSR: the same @if served open keeps working after close and reopen', async () => {
	await renderSSR(OpenSubjectPicker);
	await shows('subject 1 round 0');
	await refreshesSwitchesClosesAndRetries();
});

// A closed arm's component stops following its props, so closing never runs its computeds with the value that closed it.
test('a closed panel loads nothing: closing and reopening asks for each subject once', async () => {
	await render(SubjectPicker);
	click('[data-open-one]');
	await settle(1);
	await shows('subject 1 round 0');
	click('[data-close]');
	await expect.poll(panel).toBeNull();
	click('[data-open-one]');
	await settle(1);
	await shows('subject 1 round 0');
	expect(subjectLog).toEqual([1, 1]);
});

test('a closed panel derives nothing: its sync computed never sees the value that closed it', async () => {
	await render(LabelPicker);
	click('[data-open-one]');
	await expect.poll(() => text('[data-name]')).toBe('label 1 0');
	click('[data-close]');
	await expect.poll(() => document.querySelector('[data-panel]')).toBeNull();
	// The reopen's pass runs after the closing one, so a derive the close caused has logged by then.
	click('[data-open-one]');
	await expect.poll(() => text('[data-name]')).toBe('label 1 0');
	expect(labelLog).not.toContain(null);
});

// A close that lands after the arm commits but before its values first run: they wait for the pass that removes the arm.
test('closing an @if right after it opens runs nothing with the closing value', async () => {
	await render(HeldPicker);
	// The handler closes the @if once the render that opens it has derived the panel's label.
	click('[data-open-then-close]');
	await expect.poll(() => labelLog.length).toBeGreaterThan(0);
	// The reopen's pass runs after the one the close started, so a feed that close let through has run by then.
	click('[data-open-one]');
	await settle(1);
	await expect.poll(() => text('[data-name]')).toBe('subject 1 round 0');
	expect(subjectLog).toEqual([1]);
});

// An arm open in the first render names the components it holds, so closing it stops their values too.
// renderSSR takes its component literally.
const openPicker = { CSR: () => render(OpenSubjectPicker), SSR: () => renderSSR(OpenSubjectPicker) };
for (const mode of ['CSR', 'SSR'] as const)
	test(`${mode}: an @if open in the first render loads nothing when it closes`, async () => {
		await openPicker[mode]();
		if (mode === 'CSR') await settle(1);
		await shows('subject 1 round 0');
		click('[data-close]');
		await expect.poll(panel).toBeNull();
		click('[data-open-one]');
		await settle(1);
		await shows('subject 1 round 0');
		expect(subjectLog).toEqual(mode === 'CSR' ? [1, 1] : [1]);
	});

