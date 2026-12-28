import { expect, test } from 'vitest';
import {
	ASYNC_BOUNDARY_ARM,
	ASYNC_PROTOCOL_VERSION,
	decodePayloadScripts,
	renderPayloadScripts,
	STORAGE_PROTOCOL_VERSION,
	type ProtocolArmRecordSet,
	type ProtocolStatePayload,
	type ProtocolStreamedArmPatch,
	type ProtocolViewPayload,
} from '../../src/index.ts';
import {
	constantSyncPolicyCode,
	formatEventHostEntries,
	IN_PLACE_GET_POLICY,
	IN_PLACE_POST_OR_GET_POLICY,
	IN_PLACE_SUBMIT_POLICY,
	isInPlaceSubmitPolicy,
	parseEventHostEntries,
} from '../../src/protocol.ts';

test('streamed arm patches keep the served arm beside its records', () => {
	const patch = [
		ASYNC_BOUNDARY_ARM.try,
		{ locators: [], events: [], domUpdates: [], behaviors: [], elementHandles: [] },
	] satisfies ProtocolStreamedArmPatch;

	expect(JSON.stringify(patch)).toBe('[0,{"locators":[],"events":[],"domUpdates":[],"behaviors":[],"elementHandles":[]}]');
});

test('protocol payloads share the current async protocol version', () => {
	const state: ProtocolStatePayload = {
		version: ASYNC_PROTOCOL_VERSION,
		cells: [],
		computed: [],
	};
	const view: ProtocolViewPayload = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		asyncBoundaries: [],
	};

	expect(ASYNC_PROTOCOL_VERSION).toBe(1);
	expect(state.version).toBe(1);
	expect(view.version).toBe(1);
});

test('protocol versions 1 and 2 round-trip and unknown versions remain rejected', () => {
	const view: ProtocolViewPayload = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		asyncBoundaries: [],
	};
	const stateV1: ProtocolStatePayload = {
		version: ASYNC_PROTOCOL_VERSION,
		cells: [],
		computed: [],
	};
	const stateV2: ProtocolStatePayload = {
		version: STORAGE_PROTOCOL_VERSION,
		cells: [
			{
				graphNodeId: 'storage:src/App.tsui#theme-mode',
				name: 'theme',
				valueKind: 'scalar',
				value: { version: 1, root: 'light', records: [] },
			},
		],
		computed: [],
		storage: [
			{
				graphNodeId: 'storage:src/App.tsui#theme-mode',
				key: 'theme-mode',
			},
		],
	};

	expect(decodePayloadScripts(renderPayloadScripts({ state: stateV1, view })).state).toEqual(
		stateV1,
	);
	expect(decodePayloadScripts(renderPayloadScripts({ state: stateV2, view })).state).toEqual(
		stateV2,
	);
	expect(() =>
		decodePayloadScripts(
			renderPayloadScripts({ state: { ...stateV2, version: 3 } as never, view }),
		),
	).toThrow(/Unsupported markless\/state protocol version 3/);
});

test.each([
	{
		name: 'missing cell',
		storage: [{ graphNodeId: 'storage:missing#theme-mode', key: 'theme-mode' }],
	},
	{
		name: 'invalid key',
		storage: [{ graphNodeId: 'storage:src/App.tsui#theme-mode', key: 'theme mode' }],
	},
])('version 2 rejects $name storage metadata', ({ storage }) => {
	const state = {
		version: STORAGE_PROTOCOL_VERSION,
		cells: [
			{
				graphNodeId: 'storage:src/App.tsui#theme-mode',
				name: 'theme',
				valueKind: 'scalar',
				value: { version: 1, root: 'light', records: [] },
			},
		],
		computed: [],
		storage,
	};
	const view = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		asyncBoundaries: [],
	} as ProtocolViewPayload;

	expect(() =>
		decodePayloadScripts(renderPayloadScripts({ state: state as never, view })),
	).toThrow(/Invalid markless\/state storage\[0\]/);
});

