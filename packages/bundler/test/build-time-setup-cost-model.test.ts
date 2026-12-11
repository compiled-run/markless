import { expect, test } from 'vitest';
import { storingSetupPays } from '../src/build-time-setup/cost-model.ts';

// Figures measured on 10 December: a chart's counts from a 15.9 MB table, a search index from 6.8 MB of notes, and a
// 3D app's prepared land from 6.1 MB of height maps, whose dressing step alone takes 3.4 s and yields 2 MB.

test('a result smaller than the files it replaces is stored, and wins at every network speed', () => {
	const chart = storingSetupPays({
		resultGzipBytes: 1_068,
		inputGzipBytes: 5_616_524,
		inputFiles: 1,
		computeMs: 226,
		decodeMs: 5,
		carried: 'file',
	});
	expect(chart).toMatchObject({ store: true, breakEvenMbps: 0 });
	const search = storingSetupPays({
		resultGzipBytes: 120_018,
		inputGzipBytes: 1_481_343,
		inputFiles: 1,
		computeMs: 146,
		decodeMs: 14,
		carried: 'file',
	});
	expect(search).toMatchObject({ store: true, breakEvenMbps: 0 });
});

test('a result far larger than its inputs is declined, with the speed it would need', () => {
	const land = storingSetupPays({
		resultGzipBytes: 43_840_936,
		inputGzipBytes: 6_105_256,
		inputFiles: 2,
		computeMs: 5_832,
		decodeMs: 190,
		carried: 'file',
	});
	expect(land).toMatchObject({ store: false, breakEvenMbps: 13.4 });
});

test('one part of the same work with a small result is chosen on its own', () => {
	const dressing = storingSetupPays({
		resultGzipBytes: 1_950_000,
		inputGzipBytes: 0,
		inputFiles: 0,
		computeMs: 3_423,
		decodeMs: 20,
		carried: 'file',
	});
	expect(dressing.store).toBe(true);
});

test('a cheap call is not worth storing, in a file or inline', () => {
	expect(
		storingSetupPays({
			resultGzipBytes: 400_000,
			inputGzipBytes: 10_000,
			inputFiles: 1,
			computeMs: 20,
			decodeMs: 2,
			carried: 'file',
		}).store,
	).toBe(false);
	expect(
		storingSetupPays({
			resultGzipBytes: 900,
			inputGzipBytes: 0,
			inputFiles: 0,
			computeMs: 0.2,
			decodeMs: 0.05,
			carried: 'inline',
		}).store,
	).toBe(false);
});
