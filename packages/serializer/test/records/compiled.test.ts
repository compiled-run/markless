import { expect, test } from 'vitest';
import {
	compiledRecordSet,
	createCompiledRecordTable,
	fillCompiledRecords,
	type RecordSet,
} from '../../src/compiled-records.ts';
import { decodeProtocolPayloadLists, encodeProtocolPayloadLists } from '../../src/index.ts';

const row: RecordSet[] = [
	{
		computed: [
			{ graphNodeId: 'computed:label', name: 'label', deriveSymbolId: 'symbol:2', dependencies: [{ graphNodeId: 'prop:props', path: ['id'] }] },
			{ graphNodeId: 'computed:page', name: 'page', async: true },
		],
	},
	{
		locators: [
			{ hostNodeId: 'h0', strategy: 'dom-order', index: 0, tagName: 'li' },
			{ hostNodeId: 'h2', strategy: 'dom-order', index: 2, tagName: 'button' },
		],
		domUpdates: [
			{ hostNodeId: 'h2', source: 'label', graphNodeId: 'computed:label', path: [], target: { kind: 'text' }, symbolId: 'symbol:3' },
		],
		asyncBoundaries: [
			{ id: 'boundary:0', armRecords: [{ locators: [{ hostNodeId: 'h5', index: 0, tagName: 'p' }], events: [{ hostNodeId: 'h5', eventName: 'click', symbolIds: ['symbol:4'] }] }] },
		],
	},
];
const sources = [{ key: 'k1', sets: row.map(compiledRecordSet) }];
const table = createCompiledRecordTable(sources);
const find = (key: string) => sources.find((source) => source.key === key)?.sets;

const paths = Array.from({ length: 12 }, (_, at) => `c1:r:row "${at}":c0:`);
const state = {
	version: 1,
	cells: [{ graphNodeId: 'state:open', name: 'open', valueKind: 'scalar', value: { version: 1, root: false, records: [] } }],
	computed: [
		...paths.map((path) => ({ graphNodeId: `${path}computed:label`, name: 'label', deriveSymbolId: `${path}symbol:2`, dependencies: [{ graphNodeId: `${path}prop:props`, path: ['id'] }] })),
		{ graphNodeId: 'computed:page', name: 'page', async: true, snapshot: { status: 'fulfilled', value: { version: 1, root: '</script>', records: [] } } },
		{ graphNodeId: 'computed:elsewhere', name: 'elsewhere', async: false },
	],
};
const view = {
	version: 1,
	locators: paths.flatMap((path, at) => [
		{ hostNodeId: `${path}h0`, strategy: 'dom-order', index: 5 + at * 4, tagName: 'li' },
		{ hostNodeId: `${path}h2`, strategy: 'dom-order', index: 7 + at * 4, tagName: 'button' },
	]),
	events: [{ hostNodeId: `${paths[0]}h2`, eventName: 'click', symbolIds: [] }],
	domUpdates: paths.map((path) => ({ hostNodeId: `${path}h2`, graphNodeId: `p1:${path}computed:label`, path: [], target: { kind: 'text' }, symbolId: `p1:${path}symbol:3` })),
	behaviors: [],
	elementHandles: [],
	asyncBoundaries: [
		{ id: 'c1:boundary:0', armRecords: { locators: [{ hostNodeId: 'c1:h5', index: 3, tagName: 'p' }], events: [{ hostNodeId: 'c1:h5', eventName: 'click', symbolIds: ['c1:symbol:4'] }] } },
	],
};

const served = (type: 'markless/state' | 'markless/view', payload: object) =>
	JSON.stringify(encodeProtocolPayloadLists(type, payload, table)).replaceAll('</', '\\u003C/');
const readBack = (type: 'markless/state' | 'markless/view', text: string) =>
	decodeProtocolPayloadLists(type, JSON.parse(fillCompiledRecords(text, find)));

test('a page served as references to its compiled records reads back as the records it was rendered with', () => {
	for (const [type, payload, list] of [
		['markless/state', state, 'computed'],
		['markless/view', view, 'domUpdates'],
	] as const) {
		const text = served(type, payload);
		const { compiled, ...rest } = JSON.parse(text);
		expect(compiled.keys).toEqual(['k1']);
		expect(compiled.lists[list]).toBeDefined();
		expect(rest).not.toHaveProperty(list);
		expect(readBack(type, text)).toEqual(payload);
		expect(fillCompiledRecords(text, find)).not.toContain('</script');
	}
});

test('cells and top-level events stay where code that runs before the page module reads them', () => {
	expect(JSON.parse(served('markless/state', state)).cells).toEqual(state.cells);
	expect(JSON.parse(served('markless/view', view)).events).toHaveLength(1);
});

test('a record that differs from its compiled one in any field reads back as it was served', () => {
	const changed = {
		...view,
		domUpdates: [
			{ ...view.domUpdates[0], path: ['deep'], extra: 1 },
			{ hostNodeId: 'h2', graphNodeId: 'computed:label', symbolId: 'symbol:3' },
			{ ...view.domUpdates[1], symbolId: 'other:symbol:3' },
		],
	};
	expect(readBack('markless/view', served('markless/view', changed))).toEqual(changed);
});

test('a payload read before its records are filled in fails by name, and so does one from another build', () => {
	const text = served('markless/state', state);
	expect(() => decodeProtocolPayloadLists('markless/state', JSON.parse(text))).toThrow('MARKLESS_COMPILED_RECORDS_UNFILLED');
	expect(() => fillCompiledRecords(text, () => undefined)).toThrow('MARKLESS_COMPILED_RECORDS_MISSING');
});

test('a compiled record whose text spells a mark escape reads back as served', () => {
	const domUpdate = { hostNodeId: 'h0', graphNodeId: 'computed:a', path: [], target: { kind: 'text' }, prefix: 'press \\u0001 or \\\\u0002, then ', symbolId: 'symbol:1' };
	const own = [{ key: 'k', sets: [compiledRecordSet({ domUpdates: [domUpdate] })] }];
	const payload = { version: 1, locators: [], events: [], behaviors: [], elementHandles: [], asyncBoundaries: [], domUpdates: [domUpdate] };
	const text = JSON.stringify(encodeProtocolPayloadLists('markless/view', payload, createCompiledRecordTable(own)));
	expect(decodeProtocolPayloadLists('markless/view', JSON.parse(fillCompiledRecords(text, () => own[0]!.sets)))).toEqual(payload);
});
