import { expect, test } from 'vitest';
import {
	buildSemanticGraph,
	compileTsrxModule,
	createRenderData,
	lowerStateAccess,
} from '../src/index.ts';
import { planPayloadArena } from '../src/passes/payload-arena.ts';
import { createProtocolViewPayload } from '../src/passes/protocol-view.ts';
import { planPublicRender } from '../src/passes/public-render/plan.ts';
import { planSymbolResolver } from '../src/passes/symbol-resolver.ts';
import { UNLINKED_RENDER } from './support/unlinked-render.ts';

const refusalOf = (result: Awaited<ReturnType<typeof compileTsrxModule>>) =>
	result.symbolModules.diagnostics.find(
		(diagnostic) =>
			diagnostic.code === 'MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED' && diagnostic.severity === 'error',
	);

// D1 tier 3 inside arms (T104): an @if inside an async boundary arm gets real
// flip machinery — a branch record nested under the boundary's armRecords in
// the arm's own anchor space, plus a flip module that rebuilds only the
// branch range (static parts + graph-read slots + repeat rows, no component
// execution). When the @if content needs component execution, the compiler
// escalates to the boundary's arm re-render AND says so in author words (D2/D4).

const menuShapedSource = `
import { computed, state } from '@markless/core';

export function App() @{
	let drawerOpen = state(false);
	const roster = computed(async ({ signal }) => {
		const response = await fetch('/api/roster', { signal });
		return await response.json();
	});

	<main>
		@try {
			<div class="toolbar">
				<button type="button" data-drawer-toggle onClick={() => drawerOpen = !drawerOpen}>Crews</button>
				@if (drawerOpen) {
					<div class="drawer" data-drawer>
						@for (const crew of roster.crews; key crew.callsign) {
							<button class="drawer-item">{crew.callsign}</button>
						}
					</div>
				}
			</div>
		} @pending {
			<p class="pending">Loading</p>
		} @catch {
			<p class="broken">Broken</p>
		}
	</main>
}
`;

async function planFixture(filename: string, source: string) {
	const semanticGraph = await buildSemanticGraph({ filename, source });
	const stateLowering = lowerStateAccess({ semanticGraph });
	const payloadArena = planPayloadArena({ semanticGraph, stateLowering });
	const symbolResolver = planSymbolResolver({ semanticGraph, payloadArena, stateLowering });
	const plan = planPublicRender({
		source: { filename, source },
		semanticGraph,
		payloadArena,
		symbolResolver,
	});
	return {
		semanticGraph,
		payloadArena,
		symbolResolver,
		renderData: createRenderData({ semanticGraph, symbolResolver }),
		plan,
	};
}

test('protocol view nests the arm-scoped flip record under the boundary in an arm-local anchor space', async () => {
	const { payloadArena, symbolResolver, renderData, plan } = await planFixture(
		'src/DrawerMenu.tsrx',
		menuShapedSource,
	);
	const view = createProtocolViewPayload({
		payloadArena,
		symbolResolver,
		renderData,
		publicRenderPlan: plan,
	});

	// Page-level: no branch records, no extra anchor pairs (census unchanged).
	expect(view.branches ?? []).toEqual([]);
	const boundary = view.asyncBoundaries[0];
	expect(boundary?.startAnchor.index).toBe(0);
	expect(boundary?.endAnchor.index).toBe(1);

	const tryArm = boundary?.armRecords?.[0];
	expect(tryArm?.branches).toEqual([
		expect.objectContaining({
			id: 'branch-site:0',
			symbolId: expect.stringMatching(/^symbol:\d+$/),
			testReads: [expect.objectContaining({ graphNodeId: 'state:drawerOpen', path: [] })],
			declaredEmptyArms: [1],
			startAnchor: { strategy: 'arm-branch-comment', index: 0 },
			endAnchor: { strategy: 'arm-branch-comment', index: 1 },
		}),
	]);
	// Hosts inside the flip range are branch-owned: they leave the boundary's
	// planned locator/event sets (the branch record re-registers them per flip).
	const drawerHostIds = tryArm?.locators.map((locator) => locator.tagName) ?? [];
	expect(drawerHostIds).toEqual(['div', 'button']);
});

