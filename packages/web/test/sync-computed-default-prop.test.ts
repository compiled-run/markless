import { expect, test } from 'vitest';
import { createRuntimeGraphFromResumePayload } from '../src/payload-graph-construct.ts';
import { wireSyncComputedDemandRecordsWithoutLoadingCapability } from '../src/resume-sync-demand.ts';

type Read = { readonly graph: { read: (id: string, path?: string[]) => unknown } };

// `kind` is a prop with a default: a handler can reach it through another computed, so it is kept current, but no value is served for it.
test('a computed read when shown works out one kept current that the page carries no value for', async () => {
	const symbols: Record<string, (context: Read) => unknown> = {
		'symbol:kind': ({ graph }) => graph.read('prop:props', ['kind']) ?? '',
		'symbol:waiting': ({ graph }) => !!graph.read('computed:kind', []) && !graph.read('state:answered', []),
		'symbol:empty': ({ graph }) => graph.read('state:opened', []) && !graph.read('computed:waiting', []),
	};
	const loadSymbol = (symbolId: string) => symbols[symbolId];
	const root = { nodeType: 1, tagName: 'MAIN', childNodes: [] };
	const cell = (graphNodeId: string, directValue: unknown) => ({ graphNodeId, name: graphNodeId, valueKind: 'scalar', directValue });
	const graph = await createRuntimeGraphFromResumePayload({
		state: {
			version: 1,
			cells: [cell('prop:props', { kind: 'given' }), cell('state:opened', false), cell('state:answered', false)],
			computed: [],
			sharedDefinitions: [],
			storage: [],
		},
		view: {
			version: 1,
			locators: [],
			events: [],
			domUpdates: [],
			behaviors: [],
			elementHandles: [],
			asyncBoundaries: [],
			asyncRunners: {},
		},
		root,
		loadSymbol,
	} as never);
	const record = (name: string, dependencies: ReadonlyArray<readonly [string, ...string[]]>, deriveOnRead?: true) => ({
		graphNodeId: `computed:${name}`,
		name,
		async: false,
		deriveSymbolId: `symbol:${name}`,
		dependencies: dependencies.map(([graphNodeId, ...path]) => ({ graphNodeId, path })),
		...(deriveOnRead && { deriveOnRead }),
	});
	await wireSyncComputedDemandRecordsWithoutLoadingCapability({
		graph,
		computed: [
			record('kind', [['prop:props', 'kind']]),
			record('waiting', [['computed:kind'], ['state:answered']], true),
			record('empty', [['state:opened'], ['computed:waiting']], true),
		],
		root,
		loadSymbol,
		elementHandles: { get: () => undefined },
		storeContainerSubscription() {},
	} as never);
	const shown: unknown[] = [];
	graph.subscribe({ id: 'paint', graphNodeId: 'computed:empty', path: [], run: (value: unknown) => void shown.push(value) });
	const write = async (graphNodeId: string, value: unknown) => {
		graph.write({ graphNodeId, path: [], value });
		for (let turn = 0; turn < 4; turn++) await graph.flush();
	};
	await write('state:opened', true);
	expect(graph.read('computed:waiting', [])).toBe(true);
	expect(shown).not.toContain(true);
	await write('state:answered', true);
	expect(shown.at(-1)).toBe(true);
	await write('prop:props', { kind: undefined });
	expect(graph.read('computed:kind', [])).toBe('');
});
