import { expect, test } from 'vitest';
import {
	buildSemanticGraph,
	collectTsrxModuleDiagnostics,
	compileTsrxModule,
} from '../src/index.ts';
import type { AnyNode } from '../src/ast/nodes.ts';
import { collectKeyedRepeat } from '../src/passes/semantic-graph/collect-repeat.ts';
import {
	createMutableSemanticGraphArtifact,
	createWalkState,
} from '../src/passes/semantic-graph/types.ts';

const moduleScopeSource = `
import { state, computed } from '@markless/core';

const leaked = state(0);
export const doubled = computed(() => leaked * 2);

export function App() @{
	<p>ok</p>
}
`;

const missingFrameworkImportSource = `
export function Counter() @{
	let count = state(0);
	let double = computed(() => count * 2);
	let input = element<HTMLInputElement>();

	<button onClick={() => count++}>{count} / {double}</button>
}
`;

const asyncPostAwaitReadSource = `
import { state, computed } from '@markless/core';

export function UserRoute(route: { params: { userId: string } }) @{
	const settings = state({ locale: 'en' });
	const user = computed(async ({ signal }) => {
		const id = route.params.userId;
		const response = await fetch('/api/users/' + id, { signal });
		return formatUser(response, settings.locale);
	});

	@try {
		<p>{user.name}</p>
	} @pending {
		<p>Loading</p>
	} @catch (error) {
		<p>{error.message}</p>
	}
}
`;

const missingAsyncBoundarySource = `
import { computed } from '@markless/core';

export function UserRoute() @{
	const user = computed(async ({ signal }) => {
		const response = await fetch('/api/user', { signal });
		return await response.json();
	});

	<p>{user.name}</p>
}
`;

const transitiveAsyncBoundarySource = `
import { computed } from '@markless/core';

export function UserRoute() @{
	const user = computed(async ({ signal }) => {
		const response = await fetch('/api/user', { signal });
		return await response.json();
	});
	const userName = computed(() => user.name.toUpperCase());

	<p>{userName}</p>
}
`;

const elementHandleDiagnosticsSource = `
import { state, element } from '@markless/core';

export function Handles() @{
	const menu = state({ open: false });
	let input = element<HTMLInputElement | undefined>();

	<section>
		<input el={menu} />
		<button el={input}>One</button>
		<button el={input}>Two</button>
	</section>
}
`;

const elementHandleInStateSource = `
import { state, element } from '@markless/core';

export function Handles() @{
	let input = element<HTMLInputElement | undefined>();
	const saved = state(input);

	<input el={input} />
}
`;

const b918HandleGuardsSource = `
import { state, element } from '@markless/core';

const moduleHandle = element<HTMLInputElement>();

function Field(props: { forwarded: unknown }) @{
	<input />
}

export function Handles() @{
	let input = element<HTMLInputElement | undefined>();
	let unbound = element<HTMLButtonElement | undefined>();
	const saved = state({ current: null });
	saved.current = input;

	<section>
		<Field forwarded={input} />
		<p>{unbound}</p>
		<p>{input.textContent}</p>
		@for (const row of state([{ id: 'a' }]); key row.id) {
			<input el={input} value={row.id} />
		}
		<input el={moduleHandle} />
	</section>
}
`;

const templateAsValueSource = `import { state, computed } from '@markless/core'; export function App() @{ const banner = <h1>Hi</h1>; const rows = []; rows.push(<li>One</li>); const view = state(<p>Stored</p>); const card = computed(() => <article>Card</article>); const tiles = [<span>Tile</span>]; <section>{banner}{rows}{view}{card}{tiles}</section> }`;

const componentAttachSource = `
import { state } from '@markless/core';

function ChartWrapper() @{
	<canvas />
}

export function Dashboard() @{
	const config = state({ color: 'red' });

	<section>
		<ChartWrapper attach={chart(config)} />
	</section>
}
`;

const unextractableSyncPolicySource = `
import { state } from '@markless/core';

export function Form() @{
	const allowSubmit = state(false);

	<form>
		<button
			onClick={(event) => {
				if (canSubmit(allowSubmit, event)) {
					event.preventDefault();
				}
			}}
		>
			Save
		</button>
	</form>
}
`;

const detachedSyncPolicySource = `import { state } from '@markless/core'; export function Link() @{ let count = state(0); <a href="/next" onClick={(event) => { const pd = event.preventDefault; pd(); count++; }}>Next {count}</a> }`;
const eventExpressionSource = `import { state } from '@markless/core'; export function Counter() @{ let count = state(0); <button onClick={count++}>{count}</button> }`;
const attributeDisciplineSource = `import { state } from '@markless/core';
export function App() @{ let count = state(0); const menu = state({ open: false }); const handlers = { onClick: () => count++, onInput: (event) => { count++; } }; <section><input {...handlers} />
// markless-allow MARKLESS_SPREAD_STATIC_SNAPSHOT: static attribute snapshot is intentional here
<div {...menu}>Menu</div><div data-menu={menu}>Menu</div><div style={{ color: 'red', ...menu }}>Style</div><div id="a" id="b">Duplicate</div><button onclick={() => count++}>Bad case</button><p data-count={count} data-open={menu.open} hidden={false}>Scalars</p></section> }`;

function repeatAllowSource(...sites: readonly string[]): string {
	return `import { state } from '@markless/core'; export function App() @{ const rows = state([{ id: 'a' }]); <ul>${sites.join('\n')}</ul> }`;
}

function repeatSite(header: string, allow = ''): string {
	return `${allow ? `// markless-allow ${allow}\n` : ''}@for (${header}) { <li>{row.id}</li> }`;
}

async function repeatDiagnostics(...sites: readonly string[]) {
	return (
		await buildSemanticGraph({
			filename: 'src/Repeat.tsrx',
			source: repeatAllowSource(...sites),
		})
	).diagnostics;
}

const graphDestructureDefaultSource = `
import { state } from '@markless/core';

export function Menu() @{
	const menu = state({ title: undefined });
	const { title: menuTitle = "Untitled" } = menu;

	<p>{menuTitle}</p>
}
`;

const templateWriteSource = `
import { state } from '@markless/core';

export function Counter() @{
	let count = state(0);

	<p>{count++}</p>
}
`;

const computedWriteSource = `
import { state, computed } from '@markless/core';

export function Counter() @{
	let count = state(1);
	const doubled = computed(() => {
		count++;
		return count * 2;
	});

	<p>{doubled}</p>
}
`;

const sharedCycleSource = `
import { shared } from '@markless/core';

export const session = shared(() => {
	const c = cart();
	return { c };
});

export const cart = shared(() => {
	const s = session();
	return { s };
});

export function App() @{
	<p>ok</p>
}
`;

test('buildSemanticGraph reports module-scope graph state creation', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/ModuleScope.tsrx',
		source: moduleScopeSource,
	});
	const stateStart = moduleScopeSource.indexOf('state(0)');
	const computedStart = moduleScopeSource.indexOf('computed(() => leaked * 2)');

	expect(graph.components).toEqual([{ name: 'App', exportName: 'App' }]);
	expect(graph.graphBindings).toEqual([]);
	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_STATE_MODULE_SCOPE',
			severity: 'error',
			phase: 'semantic-graph',
			passId: 'tsrx-semantic-graph',
			artifactKeys: ['semanticGraph'],
			title: 'state() and computed() cannot be created at module scope',
			message: 'Cannot create "leaked" with state() at module scope.',
			why: 'Module-scope graph state would be shared across requests and has no per-document serialization payload.',
			primarySpan: {
				filename: 'src/ModuleScope.tsrx',
				start: stateStart,
				end: stateStart + 'state(0)'.length,
			},
			suggestions: [
				{
					message:
						'Move state() or computed() creation into a component or declare request/container/page state with shared().',
				},
			],
			docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_MODULE_SCOPE',
		}),
		expect.objectContaining({
			code: 'MARKLESS_STATE_MODULE_SCOPE',
			severity: 'error',
			phase: 'semantic-graph',
			passId: 'tsrx-semantic-graph',
			artifactKeys: ['semanticGraph'],
			title: 'state() and computed() cannot be created at module scope',
			message: 'Cannot create "doubled" with computed() at module scope.',
			primarySpan: {
				filename: 'src/ModuleScope.tsrx',
				start: computedStart,
				end: computedStart + 'computed(() => leaked * 2)'.length,
			},
			docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_MODULE_SCOPE',
		}),
	]);
});

