import { expect, test } from 'vitest';
import { armRender, evaluatePrerenderDataComponent } from '../src/prerender/evaluator.ts';

// One component an arm places afresh that reads a shared() node: the build lists app-scoped nodes as page cells, never subtree-scoped ones.
const user = 'shared:components/account.tsrx#accountState/state:user';

function surfaceFor(scope: 'app' | 'subtree' | undefined) {
	return {
		rootComponentName: 'Avatar',
		renderData: {
			root: { componentName: 'Avatar', templateId: 'template:Avatar' },
			chunks: [
				{
					id: 'template:Avatar',
					kind: 'template',
					componentName: 'Avatar',
					statics: ['<span><!--markless-slot:0-->', '</span>'],
					hosts: [],
					slots: [
						{
							kind: 'text',
							staticIndex: 0,
							coordinate: { kind: 'comment-anchor', path: [0, 0] },
							residue: { kind: 'graph-read', graphNodeId: user, path: ['name'] },
						},
					],
				},
			],
			boundaries: [],
			repeats: [],
		},
		components: {
			Avatar: {
				name: 'Avatar',
				state: {
					version: 2,
					cells: [{ graphNodeId: user, name: 'user', valueKind: 'object' }],
					computed: [],
					sharedDefinitions: [
						{
							id: 'shared:components/account.tsrx#accountState',
							name: 'accountState',
							exportedName: 'accountState',
							...(scope ? { scope } : {}),
							version: 1,
							graphNodeIds: [user],
						},
					],
				},
				view: { version: 1, locators: [], events: [], domUpdates: [], behaviors: [], elementHandles: [] },
				rootChunkId: 'template:Avatar',
				stateGraphNodeIds: [user],
				...(scope === 'subtree' ? {} : { pageCellIds: [user] }),
				initialValues: [{ graphNodeId: user, value: { kind: 'constant', value: { name: '' } } }],
				boundaries: [],
				edges: [],
				propCellId: null,
			},
		},
		imports: {},
	};
}

function renderFresh(scope: 'app' | 'subtree' | undefined, live: ReadonlyMap<string, unknown>) {
	const reads: string[] = [];
	const graph = {
		read(graphNodeId: string, path: ReadonlyArray<string> = []) {
			reads.push(graphNodeId);
			return path.reduce<unknown>(
				(value, key) => (value as Record<string, unknown> | undefined)?.[key],
				live.get(graphNodeId),
			);
		},
	};
	const arm = armRender(surfaceFor(scope) as never, graph as never, undefined, { rootName: 'Avatar', drawnAt: 'c1:' });
	const rendered = evaluatePrerenderDataComponent({
		surface: surfaceFor(scope) as never,
		componentName: 'Avatar',
		props: {},
		idPrefix: 'c1:',
		symbolPrefix: 'c1:',
		loadSymbol: () => Promise.reject(new Error('no symbols')),
		graph: graph as never,
		requireHtml: true,
		freshInstance: true,
		arm,
	});
	return { rendered, reads, freshCellIds: arm.cellIds };
}

test('a component an arm places reads the live value of an app-scoped shared() node, under no instance path', async () => {
	for (const scope of [undefined, 'app'] as const) {
		const { rendered, reads, freshCellIds } = renderFresh(scope, new Map([[user, { name: 'ada' }]]));
		expect((await rendered).html).toBe('<span>ada</span>');
		expect(reads).not.toContain(`c1:${user}`);
		expect([...freshCellIds]).toEqual([]);
	}
});

test('a component an arm places seeds an app-scoped shared() node nothing on the page holds yet as the page node', async () => {
	const { rendered, freshCellIds } = renderFresh(undefined, new Map());
	expect((await rendered).html).toBe('<span></span>');
	expect([...freshCellIds]).toEqual([user]);
});

test('a subtree-scoped shared() node stays the placed instance its own', async () => {
	const { rendered, freshCellIds } = renderFresh('subtree', new Map([[user, { name: 'ada' }]]));
	expect((await rendered).html).toBe('<span></span>');
	expect([...freshCellIds]).toEqual([`c1:${user}`]);
});

test('a list row drawn in the browser keeps the live shared() value where the starting value is worked out by code', async () => {
	const surface = surfaceFor(undefined);
	surface.components.Avatar.initialValues = [
		{ graphNodeId: user, value: { kind: 'symbol-function', symbolId: 'symbol:user' } } as never,
	];
	const rendered = await evaluatePrerenderDataComponent({
		surface: surface as never,
		componentName: 'Avatar',
		props: {},
		idPrefix: 'c1:',
		symbolPrefix: 'c1:',
		loadSymbol: () => () => ({ name: 'start' }),
		graph: undefined,
		requireHtml: true,
		sharedSeeds: new Map([[user, { name: 'ada' }]]),
	});
	expect(rendered.html).toBe('<span>ada</span>');
	expect(rendered.state?.cells[0]).toMatchObject({ directValue: { name: 'ada' } });
});
