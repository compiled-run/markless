import { expect, test } from 'vitest';
import { compileTsrxModule, emitPageReloadRunnerModule } from '../src/index.ts';

const SERVER = './server/reads.ts';

async function reach(source: string, serverModuleImports: readonly string[] = [SERVER]) {
	const compiled = await compileTsrxModule({
		filename: 'pages/report.tsui',
		source,
		symbols: [],
		serverModuleImports,
	});
	const kindOf = new Map(
		compiled.symbolResolver.symbols.map((symbol) => [symbol.id, symbol.kind]),
	);
	return {
		reach: compiled.serverModuleReach,
		beforeShownKinds: compiled.serverModuleReach.beforeShownSymbolIds.map((id) =>
			kindOf.get(id),
		),
	};
}

test('a computed with no input the browser can change runs only before the page is shown', async () => {
	const { reach: result, beforeShownKinds } = await reach(`
import { computed } from '@markless/core';
import { totalFor } from '${SERVER}';

export default function Report() @{
	const total = computed(async () => totalFor(2));
	<main>@try { <p>{total}</p> } @pending { <p>Loading</p> }</main>
}
`);
	expect(result.drawnInBrowser).toBe(false);
	expect(beforeShownKinds).toEqual([]);
	expect(result.pageReloads).toEqual([
		{ symbolId: expect.any(String), graphNodeId: 'computed:total' },
	]);
	expect(result.browserRunSites).toEqual([]);
});

test('a computed whose input a handler writes is browser code and names that input', async () => {
	const { reach: result } = await reach(`
import { computed, state } from '@markless/core';
import { totalFor } from '${SERVER}';

export default function Report() @{
	let rows = state(1);
	const total = computed(async () => totalFor(rows));
	<main>
		@try { <p>{total}</p> } @pending { <p>Loading</p> }
		<button onClick={() => rows++}>More</button>
	</main>
}
`);
	expect(result.beforeShownSymbolIds).toEqual([]);
	expect(result.browserRunSites).toEqual([
		expect.objectContaining({
			kind: 'async-computed-runner',
			what: expect.stringContaining('"total"'),
			runsWhen: 'it runs again in the browser when `rows` changes',
			importSources: [SERVER],
		}),
	]);
});

test('a value copied into state() is read before the page is shown; the state keeps waking', async () => {
	const { reach: result, beforeShownKinds } = await reach(`
import { computed, state } from '@markless/core';
import { sizeOf } from '${SERVER}';

export default function Report() @{
	const loaded = computed(() => sizeOf());
	let size = state(loaded);
	<main><p>{size}</p><button onClick={() => size++}>Grow</button></main>
}
`);
	expect(result.drawnInBrowser).toBe(false);
	expect(beforeShownKinds).toEqual(['sync-computed-derive']);
	expect(result.browserRunSites).toEqual([]);
});

test('a computed with no input that markup reads is browser code: the browser works out its value where it reads it', async () => {
	const { reach: result } = await reach(`
import { computed, state } from '@markless/core';
import { sizeOf } from '${SERVER}';

export default function Report() @{
	const loaded = computed(() => sizeOf());
	let open = state(false);
	<main>
		<button onClick={() => (open = !open)}>Toggle</button>
		@if (open) { <p>{loaded}</p> }
	</main>
}
`);
	expect(result.beforeShownSymbolIds).toEqual([]);
	expect(result.browserRunSites).toEqual([
		expect.objectContaining({
			kind: 'sync-computed-derive',
			runsWhen: expect.stringContaining(
				'wherever code that runs after the page wakes reads it',
			),
		}),
	]);
});

test('a body value that markup the browser redraws reads is browser code', async () => {
	const { reach: result } = await reach(`
import { state } from '@markless/core';
import { sizeOf } from '${SERVER}';

export default function Report() @{
	const size = sizeOf();
	let open = state(false);
	<main>
		<button onClick={() => (open = !open)}>Toggle</button>
		@if (open) { <p>{size}</p> }
	</main>
}
`);
	expect(result.beforeShownSymbolIds).toEqual([]);
	expect(result.browserRunSites).toEqual([
		expect.objectContaining({
			kind: 'sync-computed-derive',
			what: expect.stringContaining('the markup value'),
		}),
	]);
});

