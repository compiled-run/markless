import { expect, test } from 'vitest';
import { createRuntimeGraphFromResumePayload } from '../src/payload-graph-construct.ts';
import { wireSyncComputedDemandRecordsWithoutLoadingCapability } from '../src/resume-sync-demand.ts';

// A page serves no value for a computed nothing shows. When markup first reads one that reads another, both derive then.
const record = (name: string, ...reads: string[]) => ({
	graphNodeId: `computed:${name}`,
	name,
	async: false,
	deriveOnRead: true as const,
	deriveSymbolId: `symbol:${name}`,
	dependencies: reads.map((graphNodeId) => ({ graphNodeId, path: [] })),
});
type Read = { readonly graph: { read: (id: string, path?: string[]) => unknown } };

for (const first of ['inner', 'outer'])
	test(`a computed first read waits for the computed it reads, when the code of the ${first} one arrives first`, async () => {
		const computed = [record('inner', 'state:n'), record('outer', 'computed:inner', 'state:n')];
		const outerDerived: unknown[] = [];
		const derives: Record<string, (context: Read) => unknown> = {
			'symbol:inner': ({ graph }) => `inner ${graph.read('state:n', [])}`,
			'symbol:outer': ({ graph }) => {
				const value = `outer of ${graph.read('computed:inner', [])}`;
				outerDerived.push(value);
				return value;
			},
		};
		const waiting: Array<() => void> = [];
		const loadSymbol = (id: string) =>
			id === `symbol:${first}`
				? derives[id]
				: new Promise((resolve) => waiting.push(() => resolve(derives[id])));
		const root = { nodeType: 1, tagName: 'MAIN', childNodes: [] };
		const graph = await createRuntimeGraphFromResumePayload({
			state: {
				version: 1,
				cells: [{ graphNodeId: 'state:n', name: 'n', valueKind: 'scalar', directValue: 1 }],
				computed,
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
				keyedRepeats: [],
				branches: [],
				asyncBoundaries: [],
			},
			root,
			loadSymbol,
		} as never);
		await wireSyncComputedDemandRecordsWithoutLoadingCapability({
			graph,
			computed,
			root,
			loadSymbol,
			elementHandles: { get: () => undefined },
			storeContainerSubscription: () => undefined,
		} as never);

		graph.read('computed:outer', []);
		await expect.poll(() => waiting.length).toBe(1);
		waiting[0]!();
		await expect.poll(() => graph.read('computed:outer', [])).toBe('outer of inner 1');
		expect(new Set(outerDerived)).toEqual(new Set(['outer of inner 1']));
	});
