import { expect, test } from 'vitest';
import {
	childrenProjectionChain,
	childrenWidgetRootPath,
} from '../src/prerender/children-projection.ts';
import type { PrerenderDataSurface } from '../src/prerender/evaluator.ts';

const DEPTH = 12;
const FAMILY = 'shared:src/box.tsui#box';

// Each component places two others around fixed text, and its own children inside `around` nested ones.
function surface(around: number) {
	const asked: string[] = [];
	const names = Array.from({ length: DEPTH }, (_, at) => `C${at}`);
	const place = (name: string, edge: string) => ({
		kind: 'child-component',
		componentEdgeId: `${name}:${edge}`,
		projectionChunkId: `${name}:${edge}`,
	});
	const children = {
		kind: 'text',
		residue: { kind: 'graph-read', graphNodeId: 'prop:props', path: ['children'] },
	};
	const chunks = names.flatMap((name) => {
		const nested = Array.from({ length: around }, (_, at) => `in${at}`);
		const chunk = (id: string, kind: string, slots: unknown[]) => ({
			id,
			kind,
			componentName: name,
			statics: [],
			slots,
		});
		return [
			chunk(`template:${name}`, 'template', [
				place(name, 'a'),
				place(name, 'b'),
				nested[0] ? place(name, nested[0]) : children,
			]),
			chunk(`${name}:a`, 'component-projection', []),
			chunk(`${name}:b`, 'component-projection', []),
			...nested.map((edge, at) =>
				chunk(`${name}:${edge}`, 'component-projection', [
					nested[at + 1] ? place(name, nested[at + 1]!) : children,
				]),
			),
		];
	});
	const components = Object.fromEntries([
		...names.map((name, at) => [
			name,
			{
				name,
				rootChunkId: `template:${name}`,
				edges: [
					'a',
					'b',
					...Array.from({ length: around }, (_, index) => `in${index}`),
				].map((edge) => ({
					id: `${name}:${edge}`,
					childComponentName: names[at + 1] ?? 'Root',
					symbolPrefix: `${edge}:`,
				})),
			},
		]),
		[
			'Root',
			{
				name: 'Root',
				state: {
					cells: [{ graphNodeId: `${FAMILY}/state:own` }],
					sharedDefinitions: [{ id: FAMILY, scope: 'subtree' }],
				},
			},
		],
	]);
	return {
		asked,
		surface: {
			renderData: { chunks },
			imports: {},
			components: new Proxy(components, {
				get(target, name) {
					asked.push(String(name));
					return target[String(name)];
				},
			}),
		} as unknown as PrerenderDataSurface,
	};
}

test('a component that places its own children in nothing asks no component beside them', () => {
	const { surface: page, asked } = surface(0);
	expect(childrenProjectionChain(page, 'C0')).toEqual([]);
	expect(asked).toEqual(['C0']);
});

test('nested components that hold the children are asked once a level, innermost first', () => {
	const { surface: page, asked } = surface(2);
	expect(childrenWidgetRootPath(page, 'C0')).toBe('in1:'.repeat(DEPTH));
	expect(asked.length).toBeLessThan(DEPTH * DEPTH * 4);
});