test('buildSemanticGraph marks allowed index-key warnings as suppressed with the reason', async () => {
	const diagnostics = await repeatDiagnostics(
		repeatSite(
			'const row of rows; index i; key i',
			'MARKLESS_REPEAT_KEY_IS_INDEX: static list, order never changes',
		),
	);

	expect(diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_REPEAT_KEY_IS_INDEX',
			severity: 'warning',
			suppressed: true,
			suppressionReason: 'static list, order never changes',
		}),
	]);
});

test('buildSemanticGraph keeps markless-allow per site for index-key warnings', async () => {
	const diagnostics = await repeatDiagnostics(
		repeatSite(
			'const row of rows; index i; key i',
			'MARKLESS_REPEAT_KEY_IS_INDEX: first list is positional',
		),
		repeatSite('const row of rows; index slot; key slot'),
	);

	expect(diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_REPEAT_KEY_IS_INDEX',
			suppressed: true,
			suppressionReason: 'first list is positional',
		}),
		expect.objectContaining({
			code: 'MARKLESS_REPEAT_KEY_IS_INDEX',
			severity: 'warning',
		}),
	]);
	expect(diagnostics[1]).not.toHaveProperty('suppressed');
});

test('buildSemanticGraph keeps errors unsuppressed and warns about markless-allow error codes', async () => {
	const diagnostics = await repeatDiagnostics(
		repeatSite(
			'const row of rows',
			'MARKLESS_REPEAT_KEY_REQUIRED: fixture keeps append-only order',
		),
	);

	expect(diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_REPEAT_KEY_REQUIRED',
			severity: 'error',
		}),
		expect.objectContaining({
			code: 'MARKLESS_ALLOW_ERROR_UNSUPPRESSIBLE',
			severity: 'warning',
			message: expect.stringContaining('MARKLESS_REPEAT_KEY_REQUIRED'),
		}),
	]);
	expect(diagnostics[0]).not.toHaveProperty('suppressed');
});

test('buildSemanticGraph warns when markless-allow omits the required reason', async () => {
	const diagnostics = await repeatDiagnostics(
		repeatSite('const row of rows; index i; key i', 'MARKLESS_REPEAT_KEY_IS_INDEX'),
	);

	expect(diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
		'MARKLESS_REPEAT_KEY_IS_INDEX',
		'MARKLESS_ALLOW_REASON_REQUIRED',
	]);
	expect(diagnostics[0]).not.toHaveProperty('suppressed');
	expect(diagnostics[1]).toEqual(
		expect.objectContaining({
			severity: 'warning',
			message: expect.stringContaining('// markless-allow CODE: reason'),
		}),
	);
});

// A later pass can raise the named warning, so staleness is decided over the whole module's diagnostics.
test('a compiled module warns when markless-allow is stale for a site', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Repeat.tsrx',
		source: repeatAllowSource(
			repeatSite('const row of rows; key row.id', 'MARKLESS_REPEAT_KEY_IS_INDEX: stale'),
		),
		symbols: [],
	});
	const diagnostics = collectTsrxModuleDiagnostics(result).filter((diagnostic) =>
		diagnostic.code.startsWith('MARKLESS_ALLOW'),
	);

	expect(diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_ALLOW_STALE',
			severity: 'warning',
			message: expect.stringContaining('MARKLESS_REPEAT_KEY_IS_INDEX'),
		}),
	]);
});

test('buildSemanticGraph reports shared definition dependency cycles', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/shared-cycle.tsrx',
		source: sharedCycleSource,
	});
	const cycleStart = sharedCycleSource.indexOf('session();');

	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_SHARED_DEFINITION_CYCLE',
			severity: 'error',
			phase: 'semantic-graph',
			passId: 'tsrx-semantic-graph',
			artifactKeys: ['semanticGraph'],
			title: 'Shared definitions cannot depend on each other circularly',
			message: 'Cannot create shared definition cycle "session -> cart -> session".',
			why: 'shared() instances are created from graph context during initial render and resume. A cycle would require one shared instance before its own dependency graph can be created.',
			primarySpan: {
				filename: 'src/shared-cycle.tsrx',
				start: cycleStart,
				end: cycleStart + 'session()'.length,
			},
			docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_DEFINITION_CYCLE',
		}),
	]);
});

test('B919 reports unknown shared scope strings', async () => {
	const invalidScopeSource = `import { shared } from '@markless/core'; export const session = shared(() => ({}), { scope: 'session' });`;
	const graph = await buildSemanticGraph({
		filename: 'src/session.tsrx',
		source: invalidScopeSource,
	});
	const scopeStart = invalidScopeSource.indexOf("'session'");

	expect(graph.sharedDefinitions).toEqual([
		expect.objectContaining({
			name: 'session',
		}),
	]);
	expect(graph.sharedDefinitions[0]).not.toHaveProperty('scope');
	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_SHARED_SCOPE_INVALID',
			message:
				'Unknown shared() scope "session". Valid scopes are "app", "container", and "subtree".',
			primarySpan: {
				filename: 'src/session.tsrx',
				start: scopeStart,
				end: scopeStart + "'session'".length,
			},
		}),
	]);
});

test.each([
	['widget', 'subtree'],
	['page', 'app'],
	['request', 'app'],
])('the old shared() scope %s is refused with its new name %s', async (from, to) => {
	const source = `import { shared } from '@markless/core'; export const session = shared(() => ({}), { scope: '${from}' });`;
	const graph = await buildSemanticGraph({ filename: 'src/session.tsrx', source });
	const scopeStart = source.lastIndexOf(`'${from}'`);

	expect(graph.sharedDefinitions[0]).not.toHaveProperty('scope');
	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_SHARED_SCOPE_RENAMED',
			severity: 'error',
			message: `shared() scope "${from}" is now "${to}".`,
			suggestions: [
				{
					message: `Write \`{ scope: "${to}" }\`. "app" is the default, so an app-wide shared() can also drop the option.`,
				},
			],
			primarySpan: {
				filename: 'src/session.tsrx',
				start: scopeStart,
				end: scopeStart + from.length + 2,
			},
		}),
	]);
});

test('B919 reports non-literal shared scope values', async () => {
	const dynamicScopeSource = `import { shared } from '@markless/core'; const scope = 'app'; export const session = shared(() => ({}), { scope });`;
	const graph = await buildSemanticGraph({
		filename: 'src/session.tsrx',
		source: dynamicScopeSource,
	});
	const scopeStart = dynamicScopeSource.lastIndexOf('scope');

	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_SHARED_SCOPE_INVALID',
			message:
				'shared() scope must be a string literal. Valid scopes are "app", "container", and "subtree".',
			primarySpan: {
				filename: 'src/session.tsrx',
				start: scopeStart,
				end: scopeStart + 'scope'.length,
			},
		}),
	]);
});

test('buildSemanticGraph reports missing framework API imports', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/Counter.tsrx',
		source: missingFrameworkImportSource,
	});
	const stateStart = missingFrameworkImportSource.indexOf('state(0)');
	const computedStart = missingFrameworkImportSource.indexOf('computed(() => count * 2)');
	const elementStart = missingFrameworkImportSource.indexOf('element<HTMLInputElement>()');

	expect(graph.graphBindings).toEqual([]);
	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_FRAMEWORK_IMPORT_REQUIRED',
			severity: 'error',
			phase: 'semantic-graph',
			passId: 'tsrx-semantic-graph',
			artifactKeys: ['semanticGraph'],
			title: 'Framework API must be imported',
			message: 'Cannot use state() until it is imported from markless.',
			why: 'state() is a compiler-rewritten markless API. The import makes ownership explicit for TypeScript, editors, junior developers, and AI agents.',
			primarySpan: {
				filename: 'src/Counter.tsrx',
				start: stateStart,
				end: stateStart + 'state(0)'.length,
			},
			suggestions: [
				{
					message: "Add `import { state } from '@markless/core';` to this .tsrx file.",
				},
			],
			docsUrl: 'https://markless.dev/errors/MARKLESS_FRAMEWORK_IMPORT_REQUIRED',
		}),
		expect.objectContaining({
			code: 'MARKLESS_FRAMEWORK_IMPORT_REQUIRED',
			message: 'Cannot use computed() until it is imported from markless.',
			primarySpan: {
				filename: 'src/Counter.tsrx',
				start: computedStart,
				end: computedStart + 'computed(() => count * 2)'.length,
			},
			suggestions: [
				{
					message: "Add `import { computed } from '@markless/core';` to this .tsrx file.",
				},
			],
		}),
		expect.objectContaining({
			code: 'MARKLESS_FRAMEWORK_IMPORT_REQUIRED',
			message: 'Cannot use element() until it is imported from markless.',
			primarySpan: {
				filename: 'src/Counter.tsrx',
				start: elementStart,
				end: elementStart + 'element<HTMLInputElement>()'.length,
			},
			suggestions: [
				{
					message: "Add `import { element } from '@markless/core';` to this .tsrx file.",
				},
			],
		}),
	]);
});

