import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';
import { linkedRenderDataBoundarySymbols } from '../src/passes/link/interface-link.ts';
import { UNLINKED_RENDER } from './support/unlinked-render.ts';

const OWN_STATE_CHILD = `
import { state } from '@markless/core';

function Panel({ label }) @{
	let hits = state(0);
	<em class="panel" onClick={() => hits = hits + 1}>{label}{hits}</em>
}

export function App() @{
	let armed = state(false);

	<main>
		<button type="button" onClick={() => armed = !armed}>Arm</button>
		@if (armed) { <Panel label="ready" /> }
	</main>
}
`;

async function compilePage(source: string, filename = 'src/PagePanel.tsui') {
	return compileTsrxModule({ filename, source, symbols: [] });
}

function linkInput(compiled: Awaited<ReturnType<typeof compilePage>>) {
	return {
		compiled,
		link: {},
		clientLink: true,
		renderDataId: 'virtual:render-data',
		resolverId: 'virtual:resolver',
		symbolModuleId: (symbolId: string) => `virtual:symbol:${symbolId}`,
		boundaryExportName: (index: number) => `boundaryUpdate${String(index)}`,
	} as const;
}

test('an arm holding a component that keeps its own value is recorded as an escalation candidate', async () => {
	const compiled = await compilePage(OWN_STATE_CHILD);
	const candidates = compiled.symbolModules.armEscalationCandidates ?? [];
	expect(candidates).toHaveLength(1);
	expect(candidates[0]?.branchSiteId).toBeTruthy();
	expect(candidates[0]?.symbolId).toBeTruthy();
});

// Fail-closed: a candidate the page cannot re-render, because a component it
// renders has no interface in this compile, keeps its loud refusal.
test('a candidate the page cannot re-render still carries its loud refusal', async () => {
	const compiled = await compilePage(OWN_STATE_CHILD + UNLINKED_RENDER);
	const diagnostic = compiled.symbolModules.diagnostics.find(
		(candidate) => candidate.code === 'MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED',
	);
	expect(diagnostic?.severity).toBe('error');
	expect(diagnostic?.message).toContain('keeps a `hits` of its own');
});

test('a candidate the page can re-render ships with no refusal', async () => {
	const compiled = await compilePage(OWN_STATE_CHILD);
	expect(
		compiled.symbolModules.diagnostics.find(
			(candidate) => candidate.code === 'MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED',
		),
	).toBeUndefined();
});

// A linker that names no branch export fulfills nothing: the capability stays
// off and the build keeps refusing the shape.
test('no branch escalation symbol is emitted unless the linker names branch exports', async () => {
	const compiled = await compilePage(OWN_STATE_CHILD);
	const symbols = linkedRenderDataBoundarySymbols(linkInput(compiled) as never);
	expect(symbols.filter((symbol) => symbol.manifest.kind === 'branch-update')).toHaveLength(0);
});

test('a linker that names branch exports fulfills the candidate with a prerender re-render', async () => {
	const compiled = await compilePage(OWN_STATE_CHILD);
	const candidate = (compiled.symbolModules.armEscalationCandidates ?? [])[0]!;
	const symbols = linkedRenderDataBoundarySymbols({
		...linkInput(compiled),
		branchExportName: (index: number) => `branchUpdate${String(index)}`,
	} as never);
	const escalation = symbols.find((symbol) => symbol.manifest.kind === 'branch-update');
	expect(escalation?.branchSiteId).toBe(candidate.branchSiteId);
	expect(escalation?.row.id).toBe(candidate.symbolId);
	expect(escalation?.module.source).toContain('renderPrerenderBranch');
	expect(escalation?.module.source).toContain(JSON.stringify(candidate.branchSiteId));
	// The arm the flip asked for decides the render; the module never re-derives it.
	expect(escalation?.module.source).toContain('arm: context.arm');
});