// D3 graduation (T101/T107): async boundary arm records are first-class
// protocol types — the armized single set served by SSR and the compile-time
// per-arm plan array both cross the wire and round-trip payload scripts.
test('async boundary armRecords round-trip payload scripts in both protocol shapes', () => {
	const armized: ProtocolArmRecordSet = {
		locators: [{ hostNodeId: 'h3', index: 0, tagName: 'button' }],
		events: [{ hostNodeId: 'h3', eventName: 'click', symbolIds: ['symbol:3'] }],
		behaviors: [],
		elementHandles: [],
		keyedRepeats: [{
			id: 'repeat:rows',
			parentHostNodeId: 'h3',
			collectionGraphNodeId: 'computed:rows',
			collectionPath: [],
			keyPath: ['id'],
			itemName: 'row',
			rowElementCount: 1,
			rowEvents: [{ hostPath: [], eventName: 'click', symbolIds: ['symbol:row'] }],
		}],
		branches: [],
	};
	const boundaryBase = {
		startAnchor: { strategy: 'dom-order-comment', index: 0 },
		endAnchor: { strategy: 'dom-order-comment', index: 1 },
		runnerGraphNodeId: 'computed:rows',
		initiallyServedArm: ASYNC_BOUNDARY_ARM.pending,
		asyncReads: [{ source: 'rows', graphNodeId: 'computed:rows', path: [] }],
	} as const;
	const view: ProtocolViewPayload = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		asyncBoundaries: [
			{ ...boundaryBase, id: 'async:0', armRecords: armized },
			{
				...boundaryBase,
				id: 'async:1',
				startAnchor: { strategy: 'dom-order-comment', index: 2 },
				endAnchor: { strategy: 'dom-order-comment', index: 3 },
				armRecords: [
					armized,
					{ locators: [], events: [], behaviors: [], elementHandles: [] },
				],
			},
		],
	};
	const state: ProtocolStatePayload = {
		version: ASYNC_PROTOCOL_VERSION,
		cells: [],
		computed: [],
	};

	const decoded = decodePayloadScripts(renderPayloadScripts({ state, view }));

	expect(decoded.view.asyncBoundaries[0]?.armRecords).toEqual(armized);
	expect(Array.isArray(decoded.view.asyncBoundaries[1]?.armRecords)).toBe(true);
	expect(decoded.view.asyncBoundaries[0]).toMatchObject({
		runnerGraphNodeId: 'computed:rows',
		initiallyServedArm: ASYNC_BOUNDARY_ARM.pending,
	});
});

test.each([
	['missing runnerGraphNodeId', { initiallyServedArm: ASYNC_BOUNDARY_ARM.pending }],
	[
		'non-string runnerGraphNodeId',
		{ runnerGraphNodeId: 7, initiallyServedArm: ASYNC_BOUNDARY_ARM.pending },
	],
	['missing initiallyServedArm', { runnerGraphNodeId: 'computed:rows' }],
	['unknown initiallyServedArm', { runnerGraphNodeId: 'computed:rows', initiallyServedArm: 3 }],
])('async boundary records reject %s', (_label, fields) => {
	const state: ProtocolStatePayload = {
		version: ASYNC_PROTOCOL_VERSION,
		cells: [],
		computed: [],
	};
	const view = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		asyncBoundaries: [
			{
				id: 'async:0',
				startAnchor: { strategy: 'dom-order-comment', index: 0 },
				endAnchor: { strategy: 'dom-order-comment', index: 1 },
				asyncReads: [],
				...fields,
			},
		],
	};

	expect(() => decodePayloadScripts(renderPayloadScripts({ state, view } as never))).toThrow(
		/runnerGraphNodeId|initiallyServedArm/,
	);
});

// directValue is the LIVE-value channel (CSR mounts, T105): it must never be
// served. A payload script still carrying one is a host bug — fail loud.
test('served state payloads reject live directValue cells', () => {
	const state = {
		version: ASYNC_PROTOCOL_VERSION,
		cells: [
			{
				graphNodeId: 'prop:props',
				name: 'props',
				valueKind: 'object',
				directValue: { a: 1 },
			},
		],
		computed: [],
	};
	const view: ProtocolViewPayload = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		asyncBoundaries: [],
	};

	expect(() =>
		decodePayloadScripts(renderPayloadScripts({ state: state as never, view })),
	).toThrow(/directValue/);
});

// A keyed repeat's `@empty` arm markup crosses the wire on the repeat record,
// and a malformed one is refused where every other malformed record is: at the
// payload boundary, before resume can act on it.
// A nested repeat's enclosing row crosses the wire on its record and is refused malformed.
test('keyed repeat enclosing row round-trips and refuses a malformed shape', () => {
	const outer = {
		id: 'repeat:0',
		parentHostNodeId: 'h0',
		collectionGraphNodeId: 'state:groups',
		collectionPath: [],
		keyPath: ['id'],
		itemName: 'group',
		rowElementCount: 2,
		rowEvents: [],
	};
	const inner = {
		id: 'repeat:1',
		parentHostNodeId: 'h2',
		enclosingRow: { repeatId: 'repeat:0', parentHostPath: [1], itemPath: ['items'] },
		collectionPath: [],
		keyPath: ['id'],
		itemName: 'item',
		rowElementCount: 1,
		rowEvents: [{ hostPath: [0], eventName: 'click', symbolIds: ['symbol:0'] }],
	};
	const view: ProtocolViewPayload = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		keyedRepeats: [outer, inner],
		asyncBoundaries: [],
	};
	const state: ProtocolStatePayload = { version: ASYNC_PROTOCOL_VERSION, cells: [], computed: [] };

	const decoded = decodePayloadScripts(renderPayloadScripts({ state, view }));
	expect(decoded.view.keyedRepeats?.[1]?.enclosingRow).toEqual(inner.enclosingRow);

	for (const enclosingRow of [
		{ repeatId: 7, parentHostPath: [1] },
		{ repeatId: 'repeat:0', parentHostPath: [0.5] },
		{ repeatId: 'repeat:0', parentHostPath: [1], itemPath: [3] },
	])
		expect(() =>
			decodePayloadScripts(
				renderPayloadScripts({
					state,
					view: { ...view, keyedRepeats: [outer, { ...inner, enclosingRow }] } as never,
				}),
			),
		).toThrow(/keyedRepeat\[1\]\.enclosingRow/);
});

