export type Clock = { now(): Date };

export type TestClock = Clock & { advance(days: number): void };

export const systemClock: Clock = {
	now: () => new Date(),
};

const dayInMilliseconds = 24 * 60 * 60 * 1000;

export function testClock(start = new Date('2026-01-05T09:00:00Z')): TestClock {
	let current = start.getTime();
	return {
		now: () => new Date(current),
		advance(days) {
			current += days * dayInMilliseconds;
		},
	};
}