test('an escalating branch shows its arm with no content without rendering the page', async () => {
	const compiled = await compilePage(OWN_STATE_CHILD);
	const candidate = (compiled.symbolModules.armEscalationCandidates ?? [])[0]!;
	expect(candidate.emptyArms).toEqual([1]);
	const source = linkedRenderDataBoundarySymbols({
		...linkInput(compiled),
		branchExportName: (index: number) => `branchUpdate${String(index)}`,
	} as never).find((symbol) => symbol.manifest.kind === 'branch-update')!.module.source;
	const emptyAnswer = source.indexOf(`[1].includes(context.arm)) return { arm: context.arm, html: '', resolved: true }`);
	expect(emptyAnswer).toBeGreaterThan(-1);
	expect(emptyAnswer).toBeLessThan(source.indexOf('await renderPrerenderBranch('));
});

test('an escalating branch whose every arm holds content answers each arm from a render', async () => {
	const compiled = await compilePage(
		OWN_STATE_CHILD.replace('@if (armed) { <Panel label="ready" /> }', '@if (armed) { <Panel label="ready" /> } @else { <Panel label="idle" /> }'),
	);
	const candidate = (compiled.symbolModules.armEscalationCandidates ?? [])[0]!;
	expect(candidate.emptyArms).toBeUndefined();
	const source = linkedRenderDataBoundarySymbols({
		...linkInput(compiled),
		branchExportName: (index: number) => `branchUpdate${String(index)}`,
	} as never).find((symbol) => symbol.manifest.kind === 'branch-update')!.module.source;
	expect(source).not.toContain('.includes(context.arm)');
});

// The flip replaces the whole range from a fresh render, so the compiler's
// per-arm plan must not also register: the served arm already carries it.
test('an escalating branch is marked in the view and carries no per-arm plan', async () => {
	const compiled = await compilePage(OWN_STATE_CHILD);
	const candidate = (compiled.symbolModules.armEscalationCandidates ?? [])[0]!;
	const branch = (compiled.protocolView.branches ?? []).find(
		(record) => record.id === candidate.branchSiteId,
	);
	expect(branch?.escalates).toBe(true);
	expect(branch?.armRecords).toBeUndefined();
	expect(branch?.symbolId).toBe(candidate.symbolId);
});

test('a branch the compiler can rebuild keeps its per-arm plan and no escalation mark', async () => {
	const compiled = await compilePage(`
import { state } from '@markless/core';

export function App() @{
	let armed = state(false);

	<main>
		<button type="button" onClick={() => armed = !armed}>Arm</button>
		@if (armed) { <em class="plain">ready</em> }
	</main>
}
`);
	expect(compiled.symbolModules.armEscalationCandidates ?? []).toHaveLength(0);
	const branch = (compiled.protocolView.branches ?? [])[0];
	expect(branch?.escalates).toBeUndefined();
	expect(branch?.armRecords).toBeDefined();
});

const IMPORTED_COUNTER = `
import { state } from '@markless/core';

export function Counter({ label }) @{
	let hits = state(0);
	<em class="counter" onClick={() => hits = hits + 1}>{label}{hits}</em>
}
`;

async function compileHost(props: string) {
	const child = await compileTsrxModule({
		filename: 'src/Counter.tsui',
		source: IMPORTED_COUNTER,
		symbols: [],
	});
	return compileTsrxModule({
		filename: 'src/Host.tsui',
		source: `
import { state } from '@markless/core';
import { Counter } from './Counter.tsui';

export function App() @{
	let armed = state(false);
	let name = state('ready');

	<main>
		<button type="button" onClick={() => armed = !armed}>Arm</button>
		@if (armed) { <Counter ${props} /> }
	</main>
}
`,
		symbols: [],
		importedModuleInterfaces: { './Counter.tsui': child.moduleGraphInterface },
	});
}

// Given only constants, an imported child renders in the browser exactly as the server rendered it.
test('an imported child given only constants escalates and says it renders in the browser', async () => {
	const result = await compileHost('label="ready"');
	expect(result.symbolModules.armEscalationCandidates ?? []).toHaveLength(1);
	expect(
		result.symbolModules.diagnostics.find(
			(candidate) => candidate.code === 'MARKLESS_BRANCH_ARM_RENDERS_IN_BROWSER',
		),
	).toMatchObject({
		severity: 'warning',
		message: expect.stringContaining('by running <Counter>'),
	});
});

