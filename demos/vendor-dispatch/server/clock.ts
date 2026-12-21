export type Clock = { now(): Date };

export type TestClock = Clock & { advance(days: number): void };

const dayInMilliseconds = 24 * 60 * 60 * 1000;

export const systemClock: Clock = {
	now: () => new Date(),
};

export function testClock(start = new Date('2026-01-05T09:00:00Z')): TestClock {
	let current = start.getTime();
	return {
		now: () => new Date(current),
		advance(days) {
			current += days * dayInMilliseconds;
		},
	};
}

export function daysFrom(clock: Clock, days: number): Date {
	return new Date(clock.now().getTime() + days * dayInMilliseconds);
}
