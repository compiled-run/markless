import type { RuntimeGraph } from '@markless/runtime';
import { expect, test } from 'vitest';
import { marklessInstanceScopedGraph } from '../src/fns/instance-scope.ts';
import { marklessPlacedBranchArm } from '../src/fns/placed-branch.ts';

const page = { read: () => undefined } as unknown as RuntimeGraph;

const arm = (records: object) => ({
	html: '',
	armRecords: { locators: [], events: [], domUpdates: [], behaviors: [], elementHandles: [], ...records },
});

test('a handler passing a callback on goes by its path, in the row it was rendered in', () => {
	const rendered = arm({
		events: [
			{ hostNodeId: 'c0:h0', eventName: 'click', symbolIds: ['bound:a:0', 'symbol:1'] },
			{ hostNodeId: 'r:x:c0:h0', eventName: 'click', symbolIds: ['bound:a:0'] },
			// An edge and the slot it projects into are one host segment.
			{ hostNodeId: 'c1:r:x:c0:h0', eventName: 'click', symbolIds: ['bound:b:0'] },
		],
	});
	const { armRecords } = marklessPlacedBranchArm(rendered as never, page, {
		'bound:a:0': ['c3:', 'symbol:0'],
		'bound:b:0': ['c0:p2:c3:', 'symbol:0'],
	});
	expect((armRecords as { events: Array<{ symbolIds: string[] }> }).events.map((event) => event.symbolIds)).toEqual([
		['c3:symbol:0', 'symbol:1'],
		['r:x:c3:symbol:0'],
		['c0:p2:r:x:c3:symbol:0'],
	]);
});

test("an @if nested in the arm takes the flip's prop routes; one of a component in it keeps its own", () => {
	const composedGraphProps = [{ name: 'deep', graphNodeId: 'state:deep' }];
	const graph = { ...marklessInstanceScopedGraph(page, 'c2:'), composedGraphProps };
	const rendered = arm({ branches: [{ id: 'branch-site:1' }, { id: 'c0:branch-site:0' }] });
	const { armRecords } = marklessPlacedBranchArm(rendered as never, graph, {});
	expect((armRecords as { branches: unknown }).branches).toEqual([
		{ id: 'branch-site:1', composedGraphProps, composedInstancePath: 'c2:' },
		{ id: 'c0:branch-site:0' },
	]);
});