test('an imported child given a value that changes escalates and says it renders in the browser', async () => {
	const result = await compileHost('label={name}');
	expect(result.symbolModules.armEscalationCandidates ?? []).toHaveLength(1);
	expect(
		result.symbolModules.diagnostics.find(
			(candidate) => candidate.code === 'MARKLESS_BRANCH_ARM_RENDERS_IN_BROWSER',
		),
	).toMatchObject({
		severity: 'warning',
		message: expect.stringContaining('by running <Counter>'),
	});
	expect(
		result.symbolModules.diagnostics.find(
			(candidate) => candidate.code === 'MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED',
		),
	).toBeUndefined();
});

const PANEL_FAMILY = `
import { shared, state } from '@markless/core';

export const panelState = shared(() => {
	const panel = state({ open: false });
	return { ...panel };
}, { scope: 'subtree' });

export function PanelRoot({ children }) @{
	const panel = panelState();
	<div ui-open={panel.open}>{children}</div>
}

export function PanelToggle({ children }) @{
	const panel = panelState();
	<button aria-expanded={panel.open ? 'true' : 'false'} onClick={() => panel.open = !panel.open}>{children}</button>
}
`;

const FRAME = `
import { state } from '@markless/core';

export function Frame({ children }) @{
	let hits = state(0);
	<section onClick={() => hits = hits + 1}>{hits}{children}</section>
}
`;

// Projected children render with the page, so an imported child given them runs in the browser like one given constants.
for (const [shape, childSource, names, arm, runs, widget] of [
	['a family root holding its parts', PANEL_FAMILY, 'PanelRoot, PanelToggle', '<PanelRoot><PanelToggle>Open</PanelToggle></PanelRoot>', 'PanelRoot', true],
	['a stateful frame holding page markup', FRAME, 'Frame', '<Frame><p>{label}</p></Frame>', 'Frame', false],
] as const)
	test(`an imported child given children escalates: ${shape}`, async () => {
		const child = await compileTsrxModule({ filename: 'src/Parts.tsui', source: childSource, symbols: [] });
		const compileWith = (unlinked: string) =>
			compileTsrxModule({
				filename: 'src/PartsHost.tsui',
				source:
					`
import { state } from '@markless/core';
import { ${names} } from './Parts.tsui';

export function App() @{
	let label = state('note');
	let visible = state(false);

	<main>
		@if (visible) { ${arm} }
		<button type="button" onClick={() => visible = !visible}>Show</button>
	</main>
}
` + unlinked,
				symbols: [],
				importedModuleInterfaces: { './Parts.tsui': child.moduleGraphInterface },
			});
		const result = await compileWith('');
		expect(result.symbolModules.armEscalationCandidates ?? []).toHaveLength(1);
		// Only an arm that can root a widget files one, so a page without such an @if downloads nothing for it.
		const escalation = linkedRenderDataBoundarySymbols({
			...linkInput(result),
			link: { importedModuleInterfaces: { './Parts.tsui': child.moduleGraphInterface } },
			branchExportName: (index: number) => `branchUpdate${String(index)}`,
		} as never).find((symbol) => symbol.manifest.kind === 'branch-update');
		expect(result.symbolModules.armEscalationCandidates?.[0]?.rootsWidgets === true).toBe(widget);
		expect(escalation?.module.source.includes('for (const definition of rendered.sharedDefinitions ?? [])')).toBe(widget);
		expect(
			result.symbolModules.diagnostics.map((candidate) => [candidate.code, candidate.severity, candidate.message]),
		).toEqual([
			[
				'MARKLESS_BRANCH_ARM_RENDERS_IN_BROWSER',
				'warning',
				`when visible changes, the browser renders this @if's content by running <${runs}>, instead of rebuilding it from compiled markup. Each time the content appears, <${runs}> starts fresh: anything it kept from the last time it was shown is gone.`,
			],
		]);
		const unlinked = await compileWith(UNLINKED_RENDER);
		expect(
			unlinked.symbolModules.diagnostics.find(
				(candidate) => candidate.code === 'MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED',
			)?.message,
		).toBe(`this @if (visible) cannot be rebuilt when visible changes because <${runs}> has to run to produce its content.`);
	});