test('B915 reports framework API misuse at the semantic graph site', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/FrameworkApiMisuse.tsrx',
		source: `import { state, computed } from '@markless/core'; export function App() @{ let count = state(1); const nestedState = state(state(5)); const nestedComputed = computed(() => computed(() => count)); const self = computed(() => self ? 1 : 2); const makeState = state; let hidden = makeState(5); <p>{count} {nestedState} {nestedComputed} {self} {hidden}</p> }`,
	});

	expect(graph.diagnostics).toEqual(
		expect.arrayContaining([
			expect.objectContaining({
				code: 'MARKLESS_STATE_NESTED_CREATION',
				title: 'state() cannot be the initial value of another state()',
				message:
					'`state(state(5))` declares graph state whose initial value is another state() call. `nestedState` cannot store graph state as its value.',
			}),
			expect.objectContaining({
				code: 'MARKLESS_STATE_NESTED_CREATION',
				title: 'A framework API call cannot be a graph value',
				message:
					'`computed(() => computed(() => count))` creates a computed whose value would be another computed() call. `nestedComputed` derives a value; it cannot derive graph nodes.',
			}),
			expect.objectContaining({
				code: 'MARKLESS_COMPUTED_DEPENDENCY_CYCLE',
				title: 'A computed cannot depend on itself',
				message:
					'`computed(() => self ? 1 : 2)` reads `self` — the value it is defining. `self` cannot be derived from `self`.',
			}),
			expect.objectContaining({
				code: 'MARKLESS_FRAMEWORK_API_ALIAS_UNSUPPORTED',
				title: 'Framework APIs cannot be aliased or passed as values',
				message:
					'`const makeState = state` copies the framework API `state` into a plain variable. `makeState(5)` would not create graph state — the compiler only rewrites calls made through the imported name.',
			}),
		]),
	);
	expect(graph.graphBindings.map((binding) => binding.name)).toEqual(['count']);
});

test('B915 reports local framework API shadowing without import-only guidance', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/ShadowedState.tsrx',
		source: `function state(value) { return value * 2; } export function App() @{ const x = state(5); <p>{x}</p> }`,
	});

	expect(graph.graphBindings).toEqual([]);
	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_FRAMEWORK_IMPORT_REQUIRED',
			message:
				'`state(5)` calls your local function `state`, but in `.tsrx` files `state` is a compiler-recognized markless API name. Rename the local function, or import the framework API from `@markless/core`.',
			suggestions: [
				{
					message:
						"Rename the helper (before: `function state(value) { ... }` — after: `function doubleValue(value) { ... }`), or, if graph state was intended, delete the helper and add `import { state } from '@markless/core';`.",
				},
			],
		}),
	]);
	expect(graph.graphBindings.map((binding) => binding.id)).not.toContain('prop:value');
});

test('buildSemanticGraph reports state writes inside template expressions', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/TemplateWrite.tsrx',
		source: templateWriteSource,
	});
	const writeStart = templateWriteSource.indexOf('count++');

	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_STATE_WRITE_IN_TEMPLATE',
			severity: 'error',
			phase: 'semantic-graph',
			title: 'Cannot write state inside a template expression',
			message:
				'`count++` writes to `count` while rendering its value. A template expression is a DOM read; writing `count` there would re-trigger the same DOM update that is rendering it.',
			why: 'DOM updates are the only effects in the demand-driven graph; a write inside a DOM read creates a self-waking cycle that cannot resume.',
			primarySpan: {
				filename: 'src/TemplateWrite.tsrx',
				start: writeStart,
				end: writeStart + 'count'.length,
			},
			statePath: 'count',
			source: 'count++',
			docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_WRITE_IN_TEMPLATE',
		}),
	]);
});

test('buildSemanticGraph reports assignment writes inside branch conditions', async () => {
	const source = `import { state } from '@markless/core'; export function App() @{ let open = state(false); <section>@if (open = true) { <p>Always?</p> }</section> }`;
	const graph = await buildSemanticGraph({
		filename: 'src/BranchAssignment.tsrx',
		source,
	});
	const writeStart = source.indexOf('open = true');

	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_STATE_WRITE_IN_TEMPLATE',
			severity: 'error',
			phase: 'semantic-graph',
			title: 'Cannot write state inside a template expression',
			message:
				'`@if (open = true)` assigns to `open` while deciding which branch to render. A branch test is a read; writing `open` there would re-trigger the very update that is evaluating it. If you meant a comparison, write `===`.',
			primarySpan: {
				filename: 'src/BranchAssignment.tsrx',
				start: writeStart,
				end: writeStart + 'open'.length,
			},
			statePath: 'open',
			source: '@if (open = true)',
			docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_WRITE_IN_TEMPLATE',
		}),
	]);
});

test('buildSemanticGraph reports state writes inside computed derives', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/ComputedWrite.tsrx',
		source: computedWriteSource,
	});
	const writeStart = computedWriteSource.indexOf('count++');

	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_STATE_WRITE_IN_COMPUTED',
			severity: 'error',
			phase: 'semantic-graph',
			passId: 'tsrx-semantic-graph',
			title: 'A computed cannot write graph state',
			message:
				'`count++` writes to `count` while deriving a computed value. A computed is a graph read, so writing graph state there would re-trigger the same derivation.',
			why: 'A computed is a demand-driven read in the graph; the only effects in the system are compiler-generated DOM updates, so a write inside a derive is a self-waking cycle that cannot resume.',
			primarySpan: {
				filename: 'src/ComputedWrite.tsrx',
				start: writeStart,
				end: writeStart + 'count'.length,
			},
			statePath: 'count',
			source: 'count++',
			docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_WRITE_IN_COMPUTED',
		}),
	]);
});

test('buildSemanticGraph allows non-graph writes inside computed derives', async () => {
	const localAccumulator = await buildSemanticGraph({
		filename: 'src/ComputedLocalWrite.tsrx',
		source: `
import { state, computed } from '@markless/core';

export function App() @{
	const items = state([1, 2, 3]);
	const total = computed(() => {
		let sum = 0;
		for (const item of items) {
			sum += item;
		}
		return sum;
	});

	<p>{total}</p>
}
`,
	});

	expect(localAccumulator.diagnostics).toEqual([]);

	const globalObjectWrite = await buildSemanticGraph({
		filename: 'src/ComputedGlobalWrite.tsrx',
		source: `
import { state, computed } from '@markless/core';

export function App() @{
	const glaze = state('cobalt');
	const gauge = computed(() => {
		const runs = ((globalThis as any).__runs ||= { gauge: 0 });
		runs.gauge++;
		return glaze + '-fired';
	});

	<p>{gauge}</p>
}
`,
	});

	expect(globalObjectWrite.diagnostics).toEqual([]);
});

test('buildSemanticGraph reports a computed write to graph state declared after the derive', async () => {
	const source = `
import { state, computed } from '@markless/core';

export function App() @{
	const label = computed(() => {
		count++;
		return 'seen ' + count;
	});
	let count = state(0);

	<p>{label}</p>
}
`;
	const graph = await buildSemanticGraph({ filename: 'src/ComputedLateWrite.tsrx', source });

	expect(
		graph.diagnostics.map((diagnostic) => ({
			code: diagnostic.code,
			statePath: diagnostic.statePath,
		})),
	).toEqual([{ code: 'MARKLESS_STATE_WRITE_IN_COMPUTED', statePath: 'count' }]);
	expect(graph.stateWrites.map((write) => write.target)).not.toContain('count');
});

