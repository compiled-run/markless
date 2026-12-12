import { expect, test } from 'vitest';
import {
	SETUP_WORK_MIN,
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