const IMPORTED_SCENE = `
function describe(seed) {
	return 'scene-' + seed;
}

export function Scene({ seed }) @{
	<p title={seed}>{describe(seed)}</p>
}
`;

// No state and no handler: the child publishes markup, but what it shows moves with the caller's value.
test('an imported child showing a value derived from a changing prop escalates', async () => {
	const child = await compileTsrxModule({
		filename: 'src/Scene.tsui',
		source: IMPORTED_SCENE,
		symbols: [],
	});
	const result = await compileTsrxModule({
		filename: 'src/SceneHost.tsui',
		source: `
import { state } from '@markless/core';
import { Scene } from './Scene.tsui';

export function App() @{
	let view = state('none');
	let seed = state(3);

	<main>
		<button type="button" onClick={() => view = 'scene'}>Show</button>
		<button type="button" onClick={() => seed = seed + 1}>Seed</button>
		@switch (view) {
			@case 'scene': { <Scene seed={seed} /> }
			@default: { <p>none</p> }
		}
	</main>
}
`,
		symbols: [],
		importedModuleInterfaces: { './Scene.tsui': child.moduleGraphInterface },
	});
	expect(result.symbolModules.armEscalationCandidates ?? []).toHaveLength(1);
	expect(
		result.symbolModules.diagnostics.find(
			(candidate) => candidate.code === 'MARKLESS_BRANCH_ARM_RENDERS_IN_BROWSER',
		),
	).toMatchObject({
		severity: 'warning',
		message: expect.stringContaining('by running <Scene>'),
	});
});

const ASYNC_LIST_IN_IF = `
import { computed, state } from '@markless/core';

async function find(term) {
	return [{ slug: term, title: term }];
}

export function Finder() @{
	let shown = state(false);
	let term = state('');
	const found = computed(async () => await find(term));

	<section>
		<button type="button" onClick={() => shown = !shown}>Find</button>
		@if (shown) {
			<ol>
				@try {
					@for (const hit of found; key hit.slug) {
						<li>{hit.title}</li>
					}
				} @pending {
					<li>Waiting</li>
				}
			</ol>
		}
	</section>
}
`;

test('an @if holding a @try block escalates, with no warning: the value it waits on lives outside it', async () => {
	const compiled = await compilePage(ASYNC_LIST_IN_IF, 'src/Finder.tsui');
	const candidates = compiled.symbolModules.armEscalationCandidates ?? [];
	expect(candidates).toHaveLength(1);
	expect(compiled.symbolModules.diagnostics).toEqual([]);
	const unlinked = await compilePage(ASYNC_LIST_IN_IF + UNLINKED_RENDER, 'src/Finder.tsui');
	expect(
		unlinked.symbolModules.diagnostics.find(
			(candidate) => candidate.code === 'MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED',
		)?.message,
	).toBe('this @if (shown) cannot be rebuilt when shown changes because it holds a @try block.');
	const symbols = linkedRenderDataBoundarySymbols({
		...linkInput(compiled),
		branchExportName: (index: number) => `branchUpdate${String(index)}`,
	} as never);
	expect(
		symbols.find((symbol) => symbol.manifest.kind === 'branch-update')?.branchSiteId,
	).toBe(candidates[0]?.branchSiteId);
});

const PRESSES_IN_TRY = ASYNC_LIST_IN_IF.replace('<li>{hit.title}</li>', '<li><Presses /></li>');

test('a component inside the @try block of an @if keeps the warning, at the @if, and markless-allow quiets it', async () => {
	const warnings = async (source: string) =>
		(await compilePage(source + PRESSES, 'src/Finder.tsui')).symbolModules.diagnostics.filter(
			(candidate) => candidate.code === 'MARKLESS_BRANCH_ARM_RENDERS_IN_BROWSER',
		);
	const [warning, ...others] = await warnings(PRESSES_IN_TRY);
	expect(others).toEqual([]);
	expect(warning?.primarySpan?.start).toBe(PRESSES_IN_TRY.indexOf('@if (shown)'));
	const allowed = PRESSES_IN_TRY.replace(
		'@if (shown)',
		'// markless-allow MARKLESS_BRANCH_ARM_RENDERS_IN_BROWSER: each search starts over\n\t\t@if (shown)',
	);
	const compiled = await compilePage(allowed + PRESSES, 'src/Finder.tsui');
	expect(collectTsrxModuleDiagnostics(compiled)).toEqual([expect.objectContaining({ suppressed: true })]);
});

