import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';
import { SERVER_ONLY_PROP_BROWSER_READ_CODE } from '../src/passes/server-only-props.ts';

// `a?.b`, `a!.b` and `(a as T).b` read the graph path `a.b`, in a condition as in text. Left unresolved, the server
// evaluates the authored text, which names a local the render function does not have.
async function branchOf(condition: string) {
	const compiled = await compileTsrxModule({
		filename: 'src/Page.tsrx',
		source: `import { computed, state } from '@markless/core';

type Note = { status: string };

export default function Page() @{
	const page = computed(async () => ({ note: null as Note | null, open: true }));
	let picked = state<Note | null>(null);
	@try {
		<main>@if (${condition}) { <b>shown</b> }</main>
	} @pending {
		<p>loading</p>
	}
}`,
		symbols: [],
	});
	const errors = [
		...compiled.semanticGraph.diagnostics,
		...compiled.publicRenderPlan.diagnostics,
		...compiled.symbolModules.diagnostics,
	].filter((entry) => entry.severity === 'error');
	expect(errors).toEqual([]);
	const [branch] = compiled.renderData.branches;
	return { branch };
}

const PATHS = {
	'page.note?.status': 'computed:page',
	'page.note!.status': 'computed:page',
	'page?.note?.status': 'computed:page',
	'(page.note as Note).status': 'computed:page',
	'picked?.status': 'state:picked',
	'picked!.status': 'state:picked',
} as const;

for (const [condition, graphNodeId] of Object.entries(PATHS)) {
	test(`@if (${condition}) reads ${graphNodeId}`, async () => {
		const { branch } = await branchOf(condition);
		expect(branch?.testReads).toEqual([
			{ graphNodeId, path: graphNodeId === 'computed:page' ? ['note', 'status'] : ['status'] },
		]);
		// What the author wrote is what a message quotes.
		expect(branch?.testSource).toBe(condition);
	});
}

test.each([
	['picked!.tags[0]', ['tags', '0']],
	['picked!.tags![0]', ['tags', '0']],
	["picked!['aria-label']", ['aria-label']],
])('@if (%s) reads the member its index names', async (condition, path) => {
	const { branch } = await branchOf(condition);
	expect(branch?.testReads).toEqual([{ graphNodeId: 'state:picked', path }]);
});

for (const condition of ['!page.note!.status', '!page.note?.status', "page.note!.status === 'hot'", 'page.open && picked!.status', '!(page.note as Note).status'])
	test(`@if (${condition}) reads through one computed`, async () => {
		const { branch } = await branchOf(condition);
		expect(branch?.testComputedGraphNodeId).toMatch(/^computed:templateExpression:/);
	});

for (const [place, markup] of Object.entries({
	text: "<b>{page.note!.status === 'hot' ? 'x' : 'y'}</b>",
	'an attribute': "<b class={page.note!.status === 'hot' ? 'x' : 'y'}>t</b>",
}))
	test(`${place} may read past a non-null assertion inside a longer expression`, async () => {
		const compiled = await compileTsrxModule({
			filename: 'src/Page.tsrx',
			source: `import { computed } from '@markless/core';

type Note = { status: string };

export default function Page() @{
	const page = computed(async () => ({ note: { status: 'hot' } as Note | null }));
	@try { ${markup} } @pending { <p>loading</p> }
}`,
			symbols: [],
		});
		expect([
			...compiled.publicRenderPlan.diagnostics,
			...compiled.symbolModules.diagnostics,
		]).toEqual([]);
		const derive = compiled.symbolModules.modules.find((module) => /derive/.test(module.kind));
		expect(derive?.source).toContain('context.graph.read("computed:page", ["value", "note", "status"])');
	});

test.each([
	'(http.locals as { id: string }).id',
	'`Hi ${(http.locals as { id: string }).id}`',
	"(http.locals as { id: string }).id + '!'",
	'(http.locals as { id: string }).id.trim()',
])('text that reads a server-only prop through a cast stays with the server: %s', async (read) => {
	const compiled = await compileTsrxModule({
		filename: 'pages/visitor.tsrx',
		routeRoot: true,
		source: `import { computed } from '@markless/core';

export default function Visitor({ http }: { http: { locals: object } }) @{
	const data = computed(async () => ({ ready: 'yes' }));
	@try { <div><p>{${read}}</p><p>{data.ready}</p></div> } @pending { <p>waiting</p> }
}`,
		symbols: [],
		serverOnlyProps: [{ exportName: 'default', propName: 'http', description: 'the request' }],
	});
	expect(
		collectTsrxModuleDiagnostics(compiled).filter(
			(diagnostic) => diagnostic.code === SERVER_ONLY_PROP_BROWSER_READ_CODE,
		),
	).toEqual([]);
});

test.each([
	['page.note!.status', ['note', 'status']],
	['page.note?.status', ['note', 'status']],
	['page!.note!.status', ['note', 'status']],
	['page.note.status', ['note', 'status']],
])('a component prop written `%s` follows the same path', async (read, path) => {
	const { semanticGraph } = await compileTsrxModule({
		filename: 'src/Page.tsrx',
		source: `import { computed } from '@markless/core';

type Note = { status: string };

function Badge({ status }: { status: string | undefined }) @{
	<b>{status}</b>
}

export default function Page() @{
	const page = computed(async () => ({ note: null as Note | null }));
	@try {
		<main><Badge status={${read}} /></main>
	} @pending {
		<p>loading</p>
	}
}`,
		symbols: [],
	});
	expect(semanticGraph.diagnostics.filter((entry) => entry.severity === 'error')).toEqual([]);
	expect(semanticGraph.componentEdges.flatMap((edge) => edge.props)).toMatchObject([
		{ name: 'status', kind: 'graph-reference', graphNodeId: 'computed:page', path },
	]);
});