test('buildSemanticGraph does not report a computed write to a local that shadows graph state', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/ComputedShadowedWrite.tsrx',
		source: `
import { state, computed } from '@markless/core';

export function App() @{
	let count = state(0);
	const items = state([1, 2, 3]);
	const label = computed(() => {
		let count = 0;
		for (const item of items) {
			count += item;
		}
		return 'total ' + count;
	});

	<p>{label}</p>
}
`,
	});

	expect(graph.diagnostics).toEqual([]);
});

test('buildSemanticGraph reports unextractable synchronous event policy', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/Form.tsrx',
		source: unextractableSyncPolicySource,
	});
	const actionStart = unextractableSyncPolicySource.indexOf('event.preventDefault()');

	// The form around the button gets its own GET submit record; this test is about the click.
	expect(graph.events.filter((event) => event.eventName === 'click')).toEqual([
		expect.objectContaining({
			hasSyncPolicyCandidate: true,
			syncPolicy: undefined,
		}),
	]);
	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_SYNC_POLICY_UNEXTRACTABLE',
			severity: 'error',
			phase: 'sync-policy',
			passId: 'tsrx-semantic-graph',
			artifactKeys: ['semanticGraph'],
			title: 'Cannot extract synchronous event policy',
			message:
				'Cannot extract a synchronous preventDefault policy for onClick because the guard is not limited to graph state, event fields, props, and constants.',
			why: 'preventDefault() and stopPropagation() must run before lazy handler symbols load. The compiler can only emit a synchronous policy when the condition is fully represented in the resumable graph/event data plane.',
			primarySpan: {
				filename: 'src/Form.tsrx',
				start: actionStart,
				end: actionStart + 'event.preventDefault()'.length,
			},
			suggestions: [
				{
					message:
						"Write the guard from event fields, state, props and module constants, read as they are or compared with a literal (`event.key === 'Enter'`, `tab === 'show'`), joined with &&, || and !: either `if (event.key === 'Enter' && !busy) event.preventDefault()` or an early `if (event.key !== 'Enter') return;` before an unconditional `event.preventDefault()`. A condition that reads the DOM or a browser global (such as `event.target.closest('a')` or `location.pathname`) cannot run before the handler loads; keep what it decides in state or in a computed over state and props, and guard on that (`if (onThisPage) event.preventDefault()`), or remove the cancel from the lazy handler.",
				},
			],
			docsUrl: 'https://markless.dev/errors/MARKLESS_SYNC_POLICY_UNEXTRACTABLE',
		}),
	]);
});

test('B914 reports detached sync policy references with the truthful reason', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/Link.tsrx',
		source: detachedSyncPolicySource,
	});
	const detachedStart = detachedSyncPolicySource.indexOf('pd = event.preventDefault');

	expect(graph.events).toEqual([
		expect.objectContaining({
			eventName: 'click',
			hasSyncPolicyCandidate: true,
			syncPolicy: undefined,
		}),
	]);
	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_SYNC_POLICY_UNEXTRACTABLE',
			phase: 'sync-policy',
			message:
				'`pd = event.preventDefault` detaches preventDefault from the event, so the compiler cannot prove when the default action is cancelled for onClick.',
			why: 'preventDefault() and stopPropagation() must run before lazy handler symbols load; a detached reference hides which action runs and under what condition.',
			primarySpan: expect.objectContaining({ start: detachedStart }),
		}),
	]);
});

test('B914 reports non-function event prop expressions', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/Counter.tsrx',
		source: eventExpressionSource,
	});
	const expressionStart = eventExpressionSource.indexOf('count++');

	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_EVENT_HANDLER_NOT_A_FUNCTION',
			phase: 'semantic-graph',
			title: 'Event props need a function',
			message:
				'`onClick={count++}` passes the result of `count++`, not a function. The expression would run once while rendering, and the click would receive a number.',
			why: 'An event prop compiles to a lazy handler symbol that runs on the browser event; only a function can be that handler.',
			primarySpan: expect.objectContaining({ start: expressionStart }),
		}),
	]);
});

test('an array of handlers in an event attribute lowers to one record per handler, in order', async () => {
	const source = `
import { state } from '@markless/core';

export function Toggle() @{
	let count = state(0);
	const track = () => count++;

	<button onClick={[track, (event) => event.currentTarget.blur()]}>Go</button>
}
`;
	const graph = await buildSemanticGraph({ filename: 'src/Toggle.tsrx', source });

	expect(graph.diagnostics).toEqual([]);
	// One record per authored handler, all on the same host and event name: the
	// list IS the plurality, and the order they stand in is the order they run.
	expect(
		graph.events.map((event) => ({
			hostNodeId: event.hostNodeId,
			eventName: event.eventName,
			handlerSource: event.handlerSource,
		})),
	).toEqual([
		// A named local resolves to its declaration, exactly as one written alone does.
		{ hostNodeId: 'h0', eventName: 'click', handlerSource: '() => count++' },
		{
			hostNodeId: 'h0',
			eventName: 'click',
			handlerSource: '(event) => event.currentTarget.blur()',
		},
	]);
});

test('an array in attach still collects one behavior per entry', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/Attach.tsrx',
		source: `
export function Panel() @{
	<canvas attach={[chart(), resizeCanvas]} onClick={(event) => event.currentTarget.blur()} />
}
`,
	});

	expect(graph.diagnostics).toEqual([]);
	expect(graph.behaviors.map((behavior) => behavior.source)).toEqual(['chart()', 'resizeCanvas']);
});

test('B921 reports attribute and spread value discipline diagnostics without flagging scalar attributes', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/AttributeDiscipline.tsrx',
		source: attributeDisciplineSource,
	});
	const byCode = (code: string) => graph.diagnostics.filter((item) => item.code === code);

	expect(byCode('MARKLESS_EVENT_SPREAD_UNSUPPORTED')[0]).toEqual(
		expect.objectContaining({ severity: 'error', message: expect.stringContaining('onClick') }),
	);
	expect(byCode('MARKLESS_SPREAD_STATIC_SNAPSHOT')[0]).toEqual(
		expect.objectContaining({
			severity: 'warning',
			suppressed: true,
			suppressionReason: 'static attribute snapshot is intentional here',
		}),
	);
	expect(byCode('MARKLESS_ATTRIBUTE_DUPLICATE')[0]).toEqual(
		expect.objectContaining({ severity: 'error', message: expect.stringContaining('id') }),
	);
	expect(byCode('MARKLESS_STYLE_OBJECT_UNSUPPORTED')[0]).toEqual(
		expect.objectContaining({
			severity: 'error',
			message: expect.stringContaining('style={{ color:'),
		}),
	);
	// Both render something the author never meant to ship, so both stop the build.
	expect(byCode('MARKLESS_ATTRIBUTE_OBJECT_VALUE')).toEqual([
		expect.objectContaining({
			severity: 'error',
			message: expect.stringContaining('data-menu="[object Object]"'),
		}),
		expect.objectContaining({
			severity: 'error',
			message: expect.stringContaining('did you mean `onClick`'),
		}),
	]);
	expect(graph.diagnostics).not.toEqual(
		expect.arrayContaining([
			expect.objectContaining({
				message: expect.stringContaining('data-count'),
			}),
			expect.objectContaining({
				message: expect.stringContaining('data-open'),
			}),
		]),
	);
});

test('buildSemanticGraph captures a static-path read after await into the dependency key', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/UserRoute.tsrx',
		source: asyncPostAwaitReadSource,
	});
	const user = graph.graphBindings.find((binding) => binding.name === 'user');

	expect(graph.diagnostics).toEqual([]);
	expect(user?.dependencies).toEqual(
		expect.arrayContaining([
			expect.objectContaining({ source: 'settings.locale', path: ['locale'] }),
		]),
	);
});