test('a read used only in the component body leaves no browser code and keeps the page off browser drawing', async () => {
	const { reach: result } = await reach(`
import { sizeOf } from '${SERVER}';

export default function Report() @{
	const size = sizeOf();
	<main><p>{size}</p></main>
}
`);
	expect(result).toMatchObject({
		drawnInBrowser: false,
		beforeShownSymbolIds: [],
		browserRunSites: [],
	});
});

test('a helper shared by a before-shown read and a handler makes the handler browser code', async () => {
	const { reach: result, beforeShownKinds } = await reach(`
import { computed, state } from '@markless/core';
import { sizeOf } from '${SERVER}';

function sizeText() {
	return 'size ' + sizeOf();
}

export default function Report() @{
	const loaded = computed(() => sizeText());
	let shown = state(loaded);
	let label = state('');
	<main><p>{shown}</p><p>{label}</p><button onClick={() => (label = sizeText())}>Show</button></main>
}
`);
	expect(beforeShownKinds).toEqual(['sync-computed-derive']);
	expect(result.browserRunSites).toEqual([
		expect.objectContaining({
			kind: 'event-handler',
			runsWhen: 'it runs in the browser when the `click` event fires',
			importSources: [SERVER],
		}),
	]);
});

test.each([
	['a function with overloads', 'function rowsOf(id: string): number;\nfunction rowsOf(id: number): number;\nfunction rowsOf(id: any) { return sizeOf(id); }', 'rowsOf(3)', 'rowsOf(4)'],
	['functions that call each other', 'function even(n) { return n ? odd(n - 1) : sizeOf(); }\nfunction odd(n) { return even(n - 1); }', 'even(3)', 'odd(3)'],
	['functions that call each other, asked the other way round', 'function odd(n) { return even(n - 1); }\nfunction even(n) { return n ? odd(n - 1) : sizeOf(); }', 'odd(3)', 'even(3)'],
	['a variable given its value later', 'let db;\ndb = sizeOf();', 'db.first()', 'db.second()'],
	['a variable a function fills', 'let db;\nfunction open() { ({ db } = sizeOf()); }', 'db.first()', 'db.second()'],
])('a server read is found through %s', async (_name, helpers, first, second) => {
	const { reach: result } = await reach(`
import { computed } from '@markless/core';
import { sizeOf } from '${SERVER}';
${helpers}
export default function Report() @{
	const one = computed(async () => ${first});
	const two = computed(async () => ${second});
	<main>@try { <p>{one}{two}</p> } @pending { <p>Loading</p> }</main>
}
`);
	expect(result.pageReloads.map((read) => read.graphNodeId)).toEqual(['computed:one', 'computed:two']);
});

test('a name another component uses for something else changes no verdict', async () => {
	const page = (prop: string) => `
import { computed, state } from '@markless/core';
import { sizeOf } from '${SERVER}';
function label(id: string) { return 'n' + id; }
function Count({ ${prop} }: { ${prop}: unknown }) @{
	<b>{${prop}}</b>
}
export function Card({ id }: { id: string }) @{
	const key = computed(() => label(id));
	const card = computed(async () => sizeOf(key));
	<div>@try { <p>{card.name}</p> } @pending { <i>wait</i> }</div>
}
export default function Report() @{
	const rows = computed(() => sizeOf());
	let list = state(rows);
	<main><Count ${prop}={list} /><Card id="a" /><button onClick={() => { list++; }}>{list}</button></main>
}
`;
	const verdict = async (prop: string) => {
		const { serverModuleReach } = await compileTsrxModule({
			filename: 'pages/report.tsui',
			source: page(prop),
			symbols: [],
			serverModuleImports: [SERVER],
			childServerReads: { refused: [] },
		});
		return serverModuleReach;
	};
	const apart = await verdict('n');
	expect(apart.browserRunSites).toEqual([]);
	expect(apart.pageReloads).toEqual([
		expect.objectContaining({ needs: { componentName: 'Card', props: ['id'] } }),
	]);
	expect(await verdict('rows')).toEqual(apart);
	expect(await verdict('label')).toEqual(apart);
	expect(await verdict('sizeOf')).toEqual(apart);
});

