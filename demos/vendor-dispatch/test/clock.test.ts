import { expect, test } from 'vitest';
import { systemClock, testClock } from '../server/clock.ts';

test('the system clock reads the real time', () => {
	const before = Date.now();
	const now = systemClock.now().getTime();
	expect(now).toBeGreaterThanOrEqual(before);
	expect(now).toBeLessThanOrEqual(Date.now());
});

test('a test clock stands still until it is advanced', () => {
	const clock = testClock(new Date('2026-03-01T12:00:00Z'));
	expect(clock.now().toISOString()).toBe('2026-03-01T12:00:00.000Z');
	expect(clock.now().toISOString()).toBe('2026-03-01T12:00:00.000Z');
	clock.advance(3);
	expect(clock.now().toISOString()).toBe('2026-03-04T12:00:00.000Z');
	clock.advance(0.5);
	expect(clock.now().toISOString()).toBe('2026-03-05T00:00:00.000Z');
});

test('each read returns a new Date, so a caller cannot move the clock', () => {
	const clock = testClock();
	clock.now().setFullYear(2000);
	expect(clock.now().getFullYear()).toBe(2026);
});
