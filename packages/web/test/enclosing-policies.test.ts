import { expect, test } from 'vitest';
import type { ProtocolSyncPolicy } from '@markless/serializer/protocol';
import { throughPolicies } from '../src/enclosing-policies.ts';
import { runSyncPolicyActions } from '../src/inline/sync-policy-core.ts';
import { createSyncPolicyTable, withEventHostMarks } from '../src/render-to-string.ts';

const always = (...actions: Array<'preventDefault' | 'stopPropagation'>): ProtocolSyncPolicy => ({
	when: { type: 'constant-truthy', value: true },
	actions,
});
const when = (
	graphNodeId: string,
	...actions: Array<'preventDefault' | 'stopPropagation'>
): ProtocolSyncPolicy => ({
	when: { type: 'graph-truthy', graphNodeId },
	actions,
});
const inPlace: ProtocolSyncPolicy = {
	when: { type: 'submits-in-place' },
	actions: ['preventDefault'],
};

const run = (policy: ProtocolSyncPolicy | undefined, state: Record<string, boolean>) => {
	const done = new Set<string>();
	if (policy)
		runSyncPolicyActions(
			policy,
			{ read: (id) => state[id] },
			{
				preventDefault: () => void done.add('prevent'),
				stopPropagation: () => void done.add('stop'),
			},
		);
	return done;
};

const policies = [
	undefined,
	always('preventDefault'),
	always('stopPropagation'),
	always('preventDefault', 'stopPropagation'),
	when('a', 'preventDefault'),
	when('a', 'stopPropagation'),
	when('b', 'preventDefault'),
	when('b', 'preventDefault', 'stopPropagation'),
	{ branches: [when('a', 'preventDefault'), when('b', 'stopPropagation')] } as ProtocolSyncPolicy,
];

test('a combined policy does what each host would do in turn, up to the one that stops the event', () => {
	for (const inner of policies)
		for (const middle of policies)
			for (const outer of policies)
				for (const state of [{}, { a: true }, { b: true }, { a: true, b: true }]) {
					const expected = new Set<string>();
					for (const policy of [inner, middle, outer]) {
						if (expected.has('stop')) break;
						for (const action of run(policy, state)) expected.add(action);
					}
					const combined = throughPolicies(inner, throughPolicies(middle, outer));
					expect(
						run(combined, state),
						JSON.stringify([inner, middle, outer, state]),
					).toEqual(expected);
				}
});

test("an in-place form's own check is never combined", () => {
	expect(throughPolicies(inPlace, always('preventDefault'))).toBe(inPlace);
	expect(throughPolicies(always('stopPropagation'), inPlace)).toEqual(always('stopPropagation'));
	expect(throughPolicies(undefined, inPlace)).toBeUndefined();
});

type Served = Parameters<typeof withEventHostMarks>[0];
function marksOf(
	html: string,
	events: ReadonlyArray<
		readonly [index: number, name: string, policy?: ProtocolSyncPolicy, router?: true]
	>,
) {
	const table = createSyncPolicyTable();
	const view = {
		locators: events.map(([index], at) => ({
			hostNodeId: `h${at}`,
			strategy: 'dom-order',
			index,
		})),
		events: events.map(([, eventName, syncPolicy, router], at) => ({
			hostNodeId: `h${at}`,
			eventName,
			symbolIds: ['s'],
			...(syncPolicy ? { syncPolicy } : {}),
			...(router ? { action: { kind: 'router-link' } } : {}),
		})),
		asyncBoundaries: [],
	} as unknown as Served;
	const served = withEventHostMarks(view, html, table);
	return {
		marks: [...served.matchAll(/m:on="([^"]*)"/g)].map((match) => match[1]),
		table: table.policies,
	};
}

test('a host inside one that cancels says so in its own entry, through every level', () => {
	const html = '<a><b><i></i></b></a>';
	expect(
		marksOf(html, [
			[1, 'click', always('preventDefault')],
			[3, 'click'],
		]).marks,
	).toEqual(['click:0!p', 'click:1!p']);
	expect(
		marksOf(html, [
			[1, 'click', when('a', 'preventDefault')],
			[2, 'click'],
			[3, 'click'],
		]),
	).toEqual({
		marks: ['click:0!0', 'click:1!0', 'click:2!0'],
		table: [when('a', 'preventDefault')],
	});
});

test('nothing is added where no host around it cancels that event', () => {
	const html = '<a><b><i></i></b></a>';
	for (const events of [
		// An outer dialog that refuses Escape says nothing about the one inside it.
		[
			[1, 'cancel', always('preventDefault')],
			[3, 'cancel'],
		],
		[
			[1, 'click'],
			[3, 'click'],
		],
		[
			[1, 'keydown', always('preventDefault')],
			[3, 'click'],
		],
		[
			[1, 'click'],
			[3, 'click', always('preventDefault')],
		],
		[
			[1, 'click', always('preventDefault')],
			[3, 'click', always('stopPropagation')],
		],
	] as const)
		expect(marksOf(html, events)).toEqual({
			marks: events.map(
				([, name, policy], at) =>
					`${name}:${at}${policy ? (policy.actions[0] === 'preventDefault' ? '!p' : '!s') : ''}`,
			),
			table: [],
		});
	expect(
		marksOf('<a></a><b></b>', [
			[1, 'click', always('preventDefault')],
			[2, 'click'],
		]).marks,
	).toEqual(['click:0!p', 'click:1']);
});
