import { expect, test } from 'vitest';
import { compileTsrxModule, derivesFromPageQuery } from '../src/index.ts';
import { linkedRenderDataBoundarySymbols } from '../src/passes/link/interface-link.ts';
import { UNLINKED_RENDER } from './support/unlinked-render.ts';

// An @if a prop decides, holding a component with state of its own: rebuilt from nothing the build wrote, so it renders in the browser once a caller changes the prop.

const PANEL = `
import { state } from '@markless/core';

function Tally({ label }) @{
	let hits = state(0);
	<em onClick={() => hits = hits + 1}>{label}{hits}</em>
}

export function Panel({ open, label }) @{
	<section>
		@if (open) { <Tally label={label} /> }
	</section>
}
`;

type Changing = NonNullable<Parameters<typeof compileTsrxModule>[0]['changingProps']>;

const compile = (changingProps?: Changing, source = PANEL) =>
	compileTsrxModule({ filename: 'src/panel.tsrx', source, symbols: [], ...(changingProps && { changingProps }) });

type Compiled = Awaited<ReturnType<typeof compile>>;

const codes = (compiled: Compiled) =>
	compiled.symbolModules.diagnostics.map(({ code, severity }) => `${severity} ${code}`);

function linked(compiled: Compiled) {
	return linkedRenderDataBoundarySymbols({
		compiled,
		link: {},
		clientLink: true,
		renderDataId: 'virtual:render-data',
		resolverId: 'virtual:resolver',
		symbolModuleId: (symbolId) => `virtual:symbol:${symbolId}`,
		boundaryExportName: (index) => `boundaryUpdate${String(index)}`,
		branchExportName: (index) => `branchUpdate${String(index)}`,
	});
}

test('with no caller changing the prop, the branch only says it could render in the browser', async () => {
	const compiled = await compile();
	expect(compiled.symbolModules.propDecidedBranches?.map((branch) => branch.browserRender)).toEqual(['available']);
	expect(compiled.symbolModules.armEscalationCandidates).toBeUndefined();
	expect(codes(compiled)).toEqual(['warning MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED']);
	expect(linked(compiled)).toEqual([]);
	expect(compiled.protocolView.branches?.[0]).not.toHaveProperty('escalates');
});

test('with a caller changing it, the branch ships a flip and warns that its content starts fresh', async () => {
	const compiled = await compile({ Panel: ['open'] });
	expect(compiled.symbolModules.propDecidedBranches?.map((branch) => branch.browserRender)).toEqual(['linked']);
	expect(codes(compiled)).toContain('warning MARKLESS_BRANCH_ARM_RENDERS_IN_BROWSER');
	expect(codes(compiled).filter((code) => code.startsWith('error'))).toEqual([]);
	// The empty planned sets are what an instance whose caller passes a constant wires its served content by.
	const empty = { events: [], domUpdates: [], behaviors: [], elementHandles: [] };
	expect(compiled.protocolView.branches?.[0]).toMatchObject({ escalates: true, armRecords: [empty, empty] });
	const [flip] = linked(compiled);
	expect(flip?.module.source).toContain('marklessPlacedBranchArm(rendered, context.graph');
	// Its props come by the routes on its branch record, so no edge binds it.
	expect(compiled.captureAnalysis.extractedSymbols.find(({ symbolId }) => symbolId === flip?.row.id)?.captureSlots).toEqual([]);
});

test('a changed prop that decides no @if, or another component of that name of prop, compiles as with no caller', async () => {
	const alone = JSON.stringify(await compile());
	expect(JSON.stringify(await compile({ Panel: ['label'] }))).toBe(alone);
	expect(JSON.stringify(await compile({ Tally: ['open'] }))).toBe(alone);
});

test('a page this compile cannot render again keeps the branch refusable', async () => {
	const compiled = await compile({ Panel: ['open'] }, PANEL + UNLINKED_RENDER);
	expect(compiled.symbolModules.propDecidedBranches?.map((branch) => branch.browserRender)).toEqual(['available']);
	expect(linked(compiled)).toEqual([]);
});

test('a dev compile, which knows no caller, renders it for any of them', async () => {
	const compiled = await compile(true);
	expect(compiled.symbolModules.propDecidedBranches?.map((branch) => branch.browserRender)).toEqual(['linked']);
});

test('a prop only an imported component in the content is handed is served once a caller opens the content', async () => {
	const imported = `
import { Tag } from './tag.tsrx';

export function Panel({ open, owner }) @{
	<section>
		@if (open) { <Tag owner={owner} /> }
	</section>
}
`;
	const served = async (changingProps?: Changing) =>
		/"\w+Keys":\["owner"\]/.test((await compile(changingProps, imported)).publicRenderModule.ssrModuleSource);
	expect(await served()).toBe(false);
	expect(await served({ Panel: ['open'] })).toBe(true);
});

test("a page's query is a value that changes, through any computeds that read it; its path is not", async () => {
	const { semanticGraph } = await compileTsrxModule({
		filename: 'pages/people.tsrx',
		routeRoot: true,
		symbols: [],
		source: `
import { computed } from '@markless/core';

function Results({ query, open, path, other }) @{ <p>{query}{open}{path}{other}</p> }

export default function People({ url, params }) @{
	const wanted = computed(() => url.searchParams.get('name') ?? '');
	const where = computed(() => url.pathname);
	<main><Results query={wanted} open={wanted === 'all'} path={where} other={params.id} /></main>
}
`,
	});
	const props = semanticGraph.componentEdges[0]!.props;
	expect(
		props.flatMap((prop) =>
			prop.kind === 'graph-reference' && derivesFromPageQuery(prop.graphNodeId, prop.path, 'People', semanticGraph)
				? [prop.name]
				: [],
		),
	).toEqual(['query', 'open']);
});

const WIDGET = `
import { shared, state } from '@markless/core';

const pick = shared(() => {
	const own = state({ value: 'none' });
	return { ...own };
}, { scope: 'subtree' });

function Root({ children }) @{
	const own = pick();
	<div class={own.value}>{children}</div>
}

function Part() @{
	const own = pick();
	<em onClick={() => own.value = 'one'}>{own.value}</em>
}

function Both() @{
	<Root><Part /></Root>
}

export function Panel({ open }) @{
	<section>
		@if (open) { <Both /> }
	</section>
}
`;

test('content that starts a shared widget renders in the browser, and says so before a caller is known', async () => {
	const branches = async (changingProps?: Changing) =>
		(await compile(changingProps, WIDGET)).symbolModules.propDecidedBranches?.map(({ browserRender, rootsWidgets }) => [browserRender, rootsWidgets]);
	expect(await branches()).toEqual([['available', true]]);
	expect(await branches({ Panel: ['open'] })).toEqual([['linked', true]]);
	const plain = await compile();
	expect(plain.symbolModules.propDecidedBranches?.[0]).not.toHaveProperty('rootsWidgets');
});