const CHECKED_ROWS_IN_IF = `
import { state } from '@markless/core';

const THEMES = [{ id: 'dusk', title: 'Dusk' }, { id: 'noon', title: 'Noon' }];

export function ThemeMenu() @{
	let open = state(true);
	let theme = state('noon');

	<nav>
		<button type="button" onClick={() => open = !open}>Themes</button>
		@if (open) {
			<menu>
				@for (const entry of THEMES; key entry.id) {
					<li aria-current={theme === entry.id ? 'true' : undefined} onClick={() => theme = entry.id}>{entry.title}</li>
				}
			</menu>
		}
	</nav>
}
`;

const NESTED_IF_IN_IF = `
import { computed, state } from '@markless/core';

export function Filters() @{
	let visible = state(true);
	let picks = state([]);
	const count = computed(() => picks.length);

	<aside>
		<button type="button" onClick={() => visible = !visible}>Filter</button>
		@if (visible) {
			<fieldset>
				<label onClick={() => picks = ['open']}>Open</label>
				@if (count > 0) {
					<button type="button" onClick={() => picks = []}>Reset</button>
				}
			</fieldset>
		}
	</aside>
}
`;

const PRESSES = `
function Presses() @{
	let presses = state(0);
	<button type="button" onClick={() => presses++}>{presses}</button>
}
`;
const RESET = '<button type="button" onClick={() => picks = []}>Reset</button>';
const COMPONENT_IN_NESTED_IF = NESTED_IF_IN_IF.replace(RESET, '<Presses />') + PRESSES;
const COMPONENT_BESIDE_ROWS = CHECKED_ROWS_IN_IF.replace('</menu>', '<Presses /></menu>') + PRESSES;
const COMPONENT_BESIDE_NESTED_IF = NESTED_IF_IN_IF.replace('</fieldset>', '<Presses /></fieldset>') + PRESSES;

for (const [shape, source, filename, test_, runs, refusal] of [
	[
		'rows whose attribute reads state from outside the row, beside a component',
		COMPONENT_BESIDE_ROWS,
		'src/ThemeMenu.tsui',
		'open',
		'the @for block it holds',
		'a repeated row inside it holds an attribute binding',
	],
	[
		'a nested @if beside a component',
		COMPONENT_BESIDE_NESTED_IF,
		'src/Filters.tsui',
		'visible',
		'the @if it holds',
		'it holds a branch binding',
	],
] as const)
	test(`an @if holding ${shape} escalates and names what the browser runs`, async () => {
		const compiled = await compilePage(source, filename);
		const candidates = compiled.symbolModules.armEscalationCandidates ?? [];
		expect(candidates).toHaveLength(1);
		const warning = compiled.symbolModules.diagnostics.find(
			(candidate) => candidate.code === 'MARKLESS_BRANCH_ARM_RENDERS_IN_BROWSER',
		);
		expect(warning).toMatchObject({ severity: 'warning' });
		expect(warning?.message).toBe(
			`when ${test_} changes, the browser renders this @if's content by running ${runs}, instead of rebuilding it from compiled markup. Each time the content appears, ${runs} starts fresh: anything it kept from the last time it was shown is gone.`,
		);
		expect(
			compiled.symbolModules.diagnostics.find(
				(candidate) => candidate.code === 'MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED',
			),
		).toBeUndefined();
		const unlinked = await compilePage(source + UNLINKED_RENDER, filename);
		expect(
			unlinked.symbolModules.diagnostics.find(
				(candidate) => candidate.code === 'MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED',
			)?.message,
		).toBe(`this @if (${test_}) cannot be rebuilt when ${test_} changes because ${refusal}.`);
		const symbols = linkedRenderDataBoundarySymbols({
			...linkInput(compiled),
			branchExportName: (index: number) => `branchUpdate${String(index)}`,
		} as never);
		expect(
			symbols.find((symbol) => symbol.manifest.kind === 'branch-update')?.branchSiteId,
		).toBe(candidates[0]?.branchSiteId);
	});

