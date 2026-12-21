import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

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
	expect(beforeShownKinds).toEqual(['async-computed-runner']);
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

test('an async value with no input re-asks after a handler on the page saves, so it stays browser code', async () => {
	const { reach: result } = await reach(`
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
`);
	expect(result.beforeShownSymbolIds).toEqual([]);
	expect(result.browserRunSites).toEqual([
		expect.objectContaining({
			kind: 'async-computed-runner',
			runsWhen: expect.stringContaining('after a handler on the page saves'),
		}),
	]);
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
		browserRunSites: [],
	});
});

const SAVING_CHILD = `
import { state } from '@markless/core';

export function SaveButton() @{
	let status = state('idle');
	<button onClick={async () => { await fetch('/api/save', { method: 'POST' }); status = 'saved'; }}>{status}</button>
}
`;

const READING_CHILD = `
import { computed } from '@markless/core';
import { totalFor } from '../server/reads.ts';

export function TotalPanel() @{
	const total = computed(async () => totalFor(2));
	<section>@try { <p>{total}</p> } @pending { <p>Loading</p> }</section>
}
`;

async function compileFile(
	filename: string,
	source: string,
	options: {
		readonly serverModuleImports?: readonly string[];
		readonly imports?: Readonly<Record<string, Awaited<ReturnType<typeof compileTsrxModule>>>>;
	} = {},
) {
	return compileTsrxModule({
		filename,
		moduleId: filename,
		source,
		symbols: [],
		...(options.serverModuleImports
			? { serverModuleImports: options.serverModuleImports }
			: {}),
		...(options.imports
			? {
					importedModuleInterfaces: Object.fromEntries(
						Object.entries(options.imports).map(([specifier, compiled]) => [
							specifier,
							compiled.moduleGraphInterface,
						]),
					),
				}
			: {}),
	});
}

test('a handler in a component of another file the page renders makes a no-input server read browser code, and the reason names it', async () => {
	const child = await compileFile('components/save-button.tsrx', SAVING_CHILD);
	expect(child.moduleGraphInterface.render.components[0]?.pageHandler).toEqual({
		componentName: 'SaveButton',
		file: 'components/save-button.tsrx',
	});
	const page = await compileFile(
		'pages/report.tsrx',
		`
import { computed } from '@markless/core';
import { totalFor } from '${SERVER}';
import { SaveButton } from '../components/save-button.tsrx';

export default function Report() @{
	const total = computed(async () => totalFor(2));
	<main>@try { <p>{total}</p> } @pending { <p>Loading</p> }<SaveButton /></main>
}
`,
		{ serverModuleImports: [SERVER], imports: { '../components/save-button.tsrx': child } },
	);
	expect(page.serverModuleReach.beforeShownSymbolIds).toEqual([]);
	expect(page.serverModuleReach.browserRunSites).toEqual([
		expect.objectContaining({
			kind: 'async-computed-runner',
			runsWhen:
				'it runs again in the browser after a handler on the page saves (refresh after a save), and `SaveButton` (components/save-button.tsrx) has a handler',
		}),
	]);
});

test('a file whose no-input server read has no handler beside it publishes the read for the page that renders it', async () => {
	const child = await compileFile('components/total-panel.tsrx', READING_CHILD, {
		serverModuleImports: ['../server/reads.ts'],
	});
	expect(child.serverModuleReach.beforeShownSymbolIds).toHaveLength(1);
	expect(child.moduleGraphInterface.render.components[0]?.serverReadsBeforeShown).toEqual([
		{
			componentName: 'TotalPanel',
			file: 'components/total-panel.tsrx',
			what: 'the async computed "total" (`async () => totalFor(2)`)',
			importSources: ['../server/reads.ts'],
		},
	]);
});

test.each([
	[
		'its own handler',
		`
import { state } from '@markless/core';
import { TotalPanel } from '../components/total-panel.tsrx';

export default function Report() @{
	let sent = state(0);
	<main><TotalPanel /><button onClick={() => sent++}>Send</button></main>
}
`,
		'`Report` (pages/report.tsrx) has a handler',
	],
	[
		'a handler in a sibling from a third file',
		`
import { TotalPanel } from '../components/total-panel.tsrx';
import { SaveButton } from '../components/save-button.tsrx';

export default function Report() @{
	<main><TotalPanel /><SaveButton /></main>
}
`,
		'`SaveButton` (components/save-button.tsrx) has a handler',
	],
])(
	'a page that renders a server read from another file and has %s reports the read as re-run after a save, naming the component with the handler',
	async (_, source, holder) => {
		const reader = await compileFile('components/total-panel.tsrx', READING_CHILD, {
			serverModuleImports: ['../server/reads.ts'],
		});
		const saver = await compileFile('components/save-button.tsrx', SAVING_CHILD);
		const page = await compileFile('pages/report.tsrx', source, {
			imports: {
				'../components/total-panel.tsrx': reader,
				'../components/save-button.tsrx': saver,
			},
		});
		expect(page.serverModuleReach.readsAfterSave).toEqual([
			{
				read: {
					componentName: 'TotalPanel',
					file: 'components/total-panel.tsrx',
					what: 'the async computed "total" (`async () => totalFor(2)`)',
					importSources: ['../server/reads.ts'],
				},
				runsWhen: `it runs again in the browser after a handler on the page saves (refresh after a save), and ${holder}`,
			},
		]);
	},
);

test('a page that renders a server read from another file and no handler anywhere passes the read on and refuses nothing', async () => {
	const reader = await compileFile('components/total-panel.tsrx', READING_CHILD, {
		serverModuleImports: ['../server/reads.ts'],
	});
	const page = await compileFile(
		'pages/report.tsrx',
		`
import { TotalPanel } from '../components/total-panel.tsrx';

export default function Report() @{
	<main><TotalPanel /></main>
}
`,
		{ imports: { '../components/total-panel.tsrx': reader } },
	);
	expect(page.serverModuleReach.readsAfterSave).toBeUndefined();
	expect(page.moduleGraphInterface.render.components[0]?.serverReadsBeforeShown).toEqual([
		expect.objectContaining({
			componentName: 'TotalPanel',
			file: 'components/total-panel.tsrx',
		}),
	]);
});
