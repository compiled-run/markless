import { expect, test } from 'vitest';
import { createRuntimeGraph } from '@markless/runtime';
import type { PrerenderDataSurface } from '../src/prerender/evaluator.ts';
import { marklessInstanceSegments } from '../src/fns/instance-scope.ts';
import {
	ownerPlacedBy,
	ownerProp,
	ownerReboundSymbolId,
	withOwnerComputeds,
} from '../src/prerender/owner-props.ts';

const edge = (
	childComponentName: string,
	symbolPrefix: string,
	props: ReadonlyArray<object>,
	extra: object = {},
) => ({
	id: `edge:${symbolPrefix}`,
	childComponentName,
	symbolPrefix,
	hostPrefix: symbolPrefix,
	props,
	...extra,
});
const handed = (name: string, graphNodeId: string, path: ReadonlyArray<string> = []) => ({
	name,
	kind: 'graph-reference',
	graphNodeId,
	path,
});
const surface = (components: object, imports: object = {}) =>
	({ components, imports, rootComponentName: 'Page' }) as unknown as PrerenderDataSurface;

const list = {
	edges: [
		edge('Line', 'c0:', [handed('open', 'prop:props', ['open'])], {
			boundSymbols: { 'symbol:8': 'bound:symbol%3A8:1/0' },
		}),
	],
};
const page = surface(
	{
		Line: {},
		List: list,
		Shell: { edges: [edge('List', 'c3:', [handed('open', 'prop:props', ['shown'])])] },
		Page: {
			edges: [
				edge('List', 'c1:', [
					handed('open', 'state:open'),
					{ name: 'size', kind: 'serializable', value: { rows: 2 } },
				]),
				edge('List', 'c2:', [handed('open', 'computed:shut')], {
					boundSymbols: { 'bound:symbol%3A8': 'bound:symbol%3A8:2/0' },
				}),
				edge('Shell', 'c4:', [handed('shown', 'state:view', ['open'])]),
				edge('Imported', 'c5:', [handed('open', 'state:open')], {
					importSource: './list.tsrx',
				}),
			],
		},
	},
	{
		'./list.tsrx': surface({
			Imported: { edges: [edge('Table', 'c1:', [handed('open', 'prop:open')])] },
			Table: {},
		}),
	},
);

const placed = (path: string, name = 'List', on = page) =>
	ownerPlacedBy(on, name, marklessInstanceSegments(path), marklessInstanceSegments);
const at = (path: string, prop: string, name = 'List', on = page) =>
	ownerProp(placed(path, name, on), path, prop, [], (id, prefix) => prefix + id);

test('a prop of a component placed in the same file is read where its parent keeps it', () => {
	expect(at('c1:', 'open')).toEqual({ graphNodeId: 'state:open', path: [] });
	expect(at('c2:', 'open')).toEqual({ graphNodeId: 'computed:shut', path: [] });
});

test('a prop handed on by a component between them is read where the first one keeps it', () => {
	expect(at('c4:c3:', 'open')).toEqual({ graphNodeId: 'state:view', path: ['open'] });
	expect(at('c5:c1:', 'open', 'Table')).toEqual({ graphNodeId: 'state:open', path: [] });
});

test('a component placed inside a row or an island is found past that segment', () => {
	expect(at('m0:r:x:c1:', 'open')).toEqual({ graphNodeId: 'm0:state:open', path: [] });
});

test('a constant prop answers its value, and one only its parent can work out reads its own props', () => {
	expect(at('c1:', 'size')).toEqual({ value: { rows: 2 } });
	expect(at('c1:', 'label')).toEqual({ graphNodeId: 'c1:prop:props', path: ['label'] });
});

test('a symbol a row bound is the one its own list was given', () => {
	expect(ownerReboundSymbolId(placed('c2:'), 'bound:symbol%3A8:1/0')).toBe(
		'bound:symbol%3A8:2/0',
	);
	expect(ownerReboundSymbolId(placed('c1:'), 'symbol:3')).toBeUndefined();
});

test('a computed the page sent no value for is derived once, then read', async () => {
	const graph = createRuntimeGraph({
		cells: [{ graphNodeId: 'computed:shut', value: undefined }],
	});
	const derived: string[] = [];
	const render = () =>
		withOwnerComputeds(
			graph,
			[
				{
					graphNodeId: 'computed:shut',
					async: false,
					deriveSymbolId: 'symbol:1',
					dependencies: [],
				},
			] as never,
			async (record) => {
				derived.push(record.graphNodeId);
				graph.write({ graphNodeId: record.graphNodeId, path: [], value: true });
			},
			(read) => String(read('computed:shut', [])),
		);
	expect(await render()).toBe('true');
	expect(render()).toBe('true');
	expect(derived).toEqual(['computed:shut']);
});
