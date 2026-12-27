import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import { answer, requested, resetCalls } from './gate.ts';
import Parcel from './parcel.tsui';
import Scores from './scores.tsui';
import { fakeClock, intervalStarted, press, restoreTab, setTabHidden, textOf, until } from './support.ts';

afterEach(async () => {
	vi.restoreAllMocks();
	vi.useRealTimers();
	restoreTab();
	await cleanup();
});

const score = (home: number, away: number) => ({ value: { home, away } });

// Every tick that finds a load still out or the tab hidden is skipped, so at most one request is out at a time.
async function skipsWhileLoadingOrHidden(before: number) {
	await vi.advanceTimersByTimeAsync(5_000);
	await until(() => requested('scores'), before + 1);
	await vi.advanceTimersByTimeAsync(15_000);
	expect(requested('scores')).toBe(before + 1);
	answer('scores', score(1, 0));
	await until(() => textOf('section p'), 'Home 1, away 0');

	setTabHidden(true);
	await vi.advanceTimersByTimeAsync(20_000);
	expect(requested('scores')).toBe(before + 1);
	setTabHidden(false);
	await vi.advanceTimersByTimeAsync(5_000);
	await until(() => requested('scores'), before + 2);
	answer('scores', score(2, 0));
	await until(() => textOf('section p'), 'Home 2, away 0');
}

test('SSR: the scores poll starts by itself once the resumed page is idle, with no onIdle', async () => {
	resetCalls();
	fakeClock();
	await renderSSR(Scores);
	await intervalStarted(5_000);
	expect(requested('scores')).toBe(0);
	expect(textOf('section p')).toBe('Home 0, away 0');
	await skipsWhileLoadingOrHidden(0);
});

test('CSR: the scores poll skips its ticks until the first load lands', async () => {
	resetCalls();
	fakeClock();
	await render(Scores);
	await until(() => requested('scores'), 1);
	await vi.advanceTimersByTimeAsync(10_000);
	expect(requested('scores')).toBe(1);
	answer('scores');
	await until(() => textOf('section p'), 'Home 0, away 0');
	await skipsWhileLoadingOrHidden(1);
});

test('SSR: a press starts following the parcel, and the poll stops itself once it is delivered', async () => {
	resetCalls();
	fakeClock();
	await renderSSR(Parcel);
	await vi.advanceTimersByTimeAsync(20_000);
	expect(requested('parcel')).toBe(0);

	press('Follow it');
	await until(() => document.querySelector('button')?.hidden, true);
	await vi.advanceTimersByTimeAsync(5_000);
	await until(() => requested('parcel'), 1);
	answer('parcel', { value: { status: 'On the van', delivered: false } });
	await until(() => textOf('section p'), 'On the van');
	await vi.advanceTimersByTimeAsync(5_000);
	await until(() => requested('parcel'), 2);
	answer('parcel', { value: { status: 'Delivered', delivered: true } });
	await until(() => textOf('section p'), 'Delivered');
	await vi.advanceTimersByTimeAsync(30_000);
	expect(requested('parcel')).toBe(2);
	expect(document.querySelector('button')?.hidden).toBe(true);
});