test('the same server import read before the page is shown and in a handler names the handler only', async () => {
	const { reach: result, beforeShownKinds } = await reach(`
import { state } from '@markless/core';
import { sizeOf } from '${SERVER}';

export default function Report() @{
	const size = sizeOf();
	let latest = state(0);
	<main><p>{size}</p><p>{latest}</p><button onClick={() => (latest = sizeOf())}>Again</button></main>
}
`);
	expect(result.drawnInBrowser).toBe(false);
	expect(beforeShownKinds).toEqual([]);
	expect(result.browserRunSites).toEqual([
		expect.objectContaining({
			kind: 'event-handler',
			what: expect.stringContaining('sizeOf()'),
		}),
	]);
});

test('an async value with no input on a page with a handler reloads from the page, so its runner never ships', async () => {
	const compiled = await compileTsrxModule({
		filename: 'pages/report.tsui',
		source: `
import { computed, state } from '@markless/core';
import { totalFor } from '${SERVER}';

export default function Report() @{
	const total = computed(async () => totalFor(2));
	let sent = state(0);
	<main>
		@try { <p>{total}</p> } @pending { <p>Loading</p> }
		<button onClick={() => sent++}>Send</button>
	</main>
}
`,
		symbols: [],
		serverModuleImports: [SERVER],
	});
	const result = compiled.serverModuleReach;
	const runner = compiled.symbolResolver.symbols.find((symbol) => symbol.kind === 'async-computed-runner');
	expect(result.beforeShownSymbolIds).toEqual([]);
	expect(result.browserRunSites).toEqual([]);
	expect(result.pageReloads).toEqual([{ symbolId: runner?.id, graphNodeId: 'computed:total' }]);
});

test('an async value whose input the browser changes stays browser code, not a page reload', async () => {
	const { reach: result } = await reach(`
import { computed, state } from '@markless/core';
import { totalFor } from '${SERVER}';

export default function Report() @{
	let jobs = state(1);
	const total = computed(async () => totalFor(jobs));
	<main>
		@try { <p>{total}</p> } @pending { <p>Loading</p> }
		<button onClick={() => jobs++}>More</button>
	</main>
}
`);
	expect(result.pageReloads).toEqual([]);
	expect(result.browserRunSites).toEqual([
		expect.objectContaining({
			kind: 'async-computed-runner',
			runsWhen: 'it runs again in the browser when `jobs` changes',
		}),
	]);
});

test('a page reload runner asks the page for its own node and imports nothing of the authored read', async () => {
	const source = emitPageReloadRunnerModule('symbol:3', 'computed:total');
	expect(source).toContain('export function symbol_3(context)');
	expect(source).toContain('marklessAskPage(context, "computed:total")');
	expect(source).toContain('from "@markless/web/fns/ask-page"');
	expect(source).not.toContain('server');
});

