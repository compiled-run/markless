import { expect, test } from 'vitest';
import { ASYNC_BOUNDARY_ARM } from '@markless/serializer';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';
import { collectSsrAsyncRunners } from '../src/passes/public-render/html.ts';

const boundarySource = `
import { computed, state } from '@markless/core';

export function ReleaseFeed() @{
	let density = state('comfortable');
	const feed = computed(async () => ({
		releases: [{ id: 'r1', title: 'First' }],
	}));

	<main>
		@try {
			<section data-density={density}>
				<ul>@for (const release of feed.releases; key release.id) {
					<li>{release.title}</li>
				}</ul>
			</section>
		} @pending { <p>Loading</p> } @catch { <p>Failed</p> }
	</main>
}
`;

test('browser arm render, SSR runner, and settle symbol agree on one boundary graph node', async () => {
	const filename = 'src/ReleaseFeed.tsui';
	const result = await compileTsrxModule({ filename, source: boundarySource, symbols: [] });
	const boundaryId = result.semanticGraph.asyncBoundaries[0]?.id;
	const browserGraphNodeId = result.renderData.boundaries.find(
		(boundary) => boundary.boundaryId === boundaryId,
	)?.runnerGraphNodeId;
	const ssrGraphNodeId = collectSsrAsyncRunners({
		source: { filename, source: boundarySource },
		semanticGraph: result.semanticGraph,
		publicRenderPlan: result.publicRenderPlan,
		symbolResolver: result.symbolResolver,
		captureAnalysis: result.captureAnalysis,
		protocolState: result.protocolState,
		protocolView: result.protocolView,
	}).get(boundaryId!)?.graphNodeId;
	const settleGraphNodeId = result.symbolResolver.symbols.find(
		(symbol) => symbol.kind === 'async-boundary-update' && symbol.boundaryId === boundaryId,
	)?.graphNodeId;
	const emittedBoundary = result.protocolView.asyncBoundaries.find(
		(boundary) => boundary.id === boundaryId,
	);

	// Re-deriving SSR from the first template read would select this plain state
	// read and drop the runner. Keeping the trap explicit makes the agreement
	// assertion fail if that old direction returns.
	expect(
		result.semanticGraph.templateReads.find((read) => read.asyncBoundaryId === boundaryId)
			?.source,
	).toBe('density');
	expect({
		browserGraphNodeId,
		ssrGraphNodeId,
		settleGraphNodeId,
		protocolGraphNodeId: emittedBoundary?.runnerGraphNodeId,
		initiallyServedArm: emittedBoundary?.initiallyServedArm,
	}).toEqual({
		browserGraphNodeId: 'computed:feed',
		ssrGraphNodeId: 'computed:feed',
		settleGraphNodeId: 'computed:feed',
		protocolGraphNodeId: 'computed:feed',
		initiallyServedArm: ASYNC_BOUNDARY_ARM.pending,
	});
});

test('boundary runner agreement is structural across alternate names and markup', async () => {
	const filename = 'src/KilnRoster.tsui';
	const source = `
import { computed, state } from '@markless/core';
export function KilnRoster() @{
	let finish = state('matte');
	const roster = computed(async () => ({ members: [{ key: 'm1', name: 'Ada' }] }));
	<article>@try {
		<div><h1 data-finish={finish}>Kiln roster</h1><ol>@for (const member of roster.members; key member.key) {<li class="maker">{member.name}</li>}</ol></div>
	} @pending { <i>Heating</i> } @catch { <b>Cold</b> }</article>
}
`;
	const result = await compileTsrxModule({ filename, source, symbols: [] });
	const boundaryId = result.semanticGraph.asyncBoundaries[0]?.id;
	const browserGraphNodeId = result.renderData.boundaries.find(
		(boundary) => boundary.boundaryId === boundaryId,
	)?.runnerGraphNodeId;
	const ssrGraphNodeId = collectSsrAsyncRunners({
		source: { filename, source },
		semanticGraph: result.semanticGraph,
		publicRenderPlan: result.publicRenderPlan,
		symbolResolver: result.symbolResolver,
		captureAnalysis: result.captureAnalysis,
		protocolState: result.protocolState,
		protocolView: result.protocolView,
	}).get(boundaryId!)?.graphNodeId;
	const settleGraphNodeId = result.symbolResolver.symbols.find(
		(symbol) => symbol.kind === 'async-boundary-update' && symbol.boundaryId === boundaryId,
	)?.graphNodeId;

	expect({ browserGraphNodeId, ssrGraphNodeId, settleGraphNodeId }).toEqual({
		browserGraphNodeId: 'computed:roster',
		ssrGraphNodeId: 'computed:roster',
		settleGraphNodeId: 'computed:roster',
	});
});