test('the arm-scoped flip module rebuilds the range from parts + repeat rows, no component execution', async () => {
	const result = await compileTsrxModule({
		filename: 'src/DrawerMenu.tsrx',
		source: menuShapedSource,
		symbols: [],
	});
	const boundary = result.protocolView.asyncBoundaries[0];
	const record = boundary?.armRecords?.[0]?.branches?.[0];
	expect(record?.symbolId).toBeDefined();

	const module = result.symbolModules.modules.find(
		(candidate) => candidate.symbolId === record?.symbolId,
	);
	expect(module?.kind).toBe('branch-update');
	// Rows rebuild from a live graph read of the collection; the module never
	// imports or executes a component.
	expect(module?.source).toContain('marklessBranchRows');
	expect(module?.source).not.toContain('import ');

	// Production SSR carries the nested branch as a renderData slot. The
	// renderer owns its anchors directly; emitted code contains no HTML census.
	expect(result.publicRenderModule.renderDataModuleSource).toContain(
		'"kind":"branch","branchSiteId":"branch-site:0"',
	);
	expect(result.publicRenderModule.ssrModuleSource).not.toContain('marklessSsrHostLocators');
});

test('an @if containing a component flips its own range from a render AND says so in author words', async () => {
	const childSource = `export function Panel({ label }) @{ <em class="panel">{label}</em> }`;
	const child = await compileTsrxModule({
		filename: 'src/Panel.tsrx',
		source: childSource,
		symbols: [],
	});
	const result = await compileTsrxModule({
		filename: 'src/EscalatedDetails.tsrx',
		source: `
import { computed, state } from '@markless/core';
import { Panel } from './Panel.tsrx';

export function App() @{
	let detailsOpen = state(false);
	const report = computed(async ({ signal }) => {
		const response = await fetch('/api/report', { signal });
		return await response.json();
	});

	<main>
		@try {
			<div class="stack">
				<button type="button" data-details-toggle onClick={() => detailsOpen = !detailsOpen}>Details</button>
				@if (detailsOpen) {
					<Panel label={report.title} />
				}
			</div>
		} @pending {
			<p class="pending">Loading</p>
		} @catch {
			<p class="broken">Broken</p>
		}
	</main>
}
`,
		symbols: [],
		importedModuleInterfaces: { './Panel.tsrx': child.moduleGraphInterface },
	});

	// D2: escalation is never silent — and D4: the message speaks the author's
	// words, never arm/tier/anchor/boundary vocabulary.
	expect(
		result.publicRenderPlan.diagnostics.some(
			(candidate) => candidate.code === 'MARKLESS_TRY_BLOCK_TOGGLE_RERENDER',
		),
	).toBe(false);
	const diagnostic = result.symbolModules.diagnostics.find(
		(candidate) => candidate.code === 'MARKLESS_BRANCH_ARM_RENDERS_IN_BROWSER',
	);
	expect(diagnostic?.severity).toBe('warning');
	expect(diagnostic?.message).toContain('by running <Panel>');
	for (const banned of ['arm', 'tier', 'anchor', 'boundary'])
		expect(diagnostic?.message.toLowerCase()).not.toMatch(new RegExp(`\\b${banned}\\b`));

	// The toggle replaces only the @if's own range inside the @try content.
	const record = result.protocolView.asyncBoundaries[0]?.armRecords?.[0]?.branches?.[0];
	expect(record).toEqual(
		expect.objectContaining({
			id: 'branch-site:0',
			testReads: [expect.objectContaining({ graphNodeId: 'state:detailsOpen' })],
			startAnchor: { strategy: 'arm-branch-comment', index: 0 },
			endAnchor: { strategy: 'arm-branch-comment', index: 1 },
		}),
	);
	expect(result.symbolModules.armEscalationCandidates).toEqual([
		{ branchSiteId: 'branch-site:0', symbolId: record?.symbolId },
	]);
});

// U-K: at page level there is no @try to escalate to, so a component inside an
// @if either rebuilds from compiled markup or the build refuses. What it must
// never do is ship a record naming a flip module the build never wrote.
const pageLevelComponentSource = `
import { state } from '@markless/core';

function Badge() @{
	<em class="badge">Armed</em>
}

export function App() @{
	let armed = state(false);

	<main>
		<button type="button" onClick={() => armed = !armed}>Arm</button>
		@if (armed) { <Badge /> }
	</main>
}
`;

