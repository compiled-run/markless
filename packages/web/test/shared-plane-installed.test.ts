import { afterEach, expect, test } from 'vitest';
import { installMarklessSharedPlane } from '../src/fns/shared-plane.ts';
import { createRuntimeGraphFromStatePayload, type SharedPlaneHost } from '../src/payload-graph-construct.ts';

afterEach(() => {
	delete (globalThis as SharedPlaneHost).__marklessSharedPlane;
});

const state = {
	version: 1,
	cells: [{ graphNodeId: 'shared:store/state:count', name: 'count', valueKind: 'number', directValue: 3 }],
	computed: [],
	sharedDefinitions: [
		{
			id: 'shared:store',
			name: 'store',
			version: 0,
			graphNodeIds: ['shared:store/state:count'],
			returnProperties: [{ kind: 'graph', name: 'count', graphNodeId: 'shared:store/state:count', path: [] }],
		},
	],
	storage: [],
} as never;

test('a page with a shared() definition builds its graph with the installed code, and is refused without it', async () => {
	await expect(createRuntimeGraphFromStatePayload(state)).rejects.toThrow('MARKLESS_SHARED_PLANE_MISSING');

	installMarklessSharedPlane();
	const graph = await createRuntimeGraphFromStatePayload(state);
	expect(graph.readShared('shared:store', 'count')).toBe(3);
	expect(graph.writeShared({ definitionId: 'shared:store', propertyName: 'count', value: 4 })).toBe(true);
	expect(graph.takeSharedPatches!()).toHaveLength(1);
});

test('a page without a definition builds its graph without the shared() methods', async () => {
	const { createRuntimeGraph } = await import('@markless/runtime');
	const graph = createRuntimeGraph({ cells: [{ graphNodeId: 'state:n', value: 1 }], sharedDefinitions: [] });
	expect(graph).not.toHaveProperty('readShared');
	expect(graph.listSharedDefinitions).toBeUndefined();
	expect(graph.read('state:n')).toBe(1);
});
