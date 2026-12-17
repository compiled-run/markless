import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { startTimer } from './fixtures/own-timer-app/server/timer.ts';

// The app-owned timer module on its own: it sleeps until the earliest waiting task and runs nothing it was not asked to.

beforeEach(() => {
	vi.useFakeTimers({ now: 1_000_000 });
});
afterEach(() => {
	vi.useRealTimers();
});

test('it runs once at start, then sleeps until the time the run returned', async () => {
	const run = vi
		.fn<() => Promise<number | null>>()
		.mockResolvedValueOnce(1_005_000)
		.mockResolvedValue(null);
	startTimer(run);
	await vi.advanceTimersByTimeAsync(0);
	expect(run).toHaveBeenCalledTimes(1);
	await vi.advanceTimersByTimeAsync(4_999);
	expect(run).toHaveBeenCalledTimes(1);
	await vi.advanceTimersByTimeAsync(1);
	expect(run).toHaveBeenCalledTimes(2);
	await vi.advanceTimersByTimeAsync(60_000);
	expect(run).toHaveBeenCalledTimes(2);
});

test('checks asked for while one runs share one more run', async () => {
	let finish: (next: null) => void = () => {};
	const run = vi.fn(() => new Promise<number | null>((done) => (finish = done)));
	const timer = startTimer(run);
	await vi.advanceTimersByTimeAsync(0);
	void timer.check();
	void timer.check();
	void timer.check();
	finish(null);
	await vi.advanceTimersByTimeAsync(0);
	expect(run).toHaveBeenCalledTimes(2);
	finish(null);
	await vi.advanceTimersByTimeAsync(0);
	expect(run).toHaveBeenCalledTimes(2);
});

test('a task that came ready during a run runs at once', async () => {
	const run = vi
		.fn<() => Promise<number | null>>()
		.mockResolvedValueOnce(999_000)
		.mockResolvedValue(null);
	startTimer(run);
	await vi.advanceTimersByTimeAsync(0);
	expect(run).toHaveBeenCalledTimes(2);
});

test('a task still ready after the run that followed is held elsewhere: looked at again in a second, not at once', async () => {
	const run = vi.fn<() => Promise<number | null>>().mockResolvedValue(999_000);
	startTimer(run);
	await vi.advanceTimersByTimeAsync(999);
	expect(run).toHaveBeenCalledTimes(2);
	await vi.advanceTimersByTimeAsync(1);
	expect(run).toHaveBeenCalledTimes(3);
});

test('a failed run is reported and tried again in a second', async () => {
	const onError = vi.fn();
	const run = vi
		.fn<() => Promise<number | null>>()
		.mockRejectedValueOnce(new Error('down'))
		.mockResolvedValue(null);
	startTimer(run, onError);
	await vi.advanceTimersByTimeAsync(0);
	expect(onError).toHaveBeenCalledWith(new Error('down'));
	await vi.advanceTimersByTimeAsync(1_000);
	expect(run).toHaveBeenCalledTimes(2);
});

test('a time further away than a Node timer can wait is reached in steps, never early', async () => {
	const far = 1_000_000 + 40 * 24 * 60 * 60 * 1_000;
	const run = vi.fn<() => Promise<number | null>>().mockResolvedValue(far);
	startTimer(run);
	await vi.advanceTimersByTimeAsync(2 ** 31 - 1);
	expect(run).toHaveBeenCalledTimes(2);
	expect(Date.now()).toBeLessThan(far);
});

test('stop clears the timer', async () => {
	const run = vi.fn<() => Promise<number | null>>().mockResolvedValue(1_001_000);
	const timer = startTimer(run);
	await vi.advanceTimersByTimeAsync(0);
	timer.stop();
	await vi.advanceTimersByTimeAsync(10_000);
	expect(run).toHaveBeenCalledTimes(1);
});