test('a page-level @if that shows a markup-only component rebuilds it without running it', async () => {
	const result = await compileTsrxModule({
		filename: 'src/PageBadge.tsrx',
		source: pageLevelComponentSource,
		symbols: [],
	});
	const record = result.protocolView.branches?.[0];
	expect(record?.symbolId).toBeDefined();

	const module = result.symbolModules.modules.find(
		(candidate) => candidate.symbolId === record?.symbolId,
	);
	expect(module?.kind).toBe('branch-update');
	expect(module?.source).toContain('badge');
	expect(module?.source).toContain('Armed</em>');
	expect(module?.source).not.toContain('import ');
	expect(result.symbolModules.diagnostics).toEqual([]);
});

// T054: a component whose markup is this module's render data is rebuilt from
// that render data, so the flip no longer refuses it. The child's own hosts
// leave the page-absolute streams and ride the arm's records instead.
test('a page-level @if rebuilds a component whose markup the module already carries', async () => {
	const result = await compileTsrxModule({
		filename: 'src/LiftedPanel.tsrx',
		source: `
import { state } from '@markless/core';

function Panel({ label }) @{
	<em class="panel">{label}</em>
}

export function App() @{
	let armed = state(false);

	<main>
		<button type="button" onClick={() => armed = !armed}>Arm</button>
		@if (armed) { <Panel label="ready" /> }
	</main>
}
`,
		symbols: [],
	});
	expect(result.symbolModules.diagnostics).toEqual([]);
	const record = result.protocolView.branches?.[0];
	const module = result.symbolModules.modules.find(
		(candidate) => candidate.symbolId === record?.symbolId,
	);
	expect(module?.kind).toBe('branch-update');
	// The caller's constant prop is substituted into the child's own statics.
	expect(module?.source).toContain('<em class=\\"panel\\">ready</em>');
	// The child's element is addressed inside the arm, never on the page.
	const armHostPaths = record?.armRecords?.[0]?.domUpdates.map((update) => update.hostPath);
	expect(armHostPaths).toEqual([[0]]);
	expect(result.protocolView.locators.map((locator) => locator.tagName)).not.toContain('em');
});

// T056: the child comes from another file, so its markup is not in this module's
// render data at all. Its own module publishes that markup on its interface, and
// the flip rebuilds the arm from it with the caller's props substituted in.
test('a page-level @if rebuilds a component imported from another file', async () => {
	const child = await compileTsrxModule({
		filename: 'src/Panel.tsrx',
		source: `export function Panel({ label }) @{ <em class="panel">{label}</em> }`,
		symbols: [],
	});
	const result = await compileTsrxModule({
		filename: 'src/ImportedPanel.tsrx',
		source: `
import { state } from '@markless/core';
import { Panel } from './Panel.tsrx';

export function App() @{
	let armed = state(false);

	<main>
		<button type="button" onClick={() => armed = !armed}>Arm</button>
		@if (armed) { <Panel label="ready" /> }
	</main>
}
`,
		symbols: [],
		importedModuleInterfaces: { './Panel.tsrx': child.moduleGraphInterface },
	});
	expect(result.symbolModules.diagnostics).toEqual([]);
	const record = result.protocolView.branches?.[0];
	const module = result.symbolModules.modules.find(
		(candidate) => candidate.symbolId === record?.symbolId,
	);
	expect(module?.kind).toBe('branch-update');
	// The imported child's own statics, with the caller's prop substituted in.
	expect(module?.source).toContain('<em class=\\"panel\\">ready</em>');
	// The child never runs: the flip module imports nothing.
	expect(module?.source).not.toContain('import ');
	// The child's host ids are its module's, so this module addresses none of them.
	expect(record?.armRecords?.[0]?.domUpdates).toEqual([]);
});

test('a page-level @if rebuilds an imported component given a local constant, and same-file one too', async () => {
	const child = await compileTsrxModule({
		filename: 'src/Mark.tsrx',
		source: `export function Mark({ path }) @{ <span class="mark">{path}</span> }`,
		symbols: [],
	});
	const result = await compileTsrxModule({
		filename: 'src/ConstantMark.tsrx',
		source: `
import { state } from '@markless/core';
import { Mark } from './Mark.tsrx';

function Tag({ word }) @{ <b class="tag">{word}</b> }

export function App() @{
	const route = '/docs';
	const word = 'hi';
	let hidden = state(false);

	<main>
		<button type="button" onClick={() => hidden = !hidden}>Hide</button>
		@if (!hidden) { <div><Mark path={route} /><Tag word={word} /></div> }
	</main>
}
`,
		symbols: [],
		importedModuleInterfaces: { './Mark.tsrx': child.moduleGraphInterface },
	});
	expect(result.symbolModules.diagnostics).toEqual([]);
	expect(result.symbolModules.armEscalationCandidates ?? []).toEqual([]);
	const record = result.protocolView.branches?.[0];
	const module = result.symbolModules.modules.find(
		(candidate) => candidate.symbolId === record?.symbolId,
	);
	expect(module?.kind).toBe('branch-update');
	expect(module?.source).toContain('<span class=\\"mark\\">/docs</span>');
	expect(module?.source).toContain('<b class=\\"tag\\">hi</b>');
});

