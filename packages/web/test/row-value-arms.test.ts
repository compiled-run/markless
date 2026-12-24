import { expect, test } from 'vitest';
import { marklessSsrFollowRowValues } from '../src/fns/row-value-arms.ts';
import { marklessSsrComposeView } from '../src/fns/ssr.ts';

// A row hands its child a value with no route up to the page. The child's own prop
// cell takes the row's new item, so what its @if draws has to read it there.

const itemRead = { graphNodeId: 'prop:props', path: ['item', 'name'] };
const openRead = { graphNodeId: 'state:open', path: [] };
const cell = (row: string) => `${row}c0:prop:props`;

function follow(
	row: string,
	branch: Record<string, unknown>,
	prop: Record<string, unknown> = { name: 'item', kind: 'opaque' },
	cells: ReadonlyArray<{ readonly graphNodeId: string }> = [{ graphNodeId: 'prop:props' }, { graphNodeId: 'state:open' }],
) {
	const id = `${row}c0:branch-site:0`;
	const records = { locators: [], events: [], domUpdates: [], behaviors: [], elementHandles: [] };
	const children = [
		{
			hostPrefix: `${row}c0:`,
			symbolPrefix: `${row}c0:`,
			graphProps: [prop],
			output: {
				state: { cells, computed: [] },
				view: {
					...records,
					locators: [{ hostNodeId: 'h0', index: 0, tagName: 'li' }],
					branches: [
						{
							id: 'branch-site:0',
							startAnchor: { strategy: 'dom-order-comment', index: 0 },
							endAnchor: { strategy: 'dom-order-comment', index: 1 },
							symbolId: 'symbol:1',
							...branch,
						},
					],
				},
			},
		},
	] as never;
	const composed = marklessSsrComposeView(
		{
			elementCount: 1,
			locators: [{ hostNodeId: `${row}c0:h0`, index: 0, tagName: 'li' }],
			anchors: [{ kind: 'branch', id, arm: 0, startIndex: 0, endIndex: 1, elementStart: 1, elementEnd: 1 }],
		} as never,
		{ ...records, branches: [], asyncBoundaries: [] } as never,
		marklessSsrFollowRowValues(children),
		[],
	);
	return composed.view.branches?.[0] as unknown as
		| {
				testReads: ReadonlyArray<unknown>;
				contentReads?: ReadonlyArray<unknown>;
				armRecords?: ReadonlyArray<{ domUpdates: ReadonlyArray<unknown> }>;
		  }
		| undefined;
}

const text = { ...itemRead, hostNodeId: 'h1', hostPath: [0], source: 'item.name', target: { kind: 'text' }, symbolId: 'symbol:2' };
const arms = [{ events: [], domUpdates: [text] }, { events: [], domUpdates: [] }];

test('text in an arm the row child opened reads the child’s own prop cell', () => {
	const branch = follow('r:1:', { testReads: [openRead], armRecords: arms });
	expect(branch?.armRecords?.[0]?.domUpdates).toEqual([
		expect.objectContaining({ graphNodeId: cell('r:1:'), path: ['item', 'name'], symbolId: 'r:1:c0:symbol:2' }),
	]);
	expect(branch?.armRecords?.[1]?.domUpdates).toEqual([]);
});

test('a test and a fragment that read the row value follow it too', () => {
	const branch = follow('r:1:', { testReads: [openRead, itemRead], contentReads: [itemRead], armRecords: arms });
	const read = { graphNodeId: cell('r:1:'), path: ['item', 'name'] };
	expect(branch?.testReads).toEqual([{ graphNodeId: 'r:1:c0:state:open', path: [] }, read]);
	expect(branch?.contentReads).toEqual([read]);
});

test('an @if only the row value decides follows it in a child that keeps state, and stays as composed in one that keeps none', () => {
	const branch = { testReads: [itemRead], armRecords: arms, takenArm: 1 };
	expect(follow('r:1:', branch)?.testReads).toEqual([{ graphNodeId: cell('r:1:'), path: ['item', 'name'] }]);
	expect(follow('r:1:', branch, undefined, [{ graphNodeId: 'prop:props' }])).toBeUndefined();
});

test('a value that never changes, and a child outside any row, gain no reads', () => {
	const fixed = follow('r:1:', { testReads: [openRead], armRecords: arms }, { name: 'item', kind: 'serializable' });
	expect(fixed?.armRecords?.[0]?.domUpdates).toEqual([]);
	expect(follow('', { testReads: [openRead], armRecords: arms })?.armRecords?.[0]?.domUpdates).toEqual([]);
});