test('buildSemanticGraph reports a read whose computed key comes from the awaited value', async () => {
	const source = `
import { state, computed } from '@markless/core';

export function App() @{
	let items = state({ a1: 'apple' } as Record<string, string>);
	const chosen = computed(async () => {
		const res = await fetch('/pick');
		const id = res.id;
		return items[res.id] + items[id] + items['a1'];
	});

	@try {
		<p>{chosen}</p>
	} @pending {
		<p>Loading</p>
	} @catch {
		<p>Failed</p>
	}
}
`;
	const graph = await buildSemanticGraph({ filename: 'src/Dependent.tsrx', source });

	expect(
		graph.diagnostics.map((diagnostic) => ({
			code: diagnostic.code,
			message: diagnostic.message,
			start: diagnostic.primarySpan?.start,
		})),
	).toEqual([
		{
			code: 'MARKLESS_ASYNC_POST_AWAIT_READ',
			message:
				'Cannot read "items[res.id]" in async computed "chosen": the key "res.id" comes from awaited work, so the read cannot be part of the dependency key captured before the await.',
			start: source.indexOf('items[res.id]'),
		},
		{
			code: 'MARKLESS_ASYNC_POST_AWAIT_READ',
			message:
				'Cannot read "items[id]" in async computed "chosen": the key "id" comes from awaited work, so the read cannot be part of the dependency key captured before the await.',
			start: source.indexOf('items[id]'),
		},
	]);
});

test('buildSemanticGraph reports an awaited-key read nested in an unresolved member chain', async () => {
	const source = `
import { state, computed } from '@markless/core';

export function App() @{
	let items = state({ a1: 'apple' } as Record<string, string>);
	let count = state(1);
	const chosen = computed(async () => {
		const res = await fetch('/pick');
		return items[res.id].length + [res.id].filter((id) => id === count).length;
	});

	@try {
		<p>{chosen}</p>
	} @pending {
		<p>Loading</p>
	} @catch {
		<p>Failed</p>
	}
}
`;
	const graph = await buildSemanticGraph({ filename: 'src/Chain.tsrx', source });

	expect(graph.diagnostics.map((diagnostic) => diagnostic.primarySpan?.start)).toEqual([
		source.indexOf('items[res.id]'),
	]);
	expect(graph.graphBindings.find((binding) => binding.name === 'chosen')?.dependencies).toEqual(
		expect.arrayContaining([expect.objectContaining({ source: 'count' })]),
	);
});

test('buildSemanticGraph reports an awaited key inside a longer member chain and a shadowed repeat', async () => {
	const source = `
import { state, computed } from '@markless/core';

export function App() @{
	let shelf = state({ a1: { label: 'apple' } } as Record<string, { label: string }>);
	const label = computed(async () => {
		const key = 'a1';
		const res = await fetch('/pick');
		const first = shelf[key];
		const late = (() => {
			const key = res.id;
			return shelf[key];
		})();
		return first.label + late.label + shelf[res.id]['label'];
	});

	@try {
		<p>{label}</p>
	} @pending {
		<p>Loading</p>
	} @catch {
		<p>Failed</p>
	}
}
`;
	const graph = await buildSemanticGraph({ filename: 'src/Shelf.tsrx', source });

	expect(graph.diagnostics.map((diagnostic) => diagnostic.primarySpan?.start).sort()).toEqual(
		[source.lastIndexOf('shelf[key]'), source.indexOf('shelf[res.id]')].sort(),
	);
});

test('buildSemanticGraph reports a key assigned from the first await', async () => {
	const source = `
import { state, computed } from '@markless/core';

export function App() @{
	let rack = state({ b2: 'banana' } as Record<string, string>);
	const shown = computed(async () => {
		let slot = '';
		slot = await fetch('/slot');
		return rack[slot];
	});

	@try {
		<p>{shown}</p>
	} @pending {
		<p>Loading</p>
	} @catch {
		<p>Failed</p>
	}
}
`;
	const graph = await buildSemanticGraph({ filename: 'src/Rack.tsrx', source });

	expect(graph.diagnostics.map((diagnostic) => diagnostic.primarySpan?.start)).toEqual([
		source.indexOf('rack[slot]'),
	]);
});

test('buildSemanticGraph reports an awaited key written inline or behind parentheses', async () => {
	const source = `
import { state, computed } from '@markless/core';

export function App() @{
	let rack = state({ b2: 'banana' } as Record<string, string>);
	const shown = computed(async () => {
		const first = rack[await fetch('/slot')];
		const res = await fetch('/pick');
		return first + (rack)[res.id] + (rack as Record<string, string>)[res.id];
	});

	@try {
		<p>{shown}</p>
	} @pending {
		<p>Loading</p>
	} @catch {
		<p>Failed</p>
	}
}
`;
	const graph = await buildSemanticGraph({ filename: 'src/Inline.tsrx', source });

	expect(graph.diagnostics.map((diagnostic) => diagnostic.primarySpan?.start).sort()).toEqual(
		[
			source.indexOf('rack[await'),
			source.indexOf('(rack)[res.id]'),
			source.indexOf('(rack as'),
		].sort(),
	);
});

test('buildSemanticGraph allows a post-await computed key settled before the await', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/SettledKey.tsrx',
		source: `
import { state, computed } from '@markless/core';

export function App() @{
	let items = state({ a1: 'apple' } as Record<string, string>);
	let sel = state('a1');
	const chosen = computed(async () => {
		const key = sel;
		await Promise.resolve();
		return items[key] + items[sel];
	});

	@try {
		<p>{chosen}</p>
	} @pending {
		<p>Loading</p>
	} @catch {
		<p>Failed</p>
	}
}
`,
	});

	expect(graph.diagnostics).toEqual([]);
});

test('buildSemanticGraph allows post-await reads of a local snapshotted before the await', async () => {
	// Two derives snapshot the same graph state into a local of the same name.
	// Aliases are keyed by name for the whole module, so the second body used to
	// resolve its own local back to the graph binding and report a post-await
	// graph read — for the very pattern this diagnostic prescribes.
	const graph = await buildSemanticGraph({
		filename: 'src/Quarry.tsrx',
		source: `
import { state, computed } from '@markless/core';

export function App() @{
	let stratum = state('amber');
	const shale = computed(async () => {
		const sample = stratum;
		await Promise.resolve();
		return { texture: sample + '-rough' };
	});
	const crystal = computed(async () => {
		const sample = stratum;
		await Promise.resolve();
		return { clarity: sample + '-clear' };
	});

	@try {
		<p>{shale.texture} {crystal.clarity}</p>
	} @pending {
		<p>Grinding</p>
	} @catch {
		<p>Fractured</p>
	}
}
`,
	});

	expect(graph.diagnostics).toEqual([]);
});

test('buildSemanticGraph captures a graph read that creates a local after the await', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/LateSnapshot.tsrx',
		source: `
import { state, computed } from '@markless/core';

export function App() @{
	let stratum = state('amber');
	const shale = computed(async () => {
		await Promise.resolve();
		const sample = stratum;
		return { texture: sample + '-rough' };
	});

	@try {
		<p>{shale.texture}</p>
	} @pending {
		<p>Grinding</p>
	} @catch {
		<p>Fractured</p>
	}
}
`,
	});

	expect(graph.diagnostics).toEqual([]);
	expect(graph.graphBindings.find((binding) => binding.name === 'shale')?.dependencies).toEqual([
		expect.objectContaining({ source: 'stratum' }),
	]);
});

test('buildSemanticGraph reports async computed template reads outside async boundaries', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/MissingBoundary.tsrx',
		source: missingAsyncBoundarySource,
	});
	const invalidReadStart = missingAsyncBoundarySource.indexOf('user.name');

	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_ASYNC_BOUNDARY_REQUIRED',
			severity: 'error',
			phase: 'semantic-graph',
			passId: 'tsrx-semantic-graph',
			artifactKeys: ['semanticGraph'],
			title: 'Async computed reads need an async boundary',
			message:
				'Cannot read async computed "user.name" outside @try/@pending/@catch. Wrap the read in an async boundary.',
			why: 'Async computed values can be pending or rejected during initial render and resume. The runtime needs an explicit TSRX async boundary to render pending and error UI.',
			primarySpan: {
				filename: 'src/MissingBoundary.tsrx',
				start: invalidReadStart,
				end: invalidReadStart + 'user.name'.length,
			},
			suggestions: [
				{
					message:
						'Wrap this template read in @try with @pending and @catch branches, or read a sync computed that is already guarded by an async boundary.',
				},
			],
			docsUrl: 'https://markless.dev/errors/MARKLESS_ASYNC_BOUNDARY_REQUIRED',
		}),
	]);
});

