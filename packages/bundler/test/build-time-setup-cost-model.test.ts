import { expect, test } from 'vitest';
import { storingSetupPays } from '../src/build-time-setup/cost-model.ts';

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

test('a call that reads no app file is declined however long it runs: its work has no price yet', () => {
	expect(storingSetupPays({ resultGzipBytes: 1_950_000, inputGzipBytes: 0 }).store).toBe(false);
	expect(storingSetupPays({ resultGzipBytes: 20, inputGzipBytes: 0 }).store).toBe(false);
});