test('a boundary with no authored sync gate and two async reads settles on one minted gate', async () => {
	const result = await compileTsrxModule({
		filename: 'src/CompassCard.tsui',
		source: `
import { computed } from '@markless/core';
export function CompassCard() @{
	const east = computed(async () => ({ label: 'east' }));
	const west = computed(async () => ({ label: 'west' }));
	<main>@try { <p>{east.label}-{west.label}</p> } @pending { <p>Loading</p> } @catch { <p>Failed</p> }</main>
}
`,
		symbols: [],
	});

	const boundaryId = result.semanticGraph.asyncBoundaries[0]?.id;
	const gateGraphNodeId = result.semanticGraph.asyncBoundaries[0]?.gateGraphNodeId;
	expect(gateGraphNodeId).toBeDefined();
	expect(
		result.symbolResolver.symbols.find(
			(symbol) => symbol.kind === 'async-boundary-update' && symbol.boundaryId === boundaryId,
		)?.graphNodeId,
	).toBe(gateGraphNodeId);
	expect(
		collectTsrxModuleDiagnostics(result).filter((diagnostic) => diagnostic.severity === 'error'),
	).toEqual([]);
});

test('a list a function of the component returns runs its boundary from the async value the function reads', async () => {
	const result = await compileTsrxModule({
		filename: 'src/ReturnedCollection.tsui',
		source: `
import { computed } from '@markless/core';
export function ReturnedCollection() @{
	const rows = computed(async () => [{ id: 'r1', title: 'First' }]);
	const selectRows = () => rows;
	<main>@try { <ul>@for (const row of selectRows(); key row.id) {<li>{row.title}</li>}</ul> } @pending { <p>Loading</p> } @catch { <p>Failed</p> }</main>
}
`,
		symbols: [],
	});
	const boundary = result.symbolResolver.symbols.find(({ kind }) => kind === 'async-boundary-update');
	const runner = result.semanticGraph.graphBindings.find(({ id }) => id === boundary?.graphNodeId);
	expect(runner?.dependencies?.map(({ graphNodeId }) => graphNodeId)).toEqual(['computed:rows']);
	expect(collectTsrxModuleDiagnostics(result).filter(({ severity }) => severity === 'error')).toEqual([]);
});

test('a supported boundary with no resolvable async runner fails loudly', async () => {
	const result = await compileTsrxModule({
		filename: 'src/CalledCollection.tsui',
		source: `
import { computed, state } from '@markless/core';
export function CalledCollection() @{
	let asked = state(0);
	const rows = computed(async () => [{ id: 'r1', title: 'First' }]);
	const selectRows = () => { asked += 1; return rows; };
	<main>@try { <ul>@for (const row of selectRows(); key row.id) {<li>{row.title}</li>}</ul> } @pending { <p>Loading</p> } @catch { <p>Failed</p> }</main>
}
`,
		symbols: [],
	});

	const boundaryId = result.semanticGraph.asyncBoundaries[0]?.id;
	expect(result.renderData.boundaries).toContainEqual(
		expect.objectContaining({ boundaryId }),
	);
	expect(
		result.symbolResolver.symbols.some(
			(symbol) => symbol.kind === 'async-boundary-update' && symbol.boundaryId === boundaryId,
		),
	).toBe(false);
	expect(collectTsrxModuleDiagnostics(result)).toEqual(
		expect.arrayContaining([
			expect.objectContaining({
				code: 'MARKLESS_PUBLIC_RENDER_GATE_PLAN_DISAGREEMENT',
				severity: 'error',
			}),
		]),
	);
});