test('a component that uses a shared() holding a server read asks the page after a save, as one with its own read does', async () => {
	const read = `const total = computed(async () => totalFor(2));`;
	const load = `import { totalFor } from '${SERVER}';`;
	const compile = (filename: string, source: string, stores?: Awaited<ReturnType<typeof compileTsrxModule>>) =>
		compileTsrxModule({
			filename,
			source,
			symbols: [],
			serverModuleImports: [SERVER],
			...(stores && { importedModuleInterfaces: { './stores.tsui': stores.moduleGraphInterface } }),
		});
	const page = (head: string, body: string, value: string) => `
import { computed, shared, state } from '@markless/core';
${head}
export function Quiet() @{
	<p>quiet</p>
}
export default function Report() @{
	${body}
	let sent = state(0);
	<main>
		@try { <p>{${value}}</p> } @pending { <p>Loading</p> }
		<button onClick={() => sent++}>{sent}</button>
	</main>
}
`;
	const definitions = `
export const direct = shared(() => { ${read} return { total }; });
export const through = shared(() => { const inner = direct(); return { total: computed(() => inner.total) }; });
export const plain = shared(() => { const total = state(1); return { total }; });`;
	const stores = await compile(
		'src/stores.tsui',
		`import { computed, shared, state } from '@markless/core';\n${load}${definitions}`,
	);
	const verdict = async (source: string) => {
		const compiled = await compile('src/report.tsui', source, stores);
		return {
			asks: compiled.moduleGraphInterface.render.components.flatMap((component) =>
				component.asksPage ? [component.componentName] : [],
			),
			plans: compiled.runtimeDemandMaps['plain-ssr'].actions.map((action) => action.plan?.kind),
			reloads: compiled.serverModuleReach.pageReloads.length,
		};
	};
	const own = await verdict(page(load, read, 'total'));
	expect(own.asks).toEqual(['Report']);
	expect(own.reloads).toBe(1);
	for (const name of ['direct', 'through']) {
		const imported = `import { ${name} } from './stores.tsui';`;
		expect(await verdict(page(imported, `const store = ${name}();`, 'store.total')), name).toEqual(own);
	}
	expect(await verdict(page(load + definitions, 'const store = direct();', 'store.total'))).toEqual(own);
	const plain = await verdict(page(`import { plain } from './stores.tsui';`, 'const store = plain();', 'store.total'));
	expect([plain.asks, plain.reloads]).toEqual([[], 0]);
});

test('a module with no server module import gets the empty fact', async () => {
	const { reach: result } = await reach(
		`
import { computed } from '@markless/core';
import { totalFor } from '${SERVER}';

export default function Report() @{
	const total = computed(() => totalFor(2));
	<main><p>{total}</p></main>
}
`,
		[],
	);
	expect(result).toEqual({
		passId: 'server-only-props',
		drawnInBrowser: true,
		beforeShownSymbolIds: [],
		pageReloads: [],
		browserRunSites: [],
	});
});

const ADDRESS_PROPS = [
	{ exportName: 'default', propName: 'url' },
	{ exportName: 'default', propName: 'params' },
];

async function pageReach(source: string, options: { routeRoot?: boolean } = {}) {
	const compiled = await compileTsrxModule({
		filename: 'pages/report.tsui',
		source,
		symbols: [],
		serverModuleImports: [SERVER],
		serverOnlyProps: [{ exportName: 'default', propName: 'http', description: 'the request' }],
		pageAddressProps: ADDRESS_PROPS,
		routeRoot: options.routeRoot ?? true,
	});
	return { reach: compiled.serverModuleReach, diagnostics: compiled.serverOnlyProps.diagnostics };
}

const addressPage = (signature: string, body: string) => `
import { computed, state } from '@markless/core';
import { listPage } from '${SERVER}';

export default function Report(${signature}) @{
${body}
	<main>
		@try { <p>{rows}</p> } @pending { <p>Loading</p> }
		<button onClick={() => {}}>Press</button>
	</main>
}
`;

test.each([
	['url.searchParams.get(...)', '{ url }', `const rows = computed(async () => listPage(url.searchParams.get('page')));`],
	['url.search', '{ url }', 'const rows = computed(async () => listPage(url.search));'],
	['url.pathname', '{ url }', 'const rows = computed(async () => listPage(url.pathname));'],
	['params.x', '{ params }', 'const rows = computed(async () => listPage(params.id));'],
	['a renamed prop', '{ url: address }', 'const rows = computed(async () => listPage(address.search));'],
	['the props object', 'props', 'const rows = computed(async () => listPage(props.params.id));'],
	[
		'a plain computed over the address',
		'{ url }',
		`const page = computed(() => Number(url.searchParams.get('page') ?? 1));\n\tconst rows = computed(async () => listPage(page));`,
	],
])('a server read whose input is %s asks the page address and never runs in the browser', async (_, signature, body) => {
	const { reach: result } = await pageReach(addressPage(signature, body));
	expect(result.pageReloads).toEqual([{ symbolId: expect.any(String), graphNodeId: 'computed:rows' }]);
	expect(result.browserRunSites).toEqual([]);
});

