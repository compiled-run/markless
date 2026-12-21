import { expect, test } from 'vitest';
import { compileTsrxModule, emitPageReloadRunnerModule } from '../src/index.ts';

const SERVER = './server/reads.ts';

async function reach(source: string, serverModuleImports: readonly string[] = [SERVER]) {
	const compiled = await compileTsrxModule({
		filename: 'pages/report.tsrx',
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
		filename: 'pages/report.tsrx',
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