// A nested repeat's enclosing list is prefix + repeatId, held in the same record set: the page, a branch's served arm or an @try arm.
test('keyed repeat enclosing row must name a list in its record set', () => {
	const list = (id: string, enclosingRow?: object) => ({ id, parentHostNodeId: 'c0:h0', ...(enclosingRow && { enclosingRow }), collectionPath: [], keyPath: ['id'], itemName: 'item', rowElementCount: 1, rowEvents: [] });
	const state: ProtocolStatePayload = { version: ASYNC_PROTOCOL_VERSION, cells: [], computed: [] };
	const base = { version: ASYNC_PROTOCOL_VERSION, locators: [], events: [], domUpdates: [], behaviors: [], elementHandles: [], asyncBoundaries: [] };
	const decode = (view: object) => () => decodePayloadScripts(renderPayloadScripts({ state, view: { ...base, ...view } as never }));
	const outer = list('c0:repeat:0');
	const inner = list('c0:repeat:1', { repeatId: 'repeat:0', prefix: 'c0:', parentHostPath: [] });
	const arm = { locators: [], events: [], domUpdates: [], behaviors: [], elementHandles: [], keyedRepeats: [outer, inner], branches: [] };
	const anchor = (index: number) => ({ strategy: 'dom-order-comment', index });
	const branch = { id: 'branch-site:0', startAnchor: anchor(0), endAnchor: anchor(1), symbolId: 'symbol:0', testReads: [], escalates: true, servedArmRecords: arm, takenArm: 0 };
	const boundary = { id: 'async:0', runnerGraphNodeId: null, initiallyServedArm: 0, startAnchor: anchor(2), endAnchor: anchor(3), asyncReads: [], armRecords: [arm, { ...arm, keyedRepeats: [] }] };

	expect(decode({ keyedRepeats: [outer, inner] })).not.toThrow();
	expect(decode({ keyedRepeats: [], branches: [branch] })).not.toThrow();
	expect(decode({ keyedRepeats: [], asyncBoundaries: [boundary] })).not.toThrow();
	// A missed prefix: the set holds only a list with the same authored id.
	expect(decode({ keyedRepeats: [list('repeat:0'), inner] })).toThrow(/c0:repeat:1: its enclosingRow names c0:repeat:0/);
	// The enclosing list in another record set does not count.
	expect(decode({ keyedRepeats: [outer], branches: [{ ...branch, servedArmRecords: { ...arm, keyedRepeats: [inner] } }] })).toThrow(/not a list in its record set/);
});

// A composed row's prop routes cross the wire on its record and are refused malformed.
test('keyed repeat prop routes round-trip and refuse a malformed shape', () => {
	const repeat = {
		id: 'c0:repeat:0',
		parentHostNodeId: 'c0:h0',
		collectionGraphNodeId: 'state:tiles',
		collectionPath: [],
		keyPath: ['name'],
		itemName: 'tile',
		rowElementCount: 1,
		rowEvents: [],
		propRoutes: [{ name: 'chosen', graphNodeId: 'state:chosen', path: ['value'] }],
	};
	const view: ProtocolViewPayload = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		keyedRepeats: [repeat],
		asyncBoundaries: [],
	};
	const state: ProtocolStatePayload = {
		version: ASYNC_PROTOCOL_VERSION,
		cells: [],
		computed: [],
	};

	const decoded = decodePayloadScripts(renderPayloadScripts({ state, view }));
	expect(decoded.view.keyedRepeats?.[0]?.propRoutes).toEqual(repeat.propRoutes);

	for (const propRoutes of [
		{ name: 'chosen' },
		[{ name: 3, graphNodeId: 'state:chosen', path: [] }],
		[{ name: 'chosen', graphNodeId: 'state:chosen' }],
	])
		expect(() =>
			decodePayloadScripts(
				renderPayloadScripts({
					state,
					view: { ...view, keyedRepeats: [{ ...repeat, propRoutes }] } as never,
				}),
			),
		).toThrow(/keyedRepeat\[0\]\.propRoutes/);
});

