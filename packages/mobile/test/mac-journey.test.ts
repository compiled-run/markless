import { expect, test } from 'vitest';
import { MAC_STEP_TIMEOUT, macSteps } from '../src/harness/mac-journey.ts';
import { readRung } from '../proofs/ladder.ts';

test('a rung plays on the Mac as its phone steps: the action, then every look the step names', () => {
	expect(macSteps(readRung('08-text-input'))).toEqual([
		{ checks: [{ visible: 'Greeting' }, { visible: 'Hello Sam' }, { field: 'Name', value: 'Sam' }], timeout: MAC_STEP_TIMEOUT },
		{
			do: { type: { field: 'Name', text: 'Ada', append: false } },
			checks: [{ visible: 'Hello Ada' }, { absent: 'Hello Sam' }, { field: 'Name', value: 'Ada' }],
			timeout: MAC_STEP_TIMEOUT,
		},
		{
			do: { tap: 'Use Bo' },
			checks: [{ visible: 'Hello Bo' }, { absent: 'Hello Ada' }, { field: 'Name', value: 'Bo' }],
			timeout: MAC_STEP_TIMEOUT,
		},
	]);
});

test("iOS's own texts, order, disabled controls, a title and a wait each become a look", () => {
	const [launch, waited] = macSteps(
		{
			steps: [
				{
					visible: ['A'],
					visibleOn: { ios: ['On iOS'], android: ['On Android'] },
					offScreen: ['Far'],
					hidden: ['Gone'],
					disabled: ['Send'],
					order: ['A', 'B', 'C'],
					title: 'Inbox',
				},
				{ do: { wait: 40_000 }, visible: ['Later'] },
			],
		},
		{},
	);
	expect(launch!.checks).toEqual([
		{ visible: 'A' },
		{ visible: 'On iOS' },
		{ absent: 'Far' },
		{ absent: 'Gone' },
		{ disabled: 'Send' },
		{ below: 'B', under: 'A' },
		{ below: 'C', under: 'B' },
		{ visible: 'Inbox' },
	]);
	expect(waited).toEqual({ checks: [{ visible: 'Later' }], timeout: 50_000 });
});

test('an app that shows no navigation bar has no title to read', () => {
	expect(macSteps({ steps: [{ visible: ['A'], title: 'Inbox' }] }, { navigationBar: false })[0]!.checks).toEqual([{ visible: 'A' }]);
});

test('an action or look the Mac does not play yet is refused by name, never left out', () => {
	expect(() => macSteps({ steps: [{ visible: ['A'] }, { do: { swipe: 'up' }, visible: ['B'] }] })).toThrow(
		'step 1: the Mac journey does not do swipe yet',
	);
	expect(() => macSteps({ steps: [{ visible: ['A'], prompt: 'camera' }] })).toThrow('step 0: the Mac journey does not check prompt yet');
	expect(() => macSteps({ steps: [{ visible: ['A'] }], permissions: { camera: 'unset' } })).toThrow(/permissions/);
});