// The refresh records of an imported child belong to ITS module, and this one
// cannot address them, so the markup is not rebuilt: the arm runs the child in
// the browser when the page can be re-rendered, and is refused otherwise.
test('a page-level @if runs an imported component showing a value that changes, and refuses it where the page cannot re-render', async () => {
	const child = await compileTsrxModule({
		filename: 'src/Panel.tsrx',
		source: `export function Panel({ label }) @{ <em class="panel">{label}</em> }`,
		symbols: [],
	});
	const page = `
import { state } from '@markless/core';
import { Panel } from './Panel.tsrx';

export function App() @{
	let armed = state(false);
	let label = state('ready');

	<main>
		<button type="button" onClick={() => armed = !armed}>Arm</button>
		@if (armed) { <Panel label={label} /> }
	</main>
}
`;
	const compile = (source: string) =>
		compileTsrxModule({
			filename: 'src/LivePanel.tsrx',
			source,
			symbols: [],
			importedModuleInterfaces: { './Panel.tsrx': child.moduleGraphInterface },
		});
	expect(refusalOf(await compile(page))).toBeUndefined();
	expect(refusalOf(await compile(page + UNLINKED_RENDER))?.message).toContain(
		'<Panel> shows a value that changes after it is shown',
	);
});

// A component that has to run has no arm material to publish, so the arm runs
// it in the browser, and is refused where the page cannot be re-rendered.
test('a page-level @if whose imported component has to run refuses where the page cannot re-render', async () => {
	const child = await compileTsrxModule({
		filename: 'src/Counter.tsrx',
		source: `
import { state } from '@markless/core';

export function Counter({ label }) @{
	let hits = state(0);
	<em class="panel" onClick={() => hits = hits + 1}>{label}{hits}</em>
}
`,
		symbols: [],
	});
	expect(child.moduleGraphInterface.render.components[0]?.armMaterial).toBeUndefined();
	const compileWith = (unlinked: string) => compileTsrxModule({
		filename: 'src/ImportedCounter.tsrx',
		source:
			`
import { state } from '@markless/core';
import { Counter } from './Counter.tsrx';

export function App() @{
	let armed = state(false);

	<main>
		<button type="button" onClick={() => armed = !armed}>Arm</button>
		@if (armed) { <Counter label="ready" /> }
	</main>
}
` + unlinked,
		symbols: [],
		importedModuleInterfaces: { './Counter.tsrx': child.moduleGraphInterface },
	});
	expect(refusalOf(await compileWith(''))).toBeUndefined();
	const result = await compileWith(UNLINKED_RENDER);
	expect(refusalOf(result)?.message).toContain('<Counter> has to run to produce its content');
});

test('a page-level @if whose component has to run refuses where the page cannot re-render, in author words', async () => {
	const compileWith = (unlinked: string) => compileTsrxModule({
		filename: 'src/PagePanel.tsrx',
		source:
			`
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
` + unlinked,
		symbols: [],
	});
	expect(refusalOf(await compileWith(''))).toBeUndefined();
	const result = await compileWith(UNLINKED_RENDER);
	const record = result.protocolView.branches?.[0];
	const diagnostic = result.symbolModules.diagnostics.find(
		(candidate) => candidate.code === 'MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED',
	);
	expect(diagnostic?.severity).toBe('error');
	// The refusal names the value that kept the flip out, not just the shape.
	expect(diagnostic?.message).toBe(
		'this @if (armed) cannot be rebuilt when armed changes because <Panel> keeps a `hits` of its own that only running it works out.',
	);
	expect(diagnostic?.symbolId).toBe(record?.symbolId);
	// D4: the message names the author's @if, test, and component — never a
	// compiler word ("armed" below is the author's own state name).
	for (const banned of ['tier', 'anchor', 'boundary', 'symbol'])
		expect(diagnostic?.message.toLowerCase()).not.toContain(banned);

	// The build refuses; it does not ship a record pointing at a module nobody wrote.
	expect(
		result.symbolModules.modules.some((candidate) => candidate.symbolId === record?.symbolId),
	).toBe(false);
});

