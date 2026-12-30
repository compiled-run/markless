import { createRuntimeGraph } from '@markless/runtime';
import { expect, test } from 'vitest';
import { wireArmLists } from '../src/resume-arm-lists.ts';
import { wireBranches } from '../src/resume-branches.ts';
import { armCommit, registerArmRecordSet } from '../src/resume-commit-arm.ts';
import { drawnRows } from '../src/resume-drawn-rows.ts';
import type { PaintSnapshot } from '../src/resume-keyed-repeats.ts';
import type { ResumeKeyedRepeatRecord } from '../src/resume-types.ts';
import { renderSsrData } from '../src/ssr-data/renderer.ts';

// A list wired after a write adopts the rows on the page from what they were drawn from, or an old row stays for good.
const old = [{ key: 'cost' }, { key: 'speed' }];
const next = [{ key: 'tokens' }];
const list = (id = 'repeat:0', over: object = {}) =>
	({
		id,
		parentHostNodeId: 'h0',
		collectionGraphNodeId: 'state:view',
		collectionPath: ['bars'],
		rowEvents: [],
		...over,
	}) as unknown as ResumeKeyedRepeatRecord;
const records = { locators: [], events: [], behaviors: [], elementHandles: [] };
const comment = (data: string) => ({ nodeType: 8, data, isConnected: true });
const shownGraph = () => createRuntimeGraph({ cells: [{ graphNodeId: 'state:view', value: { bars: old } }] });
const write = (graph: ReturnType<typeof shownGraph>) => graph.write({ graphNodeId: 'state:view', value: { bars: next } });

test('the items a list was drawn from are read before anything is awaited', async () => {
	const graph = shownGraph();
	const painted = drawnRows(graph, [list(), list('repeat:1', { enclosingRow: {} })]);
	write(graph);
	expect([...(await painted)!.collections!]).toEqual([['repeat:0', old]]);
});

test('what the render says it drew wins over what the graph holds by then', async () => {
	const graph = shownGraph();
	write(graph);
	const painted = await drawnRows(graph, [list()], { drawn: new Map([['repeat:0', old]]) });
	expect(painted!.collections!.get('repeat:0')).toBe(old);
});

test("an arm's own value is not read from the graph, which holds none until the arm registers", async () => {
	const painted = await drawnRows(shownGraph(), [list()], { cells: [{ graphNodeId: 'state:view', value: 1 }] });
	expect(painted!.collections!.size).toBe(0);
});

test('a value the arm brings itself has moved only once it differs from the one it was drawn with', async () => {
	const graph = createRuntimeGraph({ cells: [] });
	const read = { graphNodeId: 'prop:props', path: ['columns'] };
	const row = list('repeat:0', { rowTemplate: { html: '<li></li>', attributeSlots: [{ path: [0], name: 'class', source: 'columns', reads: [read] }] } });
	const painted = await drawnRows(graph, [row], { cells: [{ graphNodeId: 'prop:props', value: { columns: 2 } }] });
	graph.write({ graphNodeId: 'prop:props', value: { columns: 2 } });
	expect(painted!.moved(read)).toBe(false);
	graph.write({ graphNodeId: 'prop:props', value: { columns: 3 } });
	expect(painted!.moved(read)).toBe(true);
});

test('a render names each list by its page id and hands over the items it drew', async () => {
	const drawn = new Map<string, ReadonlyArray<unknown>>();
	await renderSsrData({
		idPrefix: 'c0:',
		renderData: {
			root: { componentName: 'Page', templateId: 'root' },
			chunks: [
				{
					id: 'root',
					statics: ['<ul><!--markless-slot:0-->', '</ul>'],
					slots: [{ kind: 'repeat', repeatId: 'repeat:0', rowTemplateId: 'row', staticIndex: 0, coordinate: { kind: 'comment-anchor', path: [0] } }],
					hosts: [],
				},
				{ id: 'row', statics: ['<li></li>'], slots: [], hosts: [] },
			],
			repeats: [{ repeatId: 'repeat:0', collectionGraphNodeId: 'state:view', collectionPath: ['bars'], rowChunkId: 'row' }],
			boundaries: [],
		},
		read: () => old,
		drewRows: (id: string, items: ReadonlyArray<unknown>) => drawn.set(id, items),
	} as never);
	expect([...drawn]).toEqual([['c0:repeat:0', old]]);
});