test('keyed repeat @empty arm markup round-trips and refuses a malformed shape', () => {
	const repeat = {
		id: 'repeat:rows',
		parentHostNodeId: 'h0',
		collectionGraphNodeId: 'state:rows',
		collectionPath: [],
		keyPath: ['id'],
		itemName: 'row',
		rowElementCount: 1,
		rowStartOffset: 1,
		emptyArm: { html: '<li>nothing</li>' },
		rowEvents: [],
	};
	const view: ProtocolViewPayload = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		keyedRepeats: [repeat],
		asyncBoundaries: [],
	};
	const state: ProtocolStatePayload = {
		version: ASYNC_PROTOCOL_VERSION,
		cells: [],
		computed: [],
	};

	const decoded = decodePayloadScripts(renderPayloadScripts({ state, view }));
	expect(decoded.view.keyedRepeats?.[0]?.emptyArm).toEqual({ html: '<li>nothing</li>' });

	expect(() =>
		decodePayloadScripts(
			renderPayloadScripts({
				state,
				view: { ...view, keyedRepeats: [{ ...repeat, emptyArm: { html: 7 } }] } as never,
			}),
		),
	).toThrow(/keyedRepeat\[0\]\.emptyArm/);
});

// A keyed repeat's row markup crosses the wire on the same record, and is
// refused in the same place: the mint builds a row from this and nothing else,
// so a malformed template must never reach it.
test('keyed repeat row markup round-trips and refuses a malformed shape', () => {
	const rowTemplate = {
		html: '<li><b><!--markless-slot:0--></b></li>',
		textSlots: [{ path: [0, 0, 0], itemPath: ['title'] }],
	};
	const repeat = {
		id: 'repeat:rows',
		parentHostNodeId: 'h0',
		collectionGraphNodeId: 'state:rows',
		collectionPath: [],
		keyPath: ['id'],
		itemName: 'row',
		rowElementCount: 1,
		rowTemplate,
		rowEvents: [],
	};
	const view: ProtocolViewPayload = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		keyedRepeats: [repeat],
		asyncBoundaries: [],
	};
	const state: ProtocolStatePayload = {
		version: ASYNC_PROTOCOL_VERSION,
		cells: [],
		computed: [],
	};

	const decoded = decodePayloadScripts(renderPayloadScripts({ state, view }));
	expect(decoded.view.keyedRepeats?.[0]?.rowTemplate).toEqual(rowTemplate);

	expect(() =>
		decodePayloadScripts(
			renderPayloadScripts({
				state,
				view: { ...view, keyedRepeats: [{ ...repeat, rowTemplate: { html: 7 } }] } as never,
			}),
		),
	).toThrow(/keyedRepeat\[0\]\.rowTemplate/);

	// A path is a walk to a node, so a negative or fractional step names nothing.
	expect(() =>
		decodePayloadScripts(
			renderPayloadScripts({
				state,
				view: {
					...view,
					keyedRepeats: [
						{
							...repeat,
							rowTemplate: { ...rowTemplate, textSlots: [{ path: [-1], itemPath: ['title'] }] },
						},
					],
				} as never,
			}),
		),
	).toThrow(/keyedRepeat\[0\]\.rowTemplate\.textSlots\[0\]/);

	expect(() =>
		decodePayloadScripts(
			renderPayloadScripts({
				state,
				view: {
					...view,
					keyedRepeats: [
						{
							...repeat,
							rowTemplate: { ...rowTemplate, textSlots: [{ path: [0], itemPath: [7] }] },
						},
					],
				} as never,
			}),
		),
	).toThrow(/keyedRepeat\[0\]\.rowTemplate\.textSlots\[0\]/);
});

test('the values a row hands its components round-trip, and one with no reads or no source is refused', () => {
	const read = (propSlots: unknown) =>
		decodePayloadScripts(
			renderPayloadScripts({
				state: { version: ASYNC_PROTOCOL_VERSION, cells: [], computed: [] },
				view: {
					version: ASYNC_PROTOCOL_VERSION,
					locators: [],
					events: [],
					domUpdates: [],
					behaviors: [],
					elementHandles: [],
					keyedRepeats: [
						{
							id: 'repeat:rows',
							parentHostNodeId: 'h0',
							collectionGraphNodeId: 'state:rows',
							collectionPath: [],
							keyPath: ['id'],
							itemName: 'row',
							rowElementCount: 1,
							rowTemplate: { html: '', componentName: 'Page', propSlots },
							rowEvents: [],
						},
					],
					asyncBoundaries: [],
				} as never,
			}),
		).view.keyedRepeats?.[0]?.rowTemplate?.propSlots;
	const source = 'picked === row.id';
	const reads = [{ graphNodeId: 'state:picked', path: [] }];
	expect(read([{ source, reads }])).toEqual([{ source, reads }]);
	for (const slot of [{ source }, { reads }, { source, reads: [{ path: [] }] }])
		expect(() => read([slot])).toThrow(/rowTemplate\.propSlots\[0\]/);
});