const SHAPES_IN_NESTED_IF = {
	elements: RESET,
	'a further @if': '<p>@if (count > 1) { <b>many</b> } @else { <i>one</i> }</p>',
	'a list': '<ul>@for (const pick of picks; key pick) { <li>{pick}</li> }</ul>',
};

for (const [shape, content] of Object.entries(SHAPES_IN_NESTED_IF))
	test(`an @if holding a nested @if of ${shape} still escalates, with no warning: nothing in it can start fresh`, async () => {
		const compiled = await compilePage(NESTED_IF_IN_IF.replace(RESET, content), 'src/Filters.tsui');
		expect(compiled.symbolModules.armEscalationCandidates).toContainEqual(
			expect.objectContaining({ branchSiteId: 'branch-site:0' }),
		);
		expect(compiled.symbolModules.diagnostics).toEqual([]);
	});

test('an @if holding rows that read state from outside the row still escalates, with no warning', async () => {
	const compiled = await compilePage(CHECKED_ROWS_IN_IF, 'src/ThemeMenu.tsui');
	expect(compiled.symbolModules.armEscalationCandidates ?? []).toHaveLength(1);
	expect(compiled.symbolModules.diagnostics).toEqual([]);
});

test('a component inside a nested @if keeps the warning on both', async () => {
	const compiled = await compilePage(COMPONENT_IN_NESTED_IF, 'src/Filters.tsui');
	expect(
		compiled.symbolModules.diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.source]).sort(),
	).toEqual([
		['MARKLESS_BRANCH_ARM_RENDERS_IN_BROWSER', 'count > 0'],
		['MARKLESS_BRANCH_ARM_RENDERS_IN_BROWSER', 'visible'],
	]);
});

const NESTED_ARM_DERIVE = `
import { computed, state } from '@markless/core';

async function load(id) {
	return { name: 'item-' + id };
}

function Form({ id }) @{
	const item = computed(async () => load(id));
	let busy = state(false);
	const locked = computed(() => false || busy);
	@try {
		<button disabled={locked} onClick={() => busy = !busy}>{item.name}</button>
	} @pending {
		<span>Loading</span>
	}
}

function Shell() @{
	let open = state(false);
	<section>
		<button onClick={() => open = !open}>Open</button>
		@if (open) { <Form id={1} /> }
	</section>
}

export default function Page() @{
	<main><h1>Items</h1><Shell /></main>
}
`;

// An arm rendered two components below the page names its values through every edge prefix on the way down.
test('a linked render loads a same-file symbol through nested component edge prefixes', async () => {
	const compiled = await compilePage(NESTED_ARM_DERIVE, 'src/NestedArm.tsui');
	const symbols = linkedRenderDataBoundarySymbols({
		...linkInput(compiled),
		branchExportName: (index: number) => `branchUpdate${String(index)}`,
	} as never);
	const source = symbols.find((symbol) => symbol.manifest.kind === 'branch-update')?.module.source ?? '';
	const loader = /function marklessLoadLinkedSymbol\(symbolId\) \{[\s\S]*?\n\}/.exec(source)?.[0];
	expect(loader).toBeDefined();
	const prefixes = [...loader!.matchAll(/startsWith\("(c\d+:)"\)/g)].map((match) => match[1]!);
	expect(prefixes.length).toBeGreaterThan(1);
	const loaded: string[] = [];
	const load = new Function('marklessLoadLocalSymbol', `${loader}\nreturn marklessLoadLinkedSymbol;`)(
		(symbolId: string) => loaded.push(symbolId),
	) as (symbolId: string) => void;
	for (const outer of prefixes) for (const inner of prefixes) load(`${outer}${inner}symbol:7`);
	expect(new Set(loaded)).toEqual(new Set(['symbol:7']));
});