test('buildSemanticGraph reports sync computed reads that transitively depend on async computeds', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/TransitiveBoundary.tsrx',
		source: transitiveAsyncBoundarySource,
	});
	const invalidReadStart = transitiveAsyncBoundarySource.indexOf('userName}</p>');

	expect(graph.graphBindings).toEqual(
		expect.arrayContaining([
			expect.objectContaining({
				name: 'userName',
				kind: 'computed',
				async: false,
				asyncCapable: true,
				dependencies: [
					{
						source: 'user.name',
						graphNodeId: 'computed:user',
						path: ['name'],
						local: { name: 'user', members: ['name'] },
					},
				],
			}),
		]),
	);
	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_ASYNC_BOUNDARY_REQUIRED',
			severity: 'error',
			phase: 'semantic-graph',
			passId: 'tsrx-semantic-graph',
			artifactKeys: ['semanticGraph'],
			title: 'Async computed reads need an async boundary',
			message:
				'Cannot read async-capable computed "userName" outside @try/@pending/@catch. Wrap the read in an async boundary.',
			primarySpan: {
				filename: 'src/TransitiveBoundary.tsrx',
				start: invalidReadStart,
				end: invalidReadStart + 'userName'.length,
			},
			docsUrl: 'https://markless.dev/errors/MARKLESS_ASYNC_BOUNDARY_REQUIRED',
		}),
	]);
});

test('buildSemanticGraph reports invalid and duplicate element handle bindings', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/Handles.tsrx',
		source: elementHandleDiagnosticsSource,
	});
	const invalidHandleStart = elementHandleDiagnosticsSource.indexOf('menu} />');
	const duplicateHandleStart = elementHandleDiagnosticsSource.lastIndexOf('input}>Two');

	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_ELEMENT_HANDLE_REQUIRED',
			severity: 'error',
			phase: 'semantic-graph',
			passId: 'tsrx-semantic-graph',
			artifactKeys: ['semanticGraph'],
			title: 'el expects an element() handle',
			message: 'Cannot bind el={menu} because "menu" is state(), not an element() handle.',
			why: 'DOM elements are host resources. el can only bind element() handles so resume can recover the current DOM locator without serializing a DOM node.',
			primarySpan: {
				filename: 'src/Handles.tsrx',
				start: invalidHandleStart,
				end: invalidHandleStart + 'menu'.length,
			},
			elementLocator: 'h1',
			suggestions: [
				{
					message:
						'Create a handle with element<T>() and bind that handle with el={handle}. Keep DOM-backed resources in attach={...}.',
				},
			],
			docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_HANDLE_REQUIRED',
		}),
		expect.objectContaining({
			code: 'MARKLESS_ELEMENT_HANDLE_DUPLICATE',
			severity: 'error',
			phase: 'semantic-graph',
			passId: 'tsrx-semantic-graph',
			artifactKeys: ['semanticGraph'],
			title: 'element() handle is bound more than once',
			message:
				'Cannot bind element handle "input" to multiple live host elements. markless debugging playbook: read agent/markless.md in the installed @markless/core package',
			why: 'A resumed element handle declared as a single element must resolve to one current DOM locator. Binding it to multiple live elements would make lazy event code ambiguous.',
			primarySpan: {
				filename: 'src/Handles.tsrx',
				start: duplicateHandleStart,
				end: duplicateHandleStart + 'input'.length,
			},
			elementLocator: 'h3',
			suggestions: [
				{
					message:
						'Declare the handle as an ordered set by widening its type argument to an array - element<HTMLElement[]>() - written literally as T[], Array<T> or readonly T[]. Reads then answer every bound element in document order. Otherwise create a separate element() handle for each host element.',
				},
			],
			docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_HANDLE_DUPLICATE',
		}),
	]);
});

test('buildSemanticGraph reports element handles stored in state', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/Handles.tsrx',
		source: elementHandleInStateSource,
	});
	const handleStart = elementHandleInStateSource.indexOf('input);');

	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_STATE_ELEMENT_HANDLE_UNSERIALIZABLE',
			severity: 'error',
			phase: 'semantic-graph',
			passId: 'tsrx-semantic-graph',
			artifactKeys: ['semanticGraph'],
			title: 'element() handles cannot be stored in state',
			message:
				'Cannot store element handle "input" in state "saved" because element handles are DOM locators, not serializable graph data.',
			why: 'state() values are serialized into markless/state and resumed without running component bodies. An element() handle resolves through DOM locator metadata and must stay outside serialized graph state.',
			primarySpan: {
				filename: 'src/Handles.tsrx',
				start: handleStart,
				end: handleStart + 'input'.length,
			},
			statePath: 'saved',
			source: 'input',
			suggestions: [
				{
					message:
						'Keep element handles in element() bindings and bind them with el={handle}. Store serializable ids, flags, or data in state() instead.',
				},
			],
			docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_ELEMENT_HANDLE_UNSERIALIZABLE',
		}),
	]);
});

test('B918 reports honest element handle guard diagnostics', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/Handles.tsrx',
		source: b918HandleGuardsSource,
	});

	expect(graph.diagnostics.map((diagnostic) => diagnostic.code)).toEqual(
		expect.arrayContaining([
			'MARKLESS_ELEMENT_MODULE_SCOPE',
			'MARKLESS_ELEMENT_HANDLE_UNBOUND',
			'MARKLESS_ELEMENT_HANDLE_RENDER_READ',
		]),
	);
	expect(graph.diagnostics).toEqual(
		expect.arrayContaining([
			expect.objectContaining({
				code: 'MARKLESS_ELEMENT_MODULE_SCOPE',
				message: expect.stringContaining('moduleHandle'),
			}),
			expect.objectContaining({
				code: 'MARKLESS_ELEMENT_HANDLE_UNBOUND',
				severity: 'warning',
				message: expect.stringContaining('unbound'),
			}),
			expect.objectContaining({
				code: 'MARKLESS_ELEMENT_HANDLE_RENDER_READ',
				message: expect.stringContaining('input.textContent'),
			}),
		]),
	);
	expect(graph.diagnostics.map((diagnostic) => diagnostic.message).join('\n')).not.toContain(
		'not an element() handle',
	);

	const nestedGraph = await buildSemanticGraph({
		filename: 'src/NestedHandles.tsrx',
		source: `import { element } from '@markless/core'; function ObjectField(props: { forwarded: unknown }) @{ <input el={props.forwarded.current} /> } function ArrayField(props: { forwarded: unknown }) @{ <input el={props.forwarded[0]} /> } export function App() @{ const input = element<HTMLInputElement | undefined>(); <section><ObjectField forwarded={{ current: input }} /><ArrayField forwarded={[input]} /></section> }`,
	});
	expect(nestedGraph.diagnostics).toEqual(
		expect.arrayContaining([
			expect.objectContaining({
				code: 'MARKLESS_ELEMENT_HANDLE_PROP_UNSUPPORTED',
				message: expect.stringContaining('props.forwarded.current'),
			}),
			expect.objectContaining({
				code: 'MARKLESS_ELEMENT_HANDLE_PROP_UNSUPPORTED',
				message: expect.stringContaining('props.forwarded[0]'),
			}),
		]),
	);
});

test('B918 allows suppressing unbound handle warnings at the read site', async () => {
	const source = `
import { element } from '@markless/core';

export function Handles() @{
	let unbound = element<HTMLButtonElement | undefined>();

	<section>
		// markless-allow MARKLESS_ELEMENT_HANDLE_UNBOUND: read intentionally observes undefined before binding
		<p>{unbound}</p>
	</section>
}
`;
	const graph = await buildSemanticGraph({ filename: 'src/Handles.tsrx', source });

	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_ELEMENT_HANDLE_UNBOUND',
			severity: 'warning',
			suppressed: true,
			suppressionReason: 'read intentionally observes undefined before binding',
		}),
	]);
});