test('a prop-decided @if with the same content warns instead of blocking the build', async () => {
	const result = await compileTsrxModule({
		filename: 'src/PropPanel.tsrx',
		source: `
import { state } from '@markless/core';

function Panel({ label }) @{
	let hits = state(0);
	<em class="panel" onClick={() => hits = hits + 1}>{label}{hits}</em>
}

export function Frame({ info }) @{
	<div>
		@if (info) { <Panel label={info.label} /> } @else { <em class="none">none</em> }
	</div>
}
`,
		symbols: [],
	});
	const diagnostic = result.symbolModules.diagnostics.find(
		(candidate) => candidate.code === 'MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED',
	);
	// The caller decides whether `info` ever changes, so a caller that passes a
	// fixed value ships correctly; blocking every such file would be a false red.
	expect(diagnostic?.severity).toBe('warning');
});

// T057 wall 3: a function the caller hands the child is not markup — it wires
// the child's records. The capture pass mints the bound symbol for that edge
// whether or not the arm is open, so the flip rebuilds the child and the
// rewired event still carries the caller's capture.
test('a page-level @if rebuilds a component handed a function prop, capture intact', async () => {
	const result = await compileTsrxModule({
		filename: 'src/HandlerPanel.tsrx',
		source: `
import { state } from '@markless/core';

function Panel({ label, onPick }) @{
	<em class="panel" onClick={() => onPick()}>{label}</em>
}

export function App() @{
	let armed = state(false);
	let picks = state(0);

	<main>
		<button type="button" onClick={() => armed = !armed}>Arm</button>
		<output>{picks}</output>
		@if (armed) { <Panel label="ready" onPick={() => picks = picks + 1} /> }
	</main>
}
`,
		symbols: [],
	});
	expect(result.symbolModules.diagnostics).toEqual([]);
	const record = result.protocolView.branches?.[0];
	const module = result.symbolModules.modules.find(
		(candidate) => candidate.symbolId === record?.symbolId,
	);
	expect(module?.kind).toBe('branch-update');
	expect(module?.source).toContain('<em class=\\"panel\\">ready</em>');

	// The child's wired element rides the arm's own records, and its click
	// symbol is the edge-bound one, so the caller's capture travels with it.
	const armEvents = record?.armRecords?.[0]?.events;
	expect(armEvents).toHaveLength(1);
	expect(armEvents?.[0]?.hostPath).toEqual([0]);
	expect(armEvents?.[0]?.eventName).toBe('click');
	const boundSymbolId = armEvents?.[0]?.symbolIds[0];
	expect(boundSymbolId).toMatch(/^bound:/);
	const boundRow = result.boundSymbolResolver.rows.find((row) => row.id === boundSymbolId);
	expect(boundRow?.captureSlots[0]?.route.kind).toBe('callback-route');
	// The child's element left the page-absolute locator stream with its markup.
	expect(result.protocolView.locators.map((locator) => locator.tagName)).not.toContain('em');
});

// The function itself is not something markup can print, so a child that tries
// to SHOW it keeps refusing: the lift is about wiring, not about rendering.
test('a page-level @if still refuses a component that shows the function it was handed', async () => {
	const result = await compileTsrxModule({
		filename: 'src/ShownHandler.tsrx',
		source: `
import { state } from '@markless/core';

function Panel({ onPick }) @{
	<em class="panel">{onPick}</em>
}

export function App() @{
	let armed = state(false);
	let picks = state(0);

	<main>
		<button type="button" onClick={() => armed = !armed}>Arm</button>
		<output>{picks}</output>
		@if (armed) { <Panel onPick={() => picks = picks + 1} /> }
	</main>
}
`,
		symbols: [],
	});
	const diagnostic = result.symbolModules.diagnostics[0];
	expect(diagnostic?.code).toBe('MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED');
	expect(diagnostic?.severity).toBe('error');
	expect(diagnostic?.message).toContain(
		'a value it shows comes from a prop the flip cannot recompute',
	);
	// No record pointing at a flip module the build refused to write.
	expect(
		result.symbolModules.modules.some(
			(candidate) => candidate.symbolId === result.protocolView.branches?.[0]?.symbolId,
		),
	).toBe(false);
});

