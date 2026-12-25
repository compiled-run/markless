import { expect, test } from 'vitest';
import { reportedDecision } from '../src/build-time-setup/plugin.ts';
import type { SetupReason } from '../src/build-time-setup/policy.ts';

const proven = (count: number): SetupReason[] =>
	Array.from({ length: count }, (_, index) => ({ basis: 'proven', text: `reason ${index}` }));
const checked: SetupReason = { basis: 'checked', text: 'the run failed' };
const report = (reasons: readonly SetupReason[]) =>
	reportedDecision({ call: 'store()', chosen: false, reasons }, 'page.tsrx', 7);

test('a call that reaches a whole library lists its first reasons and counts the rest', () => {
	const reported = report([...proven(36_843), checked]);
	expect(reported.reasons).toEqual([...proven(20), checked]);
	expect(reported.reasonsLeftOut).toBe(36_823);
	expect(JSON.stringify(reported).length).toBeLessThan(2_000);
});

test('a call with few reasons lists all of them and counts none', () => {
	expect(report([...proven(20), checked])).toEqual({
		call: 'store()',
		chosen: false,
		reasons: [...proven(20), checked],
		file: 'page.tsrx',
		start: 7,
	});
});