test('an address input next to a plain state() input stays refused and names only the state', async () => {
	const { reach: result } = await pageReach(
		addressPage('{ url }', 'let size = state(1);\n\tconst rows = computed(async () => listPage(url.search, size));'),
	);
	expect(result.pageReloads).toEqual([]);
	expect(result.browserRunSites).toEqual([
		expect.objectContaining({
			kind: 'async-computed-runner',
			runsWhen: 'it runs again in the browser when `size` changes',
		}),
	]);
});

test('a computed that mixes the address with state is not an address input', async () => {
	const { reach: result } = await pageReach(
		addressPage(
			'{ url }',
			'let size = state(1);\n\tconst key = computed(() => url.search + size);\n\tconst rows = computed(async () => listPage(key));',
		),
	);
	expect(result.pageReloads).toEqual([]);
	expect(result.browserRunSites.map((site) => site.runsWhen)).toEqual([
		'it runs again in the browser when `key` changes',
	]);
});

test('a page that something else renders as a child has no address props', async () => {
	const { reach: result } = await pageReach(
		addressPage('{ url }', 'const rows = computed(async () => listPage(url.search));'),
		{ routeRoot: false },
	);
	expect(result.pageReloads).toEqual([]);
	expect(result.browserRunSites).toHaveLength(1);
});

test('a prop named like an address prop on a component that is not the page is browser input', async () => {
	const { reach: result } = await pageReach(`
import { computed } from '@markless/core';
import { listPage } from '${SERVER}';

function Rows({ url }) @{
	const rows = computed(async () => listPage(url.search));
	<p>@try { <span>{rows}</span> } @pending { <span>Loading</span> }</p>
}

export default function Report() @{
	<main><Rows url={new URL('https://example.com/?page=2')} /></main>
}
`);
	expect(result.pageReloads).toEqual([]);
	expect(result.browserRunSites).toHaveLength(1);
});

test('a server read of the request prop still breaks the server-only prop rule', async () => {
	const { diagnostics } = await pageReach(
		addressPage('{ http }', 'const rows = computed(async () => listPage(http.url.search));'),
	);
	expect(diagnostics.map((diagnostic) => diagnostic.code)).toContain('MARKLESS_SERVER_ONLY_PROP_BROWSER_READ');
});

test.each([
	['props', 'props.jobs', 'jobs'],
	['{ jobs }', 'jobs', 'jobs'],
	['{ jobs: list }', 'list', 'jobs'],
	['{ filter: { size } }', 'size', 'filter'],
	['{ jobs, ...rest }', 'rest.size', 'size'],
	['props', 'props', 'props'],
])('a refused read of a prop taken as %s and read as %s names `%s`', async (parameter, read, prop) => {
	const { reach: result } = await reach(`
import { computed } from '@markless/core';
import { totalFor } from '${SERVER}';

export function Report(${parameter}) @{
	const total = computed(async () => totalFor(${read}));
	<main>@try { <p>{total}</p> } @pending { <p>Loading</p> }</main>
}
`);
	expect(result.browserRunSites.map((site) => site.runsWhen)).toEqual([
		`it runs again in the browser when \`${prop}\` changes`,
	]);
});

test.each(['total', 'row'])(
	'a handler in a row named %s that calls a function reading server code is browser code',
	async (row) => {
		const { reach: result } = await reach(`
import { state } from '@markless/core';
import { total } from '${SERVER}';

export default function Report() @{
	let out = state<unknown>(0);
	const rows = [{ id: 1 }];
	function read() { return total; }
	<main><p>{out}</p>@for (const ${row} of rows; key ${row}.id) { <button onClick={() => { out = read(); }}>x</button> }</main>
}
`);
		expect(result.browserRunSites).toEqual([
			expect.objectContaining({
				kind: 'event-handler',
				what: expect.not.stringContaining('$file'),
				importSources: [SERVER],
			}),
		]);
	},
);