// A row slot's value comes from the repeated item OR from a graph node the page
// already holds, and exactly one of the two: a slot naming both would give the
// mint two answers for one position, and one naming neither would write
// undefined where the server wrote a value.
test('a row slot names the item or a graph node, and exactly one of the two', () => {
	const rowTemplate = {
		html: '<input><!--markless-slot:0-->',
		textSlots: [{ path: [1], itemPath: ['title'] }],
		attributeSlots: [
			{ path: [0], name: 'name', graphNodeId: 'state:box', graphPath: ['name'] },
		],
	};
	const repeat = {
		id: 'repeat:rows',
		parentHostNodeId: 'h0',
		collectionGraphNodeId: 'state:rows',
		collectionPath: [],
		keyPath: ['id'],
		itemName: 'row',
		rowElementCount: 1,
		rowTemplate,
		rowEvents: [],
	};
	const view: ProtocolViewPayload = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		keyedRepeats: [repeat],
		asyncBoundaries: [],
	};
	const state: ProtocolStatePayload = {
		version: ASYNC_PROTOCOL_VERSION,
		cells: [],
		computed: [],
	};
	const withTextSlots = (textSlots: unknown) =>
		decodePayloadScripts(
			renderPayloadScripts({
				state,
				view: {
					...view,
					keyedRepeats: [{ ...repeat, rowTemplate: { ...rowTemplate, textSlots } }],
				} as never,
			}),
		);

	// Both channels ride one ordered list, because a row mixing them - a hidden
	// input named from the page's state and valued from the item - is the shape
	// that needs this at all.
	expect(decodePayloadScripts(renderPayloadScripts({ state, view })).view.keyedRepeats?.[0]
		?.rowTemplate).toEqual(rowTemplate);

	expect(() =>
		withTextSlots([{ path: [1], itemPath: ['title'], graphNodeId: 'state:box', graphPath: [] }]),
	).toThrow(/keyedRepeat\[0\]\.rowTemplate\.textSlots\[0\]/);
	expect(() => withTextSlots([{ path: [1] }])).toThrow(
		/keyedRepeat\[0\]\.rowTemplate\.textSlots\[0\]/,
	);
	// Half the graph pair is neither channel.
	expect(() => withTextSlots([{ path: [1], graphNodeId: 'state:box' }])).toThrow(
		/keyedRepeat\[0\]\.rowTemplate\.textSlots\[0\]/,
	);
	expect(() => withTextSlots([{ path: [1], graphNodeId: 7, graphPath: [] }])).toThrow(
		/keyedRepeat\[0\]\.rowTemplate\.textSlots\[0\]/,
	);
	expect(() => withTextSlots([{ path: [1], graphNodeId: 'state:box', graphPath: [7] }])).toThrow(
		/keyedRepeat\[0\]\.rowTemplate\.textSlots\[0\]/,
	);
});

// A row whose content is a component crosses the wire as identity alone. The
// mint runs an edge from it, so a malformed identity must never reach it.
test('keyed repeat row component identity round-trips and refuses a malformed shape', () => {
	const rowComponent = {
		componentEdgeId: 'edge:0',
		componentName: 'App',
		itemPropName: 'item',
	};
	const repeat = {
		id: 'repeat:rows',
		parentHostNodeId: 'h0',
		collectionGraphNodeId: 'state:rows',
		collectionPath: [],
		keyPath: ['id'],
		itemName: 'row',
		rowElementCount: 0,
		rowComponent,
		rowEvents: [],
	};
	const view: ProtocolViewPayload = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		keyedRepeats: [repeat],
		asyncBoundaries: [],
	};
	const state: ProtocolStatePayload = {
		version: ASYNC_PROTOCOL_VERSION,
		cells: [],
		computed: [],
	};

	const decoded = decodePayloadScripts(renderPayloadScripts({ state, view }));
	expect(decoded.view.keyedRepeats?.[0]?.rowComponent).toEqual(rowComponent);

	for (const malformed of [
		{ componentEdgeId: 'edge:0' },
		{ ...rowComponent, componentName: 7 },
		{ ...rowComponent, itemPropName: 7 },
	]) {
		expect(() =>
			decodePayloadScripts(
				renderPayloadScripts({
					state,
					view: { ...view, keyedRepeats: [{ ...repeat, rowComponent: malformed }] } as never,
				}),
			),
		).toThrow(/keyedRepeat\[0\]\.rowComponent/);
	}
});

