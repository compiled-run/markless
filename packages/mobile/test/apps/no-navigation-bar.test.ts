import { describe, expect, it } from 'vitest';
import { flowSteps, readsTestLabels, type LadderRung } from '../../proofs/ladder.ts';
import { readProofExpected } from '../../src/harness/checks/expected.ts';

const rung = (steps: unknown[]): LadderRung =>
	readProofExpected({ rung: 'X1', name: 'x', steps }, 'expected.json');

describe('an app with no navigation bar', () => {
	const titled = rung([
		{ visible: ['Notes'], title: 'All notes' },
		{ do: { back: 'gesture' }, visible: ['Notes'], title: 'Notes' },
	]);

	it('checks the title bar on the phones only when the app has one', () => {
		const asserts = (steps: unknown[][]) =>
			steps.flat().filter((command) => JSON.stringify(command) === JSON.stringify({ assertVisible: 'All notes' }));
		expect(asserts(flowSteps(titled))).toHaveLength(1);
		expect(asserts(flowSteps(titled, { navigationBar: false }))).toHaveLength(0);
	});

	it('has no Back button for a step to press', () => {
		const pressed = rung([{ visible: ['Notes'] }, { do: { back: 'button' }, visible: ['Notes'] }]);
		expect(() => flowSteps(pressed, { navigationBar: false })).toThrow('no Back button');
	});
});

describe("the shell's test labels", () => {
	it('show only in a build whose steps read them', () => {
		expect(readsTestLabels(rung([{ visible: ['Shop'] }]))).toBe(false);
		expect(readsTestLabels(rung([{ visible: ['Shop'], calls: [] }]))).toBe(true);
		expect(readsTestLabels(rung([{ visible: ['Shop'], engineStarts: 0 }]))).toBe(true);
	});
});