// T057 wall 2 is NOT lifted, and the reason is the NAME the value reaches the
// page under: a rendered child's cell is composed as `c0:state:hits`, while an
// arm the parent rebuilds addresses the plain `state:hits`. A closed arm has no
// value to read and an open one reads a node the child never wrote, so the arm
// runs the child in the browser, and where the page cannot be re-rendered the
// refusal stays fail-closed and names the value that blocked it.
test('a page-level @if whose component brings state of its own refuses where the page cannot re-render', async () => {
	const compileWith = (unlinked: string) => compileTsrxModule({
		filename: 'src/OwnStatePanel.tsrx',
		source:
			`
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
` + unlinked,
		symbols: [],
	});
	expect(refusalOf(await compileWith(''))).toBeUndefined();
	const result = await compileWith(UNLINKED_RENDER);
	expect(refusalOf(result)?.message).toContain(
		'<Panel> keeps a `hits` of its own that only running it works out',
	);
	// No record pointing at a flip module the build refused to write.
	expect(
		result.symbolModules.modules.some(
			(candidate) => candidate.symbolId === result.protocolView.branches?.[0]?.symbolId,
		),
	).toBe(false);
});


test('an @if decided by props alone that cannot rebuild names its component and props for the build to check callers', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Panel.tsrx',
		source: `
import { state, computed } from '@markless/core';

function Counter() @{
	let count = state(0);
	<button type="button" onClick={() => count++}>{count}</button>
}

export function Panel({ open, mode }) @{
	const shown = computed(() => open && mode !== 'off');
	<section>
		@if (shown) {
			<Counter />
		}
	</section>
}
`,
		symbols: [],
	});
	const decided = result.symbolModules.propDecidedBranches ?? [];
	expect(decided.map(({ componentName, props }) => ({ componentName, props }))).toEqual([
		{ componentName: 'Panel', props: ['open', 'mode'] },
	]);
	expect(decided[0]?.diagnostic).toEqual(
		expect.objectContaining({ code: 'MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED', severity: 'warning' }),
	);
});

// The build refuses any caller that can change a prop-decided @if, so its flip, which ships no code, never runs.
test.each([
	{
		name: 'computed over two props',
		component: 'Panel',
		props: ['open', 'mode'],
		source: `
import { state, computed } from '@markless/core';

function Counter() @{
	let count = state(0);
	<button type="button" onClick={() => count++}>{count}</button>
}

export function Panel({ open, mode }) @{
	const shown = computed(() => open && mode !== 'off');
	<section>
		@if (shown) {
			<Counter />
		}
	</section>
}
`,
	},
	{
		name: 'one prop, both arms stateful',
		component: 'Toggle',
		props: ['inBar'],
		source: `
import { state } from '@markless/core';

function Tally({ label }) @{
	let taps = state(0);
	<em onClick={() => taps++}>{label}{taps}</em>
}

export default function Toggle({ inBar }) @{
	<div>
		@if (inBar) {
			<Tally label="bar" />
		} @else {
			<Tally label="page" />
		}
	</div>
}
`,
	},
])(
	'a prop-decided @if names no flip symbol in its demand map: $name',
	async ({ source, component, props }) => {
		const result = await compileTsrxModule({
			filename: 'src/Decided.tsrx',
			source,
			symbols: [],
		});
		const decided = result.symbolModules.propDecidedBranches ?? [];
		expect(decided.map((branch) => branch.componentName)).toEqual([component]);
		const flip = decided[0]!.symbolId;
		expect(result.symbolModules.modules.some((module) => module.symbolId === flip)).toBe(false);
		for (const map of Object.values(result.runtimeDemandMaps)) {
			const branch = map.payloadRecords.find((record) => record.kind === 'branch');
			expect(branch?.symbolIds).toEqual([]);
		}
		const reach = result.moduleGraphInterface.render.components.find(
			(candidate) => candidate.componentName === component,
		)?.firstUseReach;
		for (const prop of props) {
			const propReach = reach?.props.find((candidate) => candidate.name === prop)?.reach;
			expect(propReach, prop).toBeTypeOf('object');
			expect(
				(propReach as { readonly symbolIds: ReadonlyArray<string> }).symbolIds,
			).not.toContain(flip);
		}
		const mount = reach?.mount;
		expect(mount).toBeTypeOf('object');
		expect((mount as { readonly symbolIds: ReadonlyArray<string> }).symbolIds).not.toContain(flip);
	},
);
