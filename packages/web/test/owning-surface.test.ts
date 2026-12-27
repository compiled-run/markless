import { expect, test } from 'vitest';
import type { PrerenderDataSurface } from '../src/prerender/evaluator.ts';
import { boundElementHandlesOf, projectionHandleChildren } from '../src/fns/element-handle-roster.ts';
import { childSurfaceOf } from '../src/prerender/children-projection.ts';
import { childEdgeSurface, marklessOwningSurface } from '../src/prerender/owning-surface.ts';

type Edge = { readonly childComponentName: string; readonly importSource?: string };

function surface(
	components: Readonly<Record<string, { readonly hosts: string[]; readonly edges?: Edge[] }>>,
	imports: Readonly<Record<string, PrerenderDataSurface>> = {},
): PrerenderDataSurface {
	return {
		components: Object.fromEntries(
			Object.entries(components).map(([name, { hosts, edges = [] }]) => [
				name,
				{
					name,
					hostNodeIds: hosts,
					edges: edges.map((edge, at) => ({
						...edge,
						id: `component-edge:${at}`,
						hostPrefix: `c${at}:`,
						symbolPrefix: `c${at}:`,
						props: [],
					})),
				},
			]),
		),
		imports,
	} as unknown as PrerenderDataSurface;
}

const imported = surface({ List: { hosts: ['h0', 'h1'] } });
const page = surface(
	{
		List: { hosts: ['h0', 'h1'] },
		Page: {
			hosts: ['h2'],
			edges: [
				{ childComponentName: 'List' },
				{ childComponentName: 'List', importSource: './list.tsui' },
			],
		},
	},
	{ './list.tsui': imported },
);

test("an imported child is found through its import, not the page's component of that name", () => {
	const [own, other] = page.components.Page!.edges!;
	expect(childEdgeSurface(page, own!)).toBe(page);
	expect(childEdgeSurface(page, other!)).toBe(imported);
	expect(childSurfaceOf(page)).toBe(page);
	expect(childSurfaceOf(page, './list.tsui')).toBe(imported);
});

test('a list is owned by the module that rendered its host when two modules share the name', () => {
	expect(marklessOwningSurface(page, 'List', 'c0:h1')?.surface).toBe(page);
	const other = marklessOwningSurface(page, 'List', 'c1:h1');
	expect(other?.surface).toBe(imported);
	expect(other?.symbolPrefix).toBe('c1:');
});

test('a list in the row of another list is owned by the instance that rendered its host', () => {
	const other = marklessOwningSurface(page, 'List', 'r:0:c1:h1');
	expect(other?.surface).toBe(imported);
	expect(other?.symbolPrefix).toBe('c1:');
});

test('without a host that settles it, the shortest path owns the name', () => {
	expect(marklessOwningSurface(page, 'List')?.surface).toBe(page);
	expect(marklessOwningSurface(page, 'List', 'r:1:h9')?.surface).toBe(page);
});

test('the parts a widget projects bring the element handles of the module each came from', () => {
	const part = (name: string, handle: string) => ({
		components: { [name]: { name, boundElementHandles: [handle] } },
		imports: {},
	});
	const root = {
		name: 'Page',
		edges: [
			{ id: 'e0', childComponentName: 'Root', importSource: './dialog.tsui' },
			{ id: 'e1', childComponentName: 'Title', importSource: './dialog.tsui' },
			{ id: 'e2', childComponentName: 'Title' },
		],
	};
	const placing = {
		components: { Page: root, Title: { name: 'Title', boundElementHandles: ['page/element:own'] } },
		imports: { './dialog.tsui': part('Title', 'dialog/element:title') },
		renderData: {
			chunks: [
				{
					id: 'projection',
					componentName: 'Page',
					slots: ['e1', 'e2'].map((componentEdgeId) => ({ kind: 'child-component', componentEdgeId })),
				},
			],
		},
	} as unknown as PrerenderDataSurface;
	const handles = projectionHandleChildren(placing, placing.components.Page!, 'projection').map(
		({ componentName, importSource }) =>
			boundElementHandlesOf(placing, componentName, undefined, importSource),
	);
	expect(handles).toEqual([['dialog/element:title'], ['page/element:own']]);
});