// A read an arm renders with no element of its own to bind to. The field is the
// protocol's now, not the compiler's, so the wire refuses a malformed one.
test('branch content reads round-trip and refuse a malformed shape', () => {
	const contentReads = [{ graphNodeId: 'state:label', path: [], source: 'label' }];
	const branch = {
		id: 'branch:0',
		startAnchor: { strategy: 'dom-order-comment' as const, index: 0 },
		endAnchor: { strategy: 'dom-order-comment' as const, index: 1 },
		contentReads,
	};
	const view: ProtocolViewPayload = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		branches: [branch],
		asyncBoundaries: [],
	};
	const state: ProtocolStatePayload = {
		version: ASYNC_PROTOCOL_VERSION,
		cells: [],
		computed: [],
	};

	const decoded = decodePayloadScripts(renderPayloadScripts({ state, view }));
	expect(decoded.view.branches?.[0]?.contentReads).toEqual(contentReads);

	expect(() =>
		decodePayloadScripts(
			renderPayloadScripts({
				state,
				view: {
					...view,
					branches: [{ ...branch, contentReads: [{ graphNodeId: 'g', path: [], source: 7 }] }],
				} as never,
			}),
		),
	).toThrow(/branch\[0\]\.contentReads\[0\]/);
});

// An escalating branch replaces its arm wholesale, so what it serves has to be
// arm-relative: page-absolute indexes would re-register against the wrong DOM.
test('served arm records need the escalates mark and arm-relative locators', () => {
	const armRecords = {
		locators: [
			{ hostNodeId: 'h0', tagName: 'EM', index: 0 },
		],
		events: [],
		behaviors: [],
		elementHandles: [],
		domUpdates: [],
		branches: [],
	};
	const branch = {
		id: 'branch:0',
		startAnchor: { strategy: 'dom-order-comment' as const, index: 0 },
		endAnchor: { strategy: 'dom-order-comment' as const, index: 1 },
		escalates: true as const,
		servedArmRecords: armRecords,
	};
	const view: ProtocolViewPayload = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		branches: [branch],
		asyncBoundaries: [],
	};
	const state: ProtocolStatePayload = {
		version: ASYNC_PROTOCOL_VERSION,
		cells: [],
		computed: [],
	};

	const decoded = decodePayloadScripts(renderPayloadScripts({ state, view }));
	expect(decoded.view.branches?.[0]?.escalates).toBe(true);
	expect(decoded.view.branches?.[0]?.servedArmRecords).toEqual(armRecords);

	const { escalates: _escalates, ...withoutMark } = branch;
	expect(() =>
		decodePayloadScripts(
			renderPayloadScripts({ state, view: { ...view, branches: [withoutMark] } as never }),
		),
	).toThrow(/servedArmRecords requires escalates/);

	expect(() =>
		decodePayloadScripts(
			renderPayloadScripts({
				state,
				view: {
					...view,
					branches: [
						{
							...branch,
							servedArmRecords: {
								...armRecords,
								locators: [
									{
										hostNodeId: 'h0',
										tagName: 'EM',
										strategy: 'dom-order',
										index: 4,
									},
								],
							},
						},
					],
				} as never,
			}),
		),
	).toThrow(/servedArmRecords\.locators\[0\]: an arm-relative locator carries no strategy/);
});

// The repeat's own instance path is what tells two renderings of one `@for`
// apart, and a minted row's identity is built from it, so a malformed one is
// refused at the payload boundary like every other record field.
test('keyed repeat instance path round-trips and refuses a malformed shape', () => {
	const repeat = {
		id: 'c1:repeat:rows',
		parentHostNodeId: 'c1:h0',
		instancePath: 'c1:p2:',
		collectionGraphNodeId: 'state:rows',
		collectionPath: [],
		keyPath: ['id'],
		itemName: 'row',
		rowElementCount: 1,
		rowEvents: [],
	};
	const view: ProtocolViewPayload = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		keyedRepeats: [repeat],
		asyncBoundaries: [],
	};
	const state: ProtocolStatePayload = {
		version: ASYNC_PROTOCOL_VERSION,
		cells: [],
		computed: [],
	};

	const decoded = decodePayloadScripts(renderPayloadScripts({ state, view }));
	expect(decoded.view.keyedRepeats?.[0]?.instancePath).toBe('c1:p2:');

	// A repeat the root module authored omits the field entirely.
	const { instancePath: _omitted, ...rootRepeat } = repeat;
	expect(
		decodePayloadScripts(
			renderPayloadScripts({ state, view: { ...view, keyedRepeats: [rootRepeat] } }),
		).view.keyedRepeats?.[0],
	).not.toHaveProperty('instancePath');

	expect(() =>
		decodePayloadScripts(
			renderPayloadScripts({
				state,
				view: { ...view, keyedRepeats: [{ ...repeat, instancePath: 7 }] } as never,
			}),
		),
	).toThrow(/keyedRepeat\[0\]/);
});

