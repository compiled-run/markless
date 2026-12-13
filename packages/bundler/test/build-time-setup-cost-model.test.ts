import { expect, test } from 'vitest';
import {
	FASTEST_NS_PER_WORK_UNIT,
	SETUP_WORK_MIN,
	storingReadyPays,
	storingSetupPays,
	workNeeded,
} from '../src/build-time-setup/cost-model.ts';

// Figures measured on 10 December: a chart's counts from a 15.9 MB table, a search index from 6.8 MB of notes, and a
// 3D app's prepared land from 6.1 MB of height maps, whose dressing step alone takes 3.4 s and yields 2 MB.

test('a result smaller than the app files it reads is stored', () => {
	expect(storingSetupPays({ resultGzipBytes: 1_068, inputGzipBytes: 5_616_524 }).store).toBe(true);
	expect(storingSetupPays({ resultGzipBytes: 120_018, inputGzipBytes: 1_481_343 }).store).toBe(true);
});

test('a result as large as or larger than the files it reads is declined', () => {
	expect(storingSetupPays({ resultGzipBytes: 43_840_936, inputGzipBytes: 6_105_256 }).store).toBe(false);
	expect(storingSetupPays({ resultGzipBytes: 10_000, inputGzipBytes: 10_000 }).store).toBe(false);
});

// Counts and gzip sizes measured on 11 December with the build's own counted runs: a benchmark app's table of
// records, a 3D app's settled washing line and that app's dressing step (spec 16, Cost).
const bench = { resultGzipBytes: 5_088, inputGzipBytes: 0, work: 2_203 };
const washLine = { resultGzipBytes: 21_352, inputGzipBytes: 0, work: 89_824_447 };
const dressing = { resultGzipBytes: 1_948_418, inputGzipBytes: 0, work: 1_018_583_263 };

test('a call that reads no app file is stored when its counted work is large for its result', () => {
	expect(storingSetupPays(washLine)).toMatchObject({ store: true, pays: 'work' });
	expect(storingSetupPays(dressing)).toMatchObject({ store: true, pays: 'work' });
});

test('a call that does little work, or too little for the bytes its result adds, is declined', () => {
	expect(storingSetupPays(bench).store).toBe(false);
	expect(storingSetupPays({ resultGzipBytes: 20, inputGzipBytes: 0, work: 1_999_999 }).store).toBe(false);
	expect(storingSetupPays({ resultGzipBytes: 100_000, inputGzipBytes: 0, work: 29_999_999 }).store).toBe(
		false,
	);
	expect(storingSetupPays({ resultGzipBytes: 100_000, inputGzipBytes: 0, work: 30_000_000 }).store).toBe(true);
});

test('work that was not counted never pays', () => {
	expect(storingSetupPays({ resultGzipBytes: 20, inputGzipBytes: 0 }).store).toBe(false);
});

test('the threshold sits hundreds of times away from both measured anchors', () => {
	expect(workNeeded(bench.resultGzipBytes) / bench.work).toBeGreaterThan(900);
	expect(dressing.work / SETUP_WORK_MIN).toBeGreaterThan(500);
});

// A result too big to pay at the slowest link can still pay on a fast one. The land's work here is estimated from its
// measured 4.2 s at 3.3 ns a unit, not counted.
test('a fetchable result whose work is large but does not pay at the slowest link is stored and left computable', () => {
	const land = { resultGzipBytes: 43_840_936, inputGzipBytes: 6_105_256, work: 1_270_000_000, fetchable: true };
	const decision = storingSetupPays(land);
	expect(decision).toMatchObject({ store: true, pays: 'link', computeMs: 3429 });
	const megabitsPerSecond = (decision.fetchAboveBytesPerMs! * 8) / 1000;
	expect(megabitsPerSecond).toBeGreaterThan(80);
	expect(megabitsPerSecond).toBeLessThan(100);
});

test('the link threshold is the extra bytes over the work timed at the fastest machine measured', () => {
	const decision = storingSetupPays({ resultGzipBytes: 3_000_000, inputGzipBytes: 1_000_000, work: 100_000_000, fetchable: true });
	const computeMs = (100_000_000 * FASTEST_NS_PER_WORK_UNIT) / 1e6;
	expect(decision.fetchAboveBytesPerMs).toBe(Math.ceil(2_000_000 / computeMs));
});

test('a link choice needs a fetchable result and counted work at the floor', () => {
	const big = { resultGzipBytes: 43_840_936, inputGzipBytes: 6_105_256, work: 1_270_000_000 };
	expect(storingSetupPays(big).store).toBe(false);
	expect(storingSetupPays({ ...big, work: SETUP_WORK_MIN - 1, fetchable: true }).store).toBe(false);
	expect(storingSetupPays({ ...big, work: undefined, fetchable: true }).store).toBe(false);
});

test('a result that already pays at the slowest link is stored outright, never left to a link choice', () => {
	expect(storingSetupPays({ ...dressing, fetchable: true }).pays).toBe('work');
	expect(storingSetupPays({ resultGzipBytes: 1_068, inputGzipBytes: 5_616_524, fetchable: true }).pays).toBe('bytes');
});

test("a sync result over the inline limit is read when ready only where its file beats the work and fits in the earlier call's wait", () => {
	// The 3D app's dressing (13 December): 146,571,067 units, a 2,106,808 B value packed to 1,677,904 B, after a land
	// that waits on about 6.1 MB of height maps.
	const dressing = { resultGzipBytes: 1_677_904, resultBytes: 2_106_808, inputGzipBytes: 0, work: 146_571_067 };
	const priced = storingReadyPays({ ...dressing, aheadBytes: 6_100_000 });
	expect(priced).toMatchObject({ store: true, pays: 'ready', computeMs: 396, decodeMs: 7, fetchAboveBytesPerMs: 4_317 });
	expect(priced.fetchBelowBytesPerMs).toBe(631_728);
	// With no head start bigger than the file, it could never arrive in time.
	expect(storingReadyPays({ ...dressing, aheadBytes: 1_600_000 }).store).toBe(false);
	expect(storingReadyPays({ ...dressing, work: SETUP_WORK_MIN - 1, aheadBytes: 6_100_000 }).store).toBe(false);
});