test('an @if whose value moves while its new content is drawn commits that content with the items it drew', async () => {
	const graph = createRuntimeGraph({
		cells: [
			{ graphNodeId: 'state:view', value: { bars: old } },
			{ graphNodeId: 'state:isOpen', value: false },
		],
	});
	const anchors = [comment('markless:branch:b'), comment('/markless:branch:b')];
	const root = { nodeType: 1, childNodes: anchors };
	for (const anchor of anchors) Object.assign(anchor, { parentNode: root });
	const wired: unknown[] = [];
	wireBranches({
		graph,
		root,
		view: {
			keyedRepeats: [],
			branches: [
				{
					id: 'b',
					startAnchor: { strategy: 'dom-order-comment', index: 0 },
					endAnchor: { strategy: 'dom-order-comment', index: 1 },
					symbolId: 'symbol:b',
					testReads: [{ source: 'isOpen', graphNodeId: 'state:isOpen', path: [] }],
				},
			],
		},
		eventTypes: new Set(),
		elementsByHostId: new Map(),
		elementHandles: { get: () => undefined },
		storeContainerSubscription: () => {},
		loadSymbol: () => (context: { readonly arm: number }) => {
			write(graph);
			return {
				arm: context.arm,
				html: '<ul></ul>',
				armRecords: { ...records, keyedRepeats: [list()] },
				drawn: new Map([['repeat:0', old]]),
			};
		},
		prepareArmCommit: async (boundary: never, update: never) => {
			const commit = await armCommit(
				{
					root,
					graph,
					elementsByHostId: new Map(),
					disposedHosts: new Set(),
					renderHtml: () => [],
					registerKeyedRepeats: async (_: unknown, painted?: PaintSnapshot) => void wired.push(painted?.collections?.get('repeat:0')),
				} as never,
				() => {},
				{ ...(update as object), elementsByHostId: new Map([['h0', { nodeType: 1, childNodes: [] }]]) } as never,
			);
			return () => commit(boundary);
		},
	});
	graph.write({ graphNodeId: 'state:isOpen', value: true });
	await graph.flush();
	expect(graph.read('state:view', ['bars'])).toEqual(next);
	expect(wired).toEqual([old]);
});

test('content being registered hands what it was drawn from to the @if blocks inside it', async () => {
	const painted: PaintSnapshot = { moved: () => false, collections: new Map([['repeat:0', old]]) };
	let handed: unknown;
	await registerArmRecordSet(
		{
			root: { nodeType: 1, childNodes: [] },
			elementsByHostId: new Map(),
			disposedHosts: new Set(),
			registerArmBranches: async (...args: ReadonlyArray<unknown>) => void (handed = args[4]),
		} as never,
		() => {},
		{ id: 'outer', startAnchor: comment('start'), endAnchor: comment('end') } as never,
		{
			armRecords: { ...records, branches: [{ id: 'b', takenArm: 0, startAnchor: comment('b'), endAnchor: comment('/b') }] },
			painted,
		} as never,
	);
	expect(handed).toBe(painted);
});

test('a list wired with its @if keeps what the content was drawn from', async () => {
	const painted: PaintSnapshot = { moved: () => false, collections: new Map([['repeat:0', old]]) };
	const wired: unknown[] = [];
	await wireArmLists(
		{
			graph: shownGraph(),
			view: { keyedRepeats: [] },
			elementsByHostId: new Map(),
			fileHost: () => {},
			armRegistrationDeps: async () => ({ registerKeyedRepeats: async (...args: unknown[]) => void wired.push(args[1]) }),
		},
		{ id: 'b', armLists: [list()] } as never,
		0,
		[{ repeatId: 'repeat:0', parentHostPath: [0] }],
		[{ nodeType: 1, childNodes: [] }] as never,
		[],
		painted,
	);
	expect(wired).toEqual([painted]);
});