test('the visible event name is one protocol fact on both entry points', async () => {
	const root = await import('../../src/index.ts');
	const protocol = await import('../../src/protocol.ts');
	expect(typeof root.PROTOCOL_VISIBLE_EVENT_NAME).toBe('string');
	expect(protocol.PROTOCOL_VISIBLE_EVENT_NAME).toBe(root.PROTOCOL_VISIBLE_EVENT_NAME);
});

// An authored-expression slot names the reader that answers it and the outside
// graph nodes it reads; the reader's component rides on the template exactly
// when some slot needs it.
test('a row slot may carry an authored expression, with its component and reads', () => {
	const rowTemplate = {
		html: '<li><!--markless-slot:0--></li>',
		componentName: 'Rows',
		textSlots: [
			{
				path: [0, 0],
				source: 'format(row.at, zone)',
				reads: [{ graphNodeId: 'state:zone', path: [] }],
			},
		],
		attributeSlots: [{ path: [0], name: 'title', source: '`Row ${row.name}`' }],
	};
	const repeat = {
		id: 'repeat:rows',
		parentHostNodeId: 'h0',
		collectionGraphNodeId: 'state:rows',
		collectionPath: [],
		keyPath: ['id'],
		itemName: 'row',
		rowElementCount: 1,
		rowTemplate,
		rowEvents: [],
	};
	const view: ProtocolViewPayload = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		keyedRepeats: [repeat],
		asyncBoundaries: [],
	};
	const state: ProtocolStatePayload = { version: ASYNC_PROTOCOL_VERSION, cells: [], computed: [] };
	const withTemplate = (template: unknown) =>
		decodePayloadScripts(
			renderPayloadScripts({
				state,
				view: { ...view, keyedRepeats: [{ ...repeat, rowTemplate: template }] } as never,
			}),
		);

	expect(withTemplate(rowTemplate).view.keyedRepeats?.[0]?.rowTemplate).toEqual(rowTemplate);
	const { componentName: _dropped, ...withoutComponent } = rowTemplate;
	expect(() => withTemplate(withoutComponent)).toThrow(/keyedRepeat\[0\]\.rowTemplate/);
	expect(() =>
		withTemplate({ html: '<li></li>', componentName: 'Rows', textSlots: [] }),
	).toThrow(/keyedRepeat\[0\]\.rowTemplate/);
	expect(() =>
		withTemplate({
			...rowTemplate,
			textSlots: [{ path: [0, 0], source: 'x', itemPath: ['x'] }],
		}),
	).toThrow(/keyedRepeat\[0\]\.rowTemplate\.textSlots\[0\]/);
	expect(() =>
		withTemplate({
			...rowTemplate,
			textSlots: [{ path: [0, 0], itemPath: ['x'], reads: [] }],
		}),
	).toThrow(/keyedRepeat\[0\]\.rowTemplate\.textSlots\[0\]/);
	expect(() =>
		withTemplate({
			...rowTemplate,
			textSlots: [{ path: [0, 0], source: 'x', reads: [{ graphNodeId: 7, path: [] }] }],
		}),
	).toThrow(/keyedRepeat\[0\]\.rowTemplate\.textSlots\[0\]\.reads\[0\]/);
});

test('a submit event record carries authoredSubmitAriaDisabled through payload scripts, templated or not', () => {
	const state: ProtocolStatePayload = { version: ASYNC_PROTOCOL_VERSION, cells: [], computed: [] };
	const form = (hostNodeId: string) => ({
		hostNodeId,
		eventName: 'submit',
		symbolIds: [`symbol:${hostNodeId}`],
		authoredSubmitAriaDisabled: true as const,
	});
	const view: ProtocolViewPayload = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [form('h1'), form('h2'), { hostNodeId: 'h3', eventName: 'submit', symbolIds: ['symbol:h3'] }],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		asyncBoundaries: [],
	};
	const decoded = decodePayloadScripts(renderPayloadScripts({ state, view }));
	expect(decoded.view.events.map((event) => event.authoredSubmitAriaDisabled)).toEqual([true, true, undefined]);
});

test('authoredSubmitAriaDisabled other than true is refused', () => {
	const state = { version: ASYNC_PROTOCOL_VERSION, cells: [], computed: [] };
	const view = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [{ hostNodeId: 'h1', eventName: 'submit', symbolIds: [], authoredSubmitAriaDisabled: false }],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		asyncBoundaries: [],
	};
	expect(() => decodePayloadScripts(renderPayloadScripts({ state, view } as never))).toThrow(
		/authoredSubmitAriaDisabled/,
	);
});