const visitsPage = (declared: string, arm: string) => `
import { computed, shared, state } from '@markless/core';
import { load } from './load.ts';

const visits = shared(() => {
	const count = computed(async () => await load());
	return { count };
}, { key: 'visits' });

function SharedCount() @{
	const seen = visits();
	@try { <em>{seen.count}</em> } @pending { <em>Loading</em> }
}

function OwnCount() @{
	const count = computed(async () => await load());
	@try { <em>{count}</em> } @pending { <em>Loading</em> }
}

function Hits() @{
	let hits = state(0);
	<em onClick={() => hits = hits + 1}>{hits}</em>
}

export function App() @{
	let open = state(false);
	${declared}

	<main>
		<button type="button" onClick={() => open = !open}>Open</button>
		@if (open) { ${arm} }
	</main>
}
`;

// A component starts over each time it opens, so only a value that outlives the arm can be left with an old answer.
for (const [shape, declared, arm, asks] of [
	[
		'a @try over a value the page keeps',
		'const total = computed(async () => await load());',
		'@try { <p>{total}</p> } @pending { <p>Loading</p> }',
		true,
	],
	[
		'that @try inside a nested @if',
		'let more = state(true); const total = computed(async () => await load());',
		'<div>@if (more) { @try { <p>{total}</p> } @pending { <p>Loading</p> } }</div>',
		true,
	],
	['a component that shows a shared value', '', '<SharedCount />', true],
	['a component that keeps its own value', '', '<OwnCount />', false],
	['a component with no async value', '', '<Hits />', false],
] as const)
	test(`a flip ${asks ? 'asks again after a save for' : 'carries no re-ask code for'} ${shape}`, async () => {
		const compiled = await compilePage(visitsPage(declared, arm));
		const flips = linkedRenderDataBoundarySymbols({
			...linkInput(compiled),
			branchExportName: (index: number) => `branchUpdate${String(index)}`,
		} as never).filter((symbol) => symbol.manifest.kind === 'branch-update');
		expect(flips.length).toBeGreaterThan(0);
		for (const flip of flips) expect(flip.module.source.includes('fns/ask-when-shown')).toBe(asks);
	});

const listPage = (arm: string) => `
import { state } from '@markless/core';

function Row({ name }: { readonly name: string }) @{
	let hits = state(0);
	<li onClick={() => hits = hits + 1}>{name + hits}</li>
}

function List({ names }: { readonly names: readonly string[] }) @{
	<ul>@for (const name of names; key name) { <li>{name}</li> }</ul>
}

function Panel({ names }: { readonly names: readonly string[] }) @{
	let hits = state(0);
	<section onClick={() => hits = hits + 1}><b>{hits}</b><List names={names} /></section>
}

export function App() @{
	let open = state(false);
	let names = state(['a']);
	<main>
		<button type="button" onClick={() => open = !open}>Open</button>
		<button type="button" onClick={() => names = [...names, 'b']}>Add</button>
		@if (open) { ${arm} }
		<ul>@for (const name of names; key name) { <li>{name}</li> }</ul>
	</main>
}
`;

// Only an arm that draws rows carries the code that notes them, whatever lists the page has elsewhere.
for (const [shape, arm, notes] of [
	['a list of its own', '<ul>@for (const name of names; key name) { <Row name={name} /> }</ul>', true],
	['a component that renders one with a list', '<Panel names={names} />', true],
	['a component with no list', '<Row name="one" />', false],
] as const)
	test(`a flip ${notes ? 'notes what its rows show for' : 'carries no row code for'} ${shape}`, async () => {
		const compiled = await compilePage(listPage(arm));
		const flips = linkedRenderDataBoundarySymbols({
			...linkInput(compiled),
			branchExportName: (index: number) => `branchUpdate${String(index)}`,
		} as never).filter((symbol) => symbol.manifest.kind === 'branch-update');
		expect(flips.length).toBeGreaterThan(0);
		for (const flip of flips) expect(flip.module.source.includes('fns/drawn-rows')).toBe(notes);
	});