test('buildSemanticGraph reports templates stored or passed as runtime values', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/TemplateAsValue.tsrx',
		source: templateAsValueSource,
	});

	const diagnostics = graph.diagnostics.filter(
		(diagnostic) => diagnostic.code === 'MARKLESS_TEMPLATE_AS_VALUE',
	);
	expect(diagnostics).toHaveLength(5);
	expect(diagnostics[0]).toEqual(
		expect.objectContaining({
			severity: 'error',
			phase: 'semantic-graph',
			title: 'A template is not a value',
			message: expect.stringContaining('banner'),
			why: expect.stringContaining('no VDOM'),
			suggestions: [
				expect.objectContaining({ message: expect.stringContaining('@if/@for') }),
			],
			docsUrl: 'https://markless.dev/errors/MARKLESS_TEMPLATE_AS_VALUE',
		}),
	);
	expect(diagnostics.map((diagnostic) => diagnostic.message)).toEqual([
		expect.stringContaining('banner'),
		expect.stringContaining('rows.push(<li>One</li>)'),
		expect.stringContaining('state(<p>Stored</p>)'),
		expect.stringContaining('computed(() => <article>Card</article>)'),
		expect.stringContaining('tiles'),
	]);
	expect(graph.hostNodes.map((host) => host.tagName)).toEqual(['section']);
	expect(graph.graphBindings.map((binding) => binding.id)).not.toContain('state:view');
	expect(graph.graphBindings.map((binding) => binding.id)).not.toContain('computed:card');
});

test('buildSemanticGraph keeps legal template structure positions valid', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/LegalTemplateStructure.tsrx',
		source: `import { state } from '@markless/core'; import { Link } from '@markless/core/router'; export function App() @{ const open = state(true); <main>@if (open) { <h1>Open</h1> } @else { <h1>Closed</h1> }<Link><strong>Projected</strong></Link></main> }`,
	});
	expect(graph.diagnostics).toEqual([]);
});

test('buildSemanticGraph reports attach on components instead of treating it as a host behavior', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/Dashboard.tsrx',
		source: componentAttachSource,
	});
	const behaviorStart = componentAttachSource.indexOf('chart(config)');

	expect(graph.behaviors).toEqual([]);
	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_ATTACH_HOST_ELEMENT_REQUIRED',
			severity: 'error',
			phase: 'semantic-graph',
			passId: 'tsrx-semantic-graph',
			artifactKeys: ['semanticGraph'],
			title: 'attach can only be bound to host elements',
			message:
				'Cannot bind attach={chart(config)} on component <ChartWrapper>. attach installs DOM behavior and needs a concrete host element owner.',
			why: 'Element behaviors are resumed by locating the owning DOM element. A component is not a DOM locator and may render zero, one, or many host nodes.',
			primarySpan: {
				filename: 'src/Dashboard.tsrx',
				start: behaviorStart,
				end: behaviorStart + 'chart(config)'.length,
			},
			suggestions: [
				{
					message:
						'Move attach={...} to a host element such as <canvas>, or make the component forward behavior to a known host element in its own TSRX body.',
				},
			],
			docsUrl: 'https://markless.dev/errors/MARKLESS_ATTACH_HOST_ELEMENT_REQUIRED',
		}),
	]);
});

const attachStartSource = `
import { state } from '@markless/core';

function mark(element: HTMLElement) {
	element.dataset.ready = 'yes';
}
function Badge() @{
	<i>badge</i>
}

export function App({ children }: { children?: unknown }) @{
	let ran = state('no');
	<main>
		<p attach={mark}>{ran}</p>
		<section attach={(node) => node.focus()}>
			<span>plain</span>
			@if (ran === 'yes') {
				<b>bold</b>
			}
		</section>
		<button onClick={() => (ran = 'yes')}>outside</button>
		<div attach={mark}><button onClick={() => (ran = 'inside')}>inside</button></div>
		<ul attach={mark}>
			@for (const item of ['a']; key item) {
				<li onKeyDown={() => {}}>{item}</li>
			}
		</ul>
		<article attach={mark} onClick={() => {}}>self</article>
		<figure attach={mark} onVisible={() => {}}>visible</figure>
		<aside attach={mark} onIdle={() => {}}>idle</aside>
		<nav attach={mark}><Badge /></nav>
		<header attach={mark}>{children}</header>
		<footer attach={mark} {...{ role: 'contentinfo' }}>spread</footer>
		@for (const row of ['r']; key row) {
			<em attach={mark}>{row}</em>
		}
		@for (const row of ['s']; key row) {
			<s attach={mark} onIdle={() => {}}>{row}</s>
		}
		<canvas hidden={ran === 'no'} attach={mark} />
	</main>
}
`;

const attachHiddenSource = `
function mark(element: HTMLElement) {
	element.dataset.ready = 'yes';
}

export function App() @{
	<main>
		<canvas hidden attach={mark} />
		<div style={{ display: 'none' }}>
			<canvas attach={mark} />
		</div>
		<canvas hidden attach={mark} onIdle={() => {}} />
	</main>
}
`;

test('attach with no onVisible or onIdle on its element starts once the page is idle, with a handler on or inside it and in a @for row too', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/AttachStart.tsrx',
		source: attachStartSource,
	});
	const tagOf = new Map(graph.hostNodes.map((host) => [host.id, host.tagName]));
	const startsWithoutHandler = (eventName: string) =>
		graph.events
			.filter((event) => event.eventName === eventName && event.handlerSource === undefined)
			.map((event) => tagOf.get(event.hostNodeId));

	expect(startsWithoutHandler('idle')).toEqual(['p', 'section', 'div', 'ul', 'article', 'nav', 'header', 'em', 'canvas']);
	expect(startsWithoutHandler('visible')).toEqual([]);
	expect(graph.diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
});

test('attach on an element drawn hidden by a literal starts once the page is idle, as on any other element', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/AttachHidden.tsrx',
		source: attachHiddenSource,
	});
	const tagOf = new Map(graph.hostNodes.map((host) => [host.id, host.tagName]));

	expect(graph.diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
	expect(
		graph.events.filter((event) => event.eventName === 'idle').map((event) => tagOf.get(event.hostNodeId)),
	).toEqual(['canvas', 'canvas', 'canvas']);
});

test('a row attach argument is the row item, a field path in it, a constant or state; another row read is refused by name', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/RowArgs.tsrx',
		source: `
import { state } from '@markless/core';
import { paint } from './paint.ts';

export function App() @{
	let groups = state([{ id: 'g', items: [{ id: 'a', owner: { name: 'n' }, tags: ['t'] }] }]);
	let tone = state('red');
	<main>
		@for (const group of groups; key group.id) {
			<ul onIdle={() => {}}>
				@for (const item of group.items; index i; key item.id) {
					<li onIdle={() => {}} attach={[paint(item), paint(item.owner.name, 'x', tone), paint(i), paint(group.id), paint(item.tags[0])]}>{item.id}</li>
				}
			</ul>
		}
		@for (const { id, owner } of groups[0].items; key id) {
			<p onIdle={() => {}} attach={paint(owner.name)}>{id}</p>
		}
	</main>
}
`,
	});
	const refused = graph.diagnostics.filter((diagnostic) => diagnostic.code === 'MARKLESS_ROW_BEHAVIOR_INPUT_UNSUPPORTED');
	expect(refused.map((diagnostic) => diagnostic.message.split(' is an argument')[0])).toEqual(['i', 'group.id', 'item.tags[0]']);
	expect(
		graph.behaviors.map((behavior) => behavior.rowItemInputs ?? []),
	).toEqual([[{ inputIndex: 0, path: [] }], [{ inputIndex: 0, path: ['owner', 'name'] }], [], [], [], [{ inputIndex: 0, path: ['owner', 'name'] }]]);
});