test('a submit record the runtime sends in place carries inPlaceSubmit through payload scripts; other values are refused', () => {
	const state: ProtocolStatePayload = {
		version: ASYNC_PROTOCOL_VERSION,
		cells: [],
		computed: [],
	};
	const form = (hostNodeId: string, inPlaceSubmit: 'reset' | 'keep') => ({
		hostNodeId,
		eventName: 'submit',
		symbolIds: [],
		syncPolicy: IN_PLACE_SUBMIT_POLICY,
		inPlaceSubmit,
	});
	const view: ProtocolViewPayload = {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [form('h1', 'reset'), form('h2', 'keep'), form('h3', 'reset')],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		asyncBoundaries: [],
	};
	const decoded = decodePayloadScripts(renderPayloadScripts({ state, view }));
	expect(decoded.view.events.map((event) => [event.inPlaceSubmit, event.syncPolicy])).toEqual([
		['reset', IN_PLACE_SUBMIT_POLICY],
		['keep', IN_PLACE_SUBMIT_POLICY],
		['reset', IN_PLACE_SUBMIT_POLICY],
	]);
	const refused = { ...view, events: [{ ...form('h1', 'reset'), inPlaceSubmit: 'clear' }] };
	expect(() =>
		decodePayloadScripts(renderPayloadScripts({ state, view: refused } as never)),
	).toThrow(/inPlaceSubmit/);
});

test('the in-place submit policy is served as the constant code f, and read back', () => {
	expect(constantSyncPolicyCode(IN_PLACE_SUBMIT_POLICY)).toBe('f');
	expect(isInPlaceSubmitPolicy(IN_PLACE_SUBMIT_POLICY)).toBe(true);
	expect(
		isInPlaceSubmitPolicy({
			when: { type: 'submits-in-place' },
			actions: ['preventDefault', 'stopPropagation'],
		}),
	).toBe(false);
	const served = formatEventHostEntries([{ name: 'submit', ref: 0, policy: 'f' }]);
	expect(served).toBe('submit:0!f');
	expect(parseEventHostEntries(served)).toEqual([{ name: 'submit', ref: 0, policy: 'f' }]);
});

test('a form whose GET submits are followed in place is served as the constant code g, or fg when it also posts, and its record round-trips', () => {
	expect(constantSyncPolicyCode(IN_PLACE_GET_POLICY)).toBe('g');
	expect(constantSyncPolicyCode(IN_PLACE_POST_OR_GET_POLICY)).toBe('fg');
	expect(parseEventHostEntries('submit:0!g;submit:1!fg')).toEqual([
		{ name: 'submit', ref: 0, policy: 'g' },
		{ name: 'submit', ref: 1, policy: 'fg' },
	]);
	const state: ProtocolStatePayload = { version: ASYNC_PROTOCOL_VERSION, cells: [], computed: [] };
	const record = {
		hostNodeId: 'h1',
		eventName: 'submit',
		symbolIds: [],
		syncPolicy: IN_PLACE_GET_POLICY,
		inPlaceSubmit: 'navigate' as const,
	};
	const view = (event: object): ProtocolViewPayload =>
		({
			version: ASYNC_PROTOCOL_VERSION,
			locators: [],
			events: [event],
			domUpdates: [],
			behaviors: [],
			elementHandles: [],
			asyncBoundaries: [],
		}) as ProtocolViewPayload;
	const decoded = decodePayloadScripts(renderPayloadScripts({ state, view: view(record) }));
	expect(decoded.view.events).toEqual([record]);
	for (const methods of [['put'], [], ['get', 'get']]) {
		const refused = { ...record, syncPolicy: { ...IN_PLACE_GET_POLICY, when: { type: 'submits-in-place', methods } } };
		expect(() => decodePayloadScripts(renderPayloadScripts({ state, view: view(refused) }))).toThrow(
			/methods/,
		);
	}
});

test('branch arm records round-trip the lists an arm holds, and a malformed field is refused', () => {
	const arm = {
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		repeatParents: [{ repeatId: 'repeat:0', parentHostPath: [0, 1] }],
	};
	const view = (armRecords: ReadonlyArray<unknown>): ProtocolViewPayload => ({
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		asyncBoundaries: [],
		branches: [
			{
				id: 'branch-site:0',
				startAnchor: { strategy: 'dom-order-comment', index: 0 },
				endAnchor: { strategy: 'dom-order-comment', index: 1 },
				symbolId: 'symbol:1',
				armRecords: armRecords as never,
			},
		],
	});
	const state: ProtocolStatePayload = { version: ASYNC_PROTOCOL_VERSION, cells: [], computed: [] };

	const decoded = decodePayloadScripts(renderPayloadScripts({ state, view: view([arm, { ...arm, repeatParents: undefined }]) }));
	expect(decoded.view.branches?.[0]?.armRecords?.[0]?.repeatParents).toEqual(arm.repeatParents);
	expect(() =>
		decodePayloadScripts(renderPayloadScripts({ state, view: view([{ ...arm, repeatParents: 'repeat:0' }]) })),
	).toThrow(/repeatParents/);
});
