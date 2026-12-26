import { beforeAll, expect, test } from 'vitest';
import type { ResumeArmRecordSet } from '../src/resume-types.ts';
import { composedArmRecordQualifier } from '../src/resume-handle-qualifier.ts';
import { installMarklessComposedArmRecords } from '../src/fns/instance-scope.ts';

// An @if the browser opens in a component of the page (`c0:`) brings records in that component's own space. A component
// inside it (`c2:`) may hold an @if of its own: what that one shows at once, and what its arms attach, belong to the page
// as much as its top level. Left in the component's space, a press there finds no symbol: `Unknown async symbol c2:symbol:1`.
const empty = { locators: [], events: [], domUpdates: [], behaviors: [], elementHandles: [] };
const nested = {
	id: 'c2:branch-site:0',
	symbolId: 'c2:symbol:4',
	testReads: [],
	startAnchor: { strategy: 'dom-order-comment', index: 0 },
	endAnchor: { strategy: 'dom-order-comment', index: 1 },
};
const qualified = (branch: object) =>
	composedArmRecordQualifier()!(
		{ id: 'c0:branch-site:0' },
		{ ...empty, branches: [{ ...nested, ...branch }] } as unknown as ResumeArmRecordSet,
		undefined,
		'c0:',
	).branches![0]!;

beforeAll(() => installMarklessComposedArmRecords());

test('the arm a nested @if is first drawn with takes the prefix of the component around it', () => {
	const { servedArmRecords } = qualified({
		escalates: true,
		servedArmRecords: {
			...empty,
			events: [{ hostNodeId: 'c2:h4', eventName: 'click', symbolIds: ['c2:symbol:1'] }],
			behaviors: [{ hostNodeId: 'c2:h5', symbolId: 'c2:symbol:2' }],
		},
	});
	expect(servedArmRecords).toMatchObject({
		events: [{ hostNodeId: 'c0:c2:h4', symbolIds: ['c0:c2:symbol:1'] }],
		behaviors: [{ hostNodeId: 'c0:c2:h5', symbolId: 'c0:c2:symbol:2' }],
	});
});

test('what a nested arm attaches takes it as its events do', () => {
	const { armRecords } = qualified({
		armRecords: [
			{
				events: [{ hostPath: [0], eventName: 'click', symbolIds: ['c2:symbol:1'] }],
				behaviors: [
					{
						hostPath: [1],
						symbolId: 'c2:symbol:2',
						inputGraphReads: [{ graphNodeId: 'c2:state:text', path: [] }],
					},
				],
			},
		],
	});
	expect(armRecords).toMatchObject([
		{
			events: [{ symbolIds: ['c0:c2:symbol:1'] }],
			behaviors: [
				{ symbolId: 'c0:c2:symbol:2', inputGraphReads: [{ graphNodeId: 'c0:c2:state:text' }] },
			],
		},
	]);
});
