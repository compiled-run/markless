import { expect, test } from 'vitest';
import { armRender, evaluatePrerenderDataComponent } from '../src/prerender/evaluator.ts';

// A part an arm renders together with its widget root reads the root's seed: the live graph has no node for that widget yet.
const panel = 'shared:components/panel.tsui#panelState/state:panel';

const surface = {
	rootComponentName: 'PanelPart',
	renderData: {
		root: { componentName: 'PanelPart', templateId: 'template:PanelPart' },
		chunks: [
			{
				id: 'template:PanelPart',
				kind: 'template',
				componentName: 'PanelPart',
				statics: ['<span><!--markless-slot:0-->', '</span>'],
				hosts: [],
				slots: [
					{
						kind: 'text',
						staticIndex: 0,
						coordinate: { kind: 'comment-anchor', path: [0, 0] },
						residue: { kind: 'graph-read', graphNodeId: panel, path: ['label'] },
					},
				],
			},
		],
		boundaries: [],
		repeats: [],
	},
	components: {
		PanelPart: {
			name: 'PanelPart',
			state: {
				version: 2,
				cells: [{ graphNodeId: panel, name: 'panel', valueKind: 'object' }],
				computed: [],
				sharedDefinitions: [
					{
						id: 'shared:components/panel.tsui#panelState',
						name: 'panelState',
						exportedName: 'panelState',
						scope: 'subtree',
						version: 1,
						graphNodeIds: [panel],
					},
				],
			},
			stateCellIndexes: [],
			view: { version: 1, locators: [], events: [], domUpdates: [], behaviors: [], elementHandles: [] },
			rootChunkId: 'template:PanelPart',
			stateGraphNodeIds: [],
			initialValues: [{ graphNodeId: panel, value: { kind: 'constant', value: { label: '' } } }],
			boundaries: [],
			edges: [],
			propCellId: null,
		},
	},
	imports: {},
};

async function render(fresh: boolean, live: ReadonlyMap<string, unknown>) {
	const graph = {
		read: (graphNodeId: string, path: ReadonlyArray<string> = []) =>
			path.reduce<unknown>(
				(value, key) => (value as Record<string, unknown> | undefined)?.[key],
				live.get(graphNodeId),
			),
	};
	const rendered = await evaluatePrerenderDataComponent({
		surface: surface as never,
		componentName: 'PanelPart',
		props: {},
		idPrefix: 'c0:p1:',
		symbolPrefix: 'c0:p1:',
		loadSymbol: () => Promise.reject(new Error('no symbols')),
		graph: graph as never,
		requireHtml: true,
		sharedSeeds: new Map([[panel, { label: 'seeded' }]]),
		...(fresh
			? {
					freshInstance: true as const,
					arm: armRender(surface as never, graph as never, undefined, { rootName: 'PanelPart', drawnAt: 'c0:p1:' }),
				}
			: {}),
	});
	return rendered.html;
}

test('a part rendered with its fresh widget reads the seed its root wrote in the same render', async () => {
	expect(await render(true, new Map())).toBe('<span>seeded</span>');
});

test('a part re-rendered under a live widget reads the live value', async () => {
	expect(await render(false, new Map([[panel, { label: 'live' }]]))).toBe('<span>live</span>');
});

test('a part rendered fresh under a widget already on the page reads the live value, not the seed', async () => {
	expect(await render(true, new Map([[panel, { label: 'live' }]]))).toBe('<span>live</span>');
});