test('buildSemanticGraph reports graph destructuring defaults as unsupported aliases', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/Menu.tsrx',
		source: graphDestructureDefaultSource,
	});
	const defaultStart = graphDestructureDefaultSource.indexOf('menuTitle = "Untitled"');

	expect(graph.aliases).toEqual([]);
	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_STATE_DESTRUCTURE_DEFAULT_UNSUPPORTED',
			severity: 'error',
			phase: 'semantic-graph',
			passId: 'tsrx-semantic-graph',
			artifactKeys: ['semanticGraph'],
			title: 'Graph destructuring defaults are not supported yet',
			message:
				'Cannot create graph alias "menuTitle" from "menu.title" with a default value.',
			why: 'A destructuring default must run only when the property value is undefined. The current graph alias artifact can represent a graph path, but not a fallback expression without changing JavaScript semantics.',
			primarySpan: {
				filename: 'src/Menu.tsrx',
				start: defaultStart,
				end: defaultStart + 'menuTitle = "Untitled"'.length,
			},
			statePath: 'menu.title',
			source: 'menuTitle = "Untitled"',
			docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_DESTRUCTURE_DEFAULT_UNSUPPORTED',
		}),
	]);
});

test('keyed rows classify a direct element handle identifier as repeat-owned', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/RowHandles.tsrx',
		source: `import { element, state } from '@markless/core';
export function App() @{
	const rows = state([{ id: 'a' }]);
	const row = element<HTMLTableRowElement[]>();
	<table><tbody>@for (const item of rows; key item.id) { <tr el={row}><td>{item.id}</td></tr> }</tbody></table>
}`,
	});

	expect(graph.diagnostics).toEqual([]);
	expect(graph.elementHandleBindings).toEqual([
		expect.objectContaining({
			handleName: 'row',
			rowOwner: { repeatId: 'repeat:0', keyPath: ['id'] },
		}),
	]);
});

test('keyed rows reject non-identifier element handle bindings with a named diagnostic', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/UnsupportedRowHandle.tsrx',
		source: `import { element, state } from '@markless/core';
export function App() @{
	const rows = state([{ id: 'a' }]);
	const row = { current: element<HTMLTableRowElement>() };
	<table><tbody>@for (const item of rows; key item.id) { <tr el={row.current}><td>{item.id}</td></tr> }</tbody></table>
}`,
	});

	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_ROW_ELEMENT_HANDLE_UNSUPPORTED',
			message:
				'Cannot bind el={row.current} inside a keyed repeat. A row host takes a declared element() handle, named directly (el={row}) or as one member off a shared() instance (el={select.optionEls}). markless debugging playbook: read agent/markless.md in the installed @markless/core package',
		}),
	]);
});

test.each([
	['@if', '<li>@if (item.on) { <b el={marks}>x</b> }</li>'],
	['@if', '<li>@if (item.on) { <i>n</i> } @else { <b el={marks}>x</b> }</li>'],
	['@switch', '<li>@switch (item.id) { @case "a": { <b el={marks}>x</b> } @default: { <i>n</i> } }</li>'],
	['<Card>', '<li><Card><b el={marks}>x</b></Card></li>'],
	['', '<li el={marks}>@if (item.on) { <b>x</b> }</li>'],
	['', '<li><Card>c</Card><b el={marks}>x</b>@if (item.on) { <i>n</i> }</li>'],
])('a handle bound inside %s in a row is refused, and one the row always has is not: %s', async (block, row) => {
	const result = await compileTsrxModule({
		filename: 'src/RowMarks.tsrx',
		source: `import { element, state } from '@markless/core';
function Card({ children }: { readonly children?: unknown }) @{ <section>{children}</section> }
export default function App() @{
	let items = state([{ id: 'a', on: true }]);
	const marks = element<HTMLElement[]>();
	<ul><button onClick={() => { items = [...items]; marks[0]?.focus(); }}>go</button>@for (const item of items; key item.id) { ${row} }</ul>
}`,
		symbols: [],
	});
	const errors = Object.values(result)
		.flatMap((artifact) => artifact?.diagnostics ?? [])
		.filter((diagnostic) => diagnostic.severity === 'error');
	expect([...new Set(errors.map(({ code, message }) => `${code}: ${message.split(':')[0]}`))]).toEqual(
		block
			? [`MARKLESS_ROW_ELEMENT_HANDLE_UNSUPPORTED: Cannot bind el={marks} inside ${block} in a @for row`]
			: [],
	);
});

test('a repeat with neither a graph node nor a readable collection expression fails closed', () => {
	const filename = 'src/UnreadableCollection.tsrx';
	const source = `export function App() @{
	<ul>@for (const entry of nav; key entry.href) { <li>{entry.title}</li> }</ul>
}`;
	const graph = createMutableSemanticGraphArtifact(filename);
	const state = createWalkState({
		filename,
		source,
		graph,
		frameworkApiImports: new Map(),
	});
	state.currentHostNodeId = 'h0';
	// A collection node without a source range: the walk can neither resolve a
	// graph path from it nor read its authored text back.
	const node = {
		type: 'ForOfStatement',
		start: source.indexOf('@for'),
		end: source.lastIndexOf('}'),
		left: { type: 'Identifier', name: 'entry' },
		right: { type: 'Identifier', name: 'nav' },
		key: {
			type: 'MemberExpression',
			start: source.indexOf('entry.href'),
			end: source.indexOf('entry.href') + 'entry.href'.length,
		},
		body: { type: 'BlockStatement', body: [] },
	} as unknown as AnyNode;

	expect(collectKeyedRepeat(node, state)).toBeNull();
	expect(graph.keyedRepeats).toEqual([]);
	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_REPEAT_COLLECTION_UNREADABLE',
			severity: 'error',
			passId: 'tsrx-semantic-graph',
			primarySpan: expect.objectContaining({ filename }),
		}),
	]);
});

test('buildSemanticGraph does not read an async result key named like a module-mate prop', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/Kiosk.tsrx',
		source: `
import { state, computed } from '@markless/core';

function Plaque({ caption, tone }) @{
	<i data-tone={tone}>{caption}</i>
}

export function App() @{
	let shift = state(1);
	const roster = computed(async () => {
		const current = shift;
		await Promise.resolve();
		return { caption: 'Roster ' + current, detail: { tone: 'calm' } };
	});

	<main>
		<button onClick={() => shift = shift + 1}>Next</button>
		@try {
			<>
				<h2>{roster.caption}</h2>
				<Plaque caption="plaque" tone={roster.detail.tone} />
			</>
		} @pending {
			<p>Waiting</p>
		}
	</main>
}
`,
	});

	expect(graph.diagnostics).toEqual([]);
});

test('buildSemanticGraph captures a graph read in a computed object key after the await', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/KioskKey.tsrx',
		source: `
import { state, computed } from '@markless/core';

export function App() @{
	let slot = state('am');
	const roster = computed(async () => {
		await Promise.resolve();
		return { [slot]: 'open' };
	});

	@try {
		<p>{roster.am}</p>
	} @pending {
		<p>Waiting</p>
	}
}
`,
	});

	expect(graph.diagnostics).toEqual([]);
});

test('a direct eval inside a component that reads its names, or cannot be read, fails the build', async () => {
	const source = `import { state } from '@markless/core'; import { clamp } from './clamp.ts'; export function Tally({ step }) @{ let total = state(0); const code = 'total++'; <div><button onClick={() => { eval('total++'); }}>a</button><button onClick={() => { eval(\`clamp(step)\`); }}>b</button><button onClick={() => { eval(code); }}>c</button><button onClick={() => { eval('Math.max(1, 2).total'); (0, eval)('total'); }}>d</button>{total}</div> }`;
	const graph = await buildSemanticGraph({
		filename: 'src/EvalCounter.tsrx',
		source,
	});
	const evals = graph.diagnostics.filter(
		(diagnostic) => diagnostic.code === 'MARKLESS_DIRECT_EVAL_UNSUPPORTED',
	);

	expect(evals.map((diagnostic) => [diagnostic.severity, diagnostic.message])).toEqual([
		[
			'error',
			'`eval` in `Tally` runs code that reads `total`, but handlers and render code run in their own modules, where `total` is not defined.',
		],
		[
			'error',
			'`eval` in `Tally` runs code that reads `clamp`, but handlers and render code run in their own modules, where `clamp` is not defined.',
		],
		[
			'error',
			"`eval` in `Tally` runs code the compiler cannot read, so it cannot tell whether that code needs this component's names; handlers and render code run in their own modules, where those names are not defined.",
		],
	]);
	expect(evals[0]?.primarySpan?.start).toBe(source.indexOf("eval('total++')"));
});
