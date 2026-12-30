import { expect, test } from 'vitest';
import {
	buildSemanticGraph,
	compileTsrxModule,
	createProtocolViewPayload,
	createRenderData,
	linkBarrelComponents,
	lowerStateAccess,
	moduleLinkResolutionKey,
	planPayloadArena,
	planSymbolResolver,
} from '../src/index.ts';
import type { ModuleGraphInterfaceArtifact } from '../src/artifacts.ts';

/**
 * What the payload says about a row whose whole content is a component.
 *
 * Such a row has a graph, not a template: one component instance per rendered
 * row. Markup could never finish it, so the record names the row by identity -
 * the edge to run and the component that owns it - and the client rebuilds the
 * row by running the same one-edge render the server ran.
 */
async function viewOf(source: string) {
	const semanticGraph = await buildSemanticGraph({ filename: 'src/App.tsui', source });
	const stateLowering = lowerStateAccess({ semanticGraph });
	const payloadArena = planPayloadArena({ semanticGraph, stateLowering });
	const symbolResolver = planSymbolResolver({ semanticGraph, payloadArena });
	return createProtocolViewPayload({
		payloadArena,
		symbolResolver,
		semanticGraph,
		renderData: createRenderData({ semanticGraph, symbolResolver }),
		publicRenderPlan: {
			asyncBoundaryGates: [],
			branchReactivityGates: [],
			keyedRepeats: [],
		} as never,
	});
}

/**
 * The same view, for a row whose component lives in another file.
 *
 * The child module compiles first and publishes its module-graph interface; the
 * owner then compiles against it, exactly as a real build orders the two. The
 * interface is what the owner's mint decision reads, so a test that omits it is
 * pinning the unlinked case, not the cross-module one.
 */
async function viewOfImportedRow(childSource: string, ownerSource: string) {
	const child = await buildSemanticGraph({ filename: 'src/row.tsui', source: childSource });
	const importedModuleInterfaces = { './row.tsui': child.moduleGraphInterface };
	return viewFrom(
		await buildSemanticGraph({
			filename: 'src/App.tsui',
			source: ownerSource,
			importedModuleInterfaces,
		}),
		importedModuleInterfaces,
	);
}

function viewFrom(
	semanticGraph: Awaited<ReturnType<typeof buildSemanticGraph>>,
	importedModuleInterfaces: Record<string, ModuleGraphInterfaceArtifact>,
) {
	const stateLowering = lowerStateAccess({ semanticGraph });
	const payloadArena = planPayloadArena({ semanticGraph, stateLowering });
	const symbolResolver = planSymbolResolver({ semanticGraph, payloadArena });
	return createProtocolViewPayload({
		payloadArena,
		symbolResolver,
		semanticGraph,
		source: { importedModuleInterfaces },
		renderData: createRenderData({ semanticGraph, symbolResolver }),
		publicRenderPlan: {
			asyncBoundaryGates: [],
			branchReactivityGates: [],
			keyedRepeats: [],
		} as never,
	});
}

const importingApp = `import { state } from '@markless/core';
import { Row } from './row.tsui';
export function App() @{
	let rows = state([{ id: 'a', label: 'A' }]);
	<ul>@for (const row of rows; key row.id) { <Row item={row} /> }</ul>
}
`;

const sameModuleRow = `import { state } from '@markless/core';
function Row({ item }) @{
	let open = state(false);
	<li onClick={() => open = !open}>{item.label}</li>
}
export function App() @{
	let rows = state([{ id: 'a', label: 'A' }]);
	<ul>@for (const row of rows; key row.id) { <Row item={row} /> }</ul>
}
`;

test('a same-module component row ships the edge, the owning component and the item prop', async () => {
	const view = await viewOf(sameModuleRow);
	const repeat = view.keyedRepeats?.[0];
	expect(repeat).toBeDefined();
	expect(repeat).not.toHaveProperty('rowTemplate');
	expect(repeat?.rowComponent?.componentName).toBe('App');
	expect(repeat?.rowComponent?.itemPropName).toBe('item');
	expect(typeof repeat?.rowComponent?.componentEdgeId).toBe('string');
	// Three identifiers and nothing else: no markup crosses in this field, and no
	// slot path - a row that IS the component has no wrapper to place it in, so
	// its record is byte-identical to what it was before wrappers were minted.
	expect(Object.keys(repeat!.rowComponent!).sort()).toEqual([
		'componentEdgeId',
		'componentName',
		'itemPropName',
	]);
});

// The wrapped shape, which is the checklist idiom: the row element is markup and
// the child is identity, joined by the path of the marker the child replaces.
const wrappedRow = `import { state } from '@markless/core';
function Row({ label }) @{
	<span>{label}</span>
}
export function App() @{
	let rows = state([{ id: 'a', label: 'A' }]);
	<ul>@for (const row of rows; key row.id) { <li data-row={row.id}><Row label={row.label} /></li> }</ul>
}
`;

test('a row element wrapping a component ships the wrapper markup and the child identity', async () => {
	const view = await viewOf(wrappedRow);
	const repeat = view.keyedRepeats?.[0];
	expect(repeat?.rowTemplate?.html).toContain('<li');
	expect(repeat?.rowTemplate?.attributeSlots).toEqual([
		expect.objectContaining({ name: 'data-row', itemPath: ['id'] }),
	]);
	expect(repeat?.rowComponent?.componentName).toBe('App');
	expect(repeat?.rowComponent?.slotPath).toEqual([0, 0]);
});

// A wrapper with no slots of its own is still a wrapper: the markup half carries
// the element and nothing else, and the path still says where the child lands.
test('a bare wrapper element around a component ships markup with no slots', async () => {
	const view = await viewOf(`import { state } from '@markless/core';
function Row({ label }) @{
	<span>{label}</span>
}
export function App() @{
	let rows = state([{ id: 'a', label: 'A' }]);
	<ul>@for (const row of rows; key row.id) { <li><Row label={row.label} /></li> }</ul>
}
`);
	const repeat = view.keyedRepeats?.[0];
	expect(Object.keys(repeat!.rowTemplate!)).toEqual(['html']);
	expect(repeat?.rowComponent?.slotPath).toEqual([0, 0]);
});

// The wrapper is minted from markup, so a wrapper slot markup cannot finish
// refuses the whole row rather than shipping a half of each.
test('a wrapper whose value the owner reads from page state ships both halves', async () => {
	const view = await viewOf(`import { state } from '@markless/core';
function shout(value: string) { return String(value).toUpperCase(); }
function Row({ label }) @{
	<span>{label}</span>
}
export function App() @{
	let rows = state([{ id: 'a', label: 'A' }]);
	let title = state('t');
	<ul>@for (const row of rows; key row.id) { <li data-row={shout(title)}><Row label={row.label} /></li> }</ul>
}
`);
	expect(view.keyedRepeats?.[0]?.rowComponent).toMatchObject({ slotPath: [0, 0] });
	expect(view.keyedRepeats?.[0]?.rowTemplate?.attributeSlots).toEqual([
		expect.objectContaining({ name: 'data-row', source: 'shout(title)' }),
	]);
});

// Two children in one row are placed by rendering the whole row chunk.
test('a row wrapping two components ships its whole row chunk', async () => {
	const view = await viewOf(`import { state } from '@markless/core';
function Row({ label }) @{
	<span>{label}</span>
}
export function App() @{
	let rows = state([{ id: 'a', label: 'A' }]);
	<ul>@for (const row of rows; key row.id) { <li><Row label={row.label} /><Row label={row.id} /></li> }</ul>
}
`);
	expect(view.keyedRepeats?.[0]?.rowComponent).toEqual({ componentName: 'App', rowChunkId: 'repeat:repeat:0:row' });
	expect(view.keyedRepeats?.[0]).not.toHaveProperty('rowTemplate');
});

// The gates are the row's, not the wrapper's: a child whose module published no
// interface here leaves its construct census unknowable, and unknowable refuses.
test('a wrapper around an unlinked cross-module component ships neither half', async () => {
	const view = await viewOf(`import { state } from '@markless/core';
import { Row } from './row.tsui';
export function App() @{
	let rows = state([{ id: 'a', label: 'A' }]);
	<ul>@for (const row of rows; key row.id) { <li data-row={row.id}><Row label={row.label} /></li> }</ul>
}
`);
	expect(view.keyedRepeats?.[0]).not.toHaveProperty('rowComponent');
	expect(view.keyedRepeats?.[0]).not.toHaveProperty('rowTemplate');
});

test('a wrapper around a branching component ships both halves', async () => {
	const view = await viewOf(`import { state } from '@markless/core';
function Row({ label }) @{
	let open = state(false);
	<span onClick={() => open = !open}>@if (open) { <b>{label}</b> }</span>
}
export function App() @{
	let rows = state([{ id: 'a', label: 'A' }]);
	<ul>@for (const row of rows; key row.id) { <li data-row={row.id}><Row label={row.label} /></li> }</ul>
}
`);
	expect(view.keyedRepeats?.[0]?.rowTemplate?.html).toContain('<li');
	expect(view.keyedRepeats?.[0]?.rowComponent?.componentName).toBe('App');
});

test('a wrapper around a component that opens a boundary ships both halves', async () => {
	const view = await viewOf(`import { computed, state } from '@markless/core';
function Row({ label }) @{
	const details = computed(async () => ({ label }));
	<span>@try { <b>{details.label}</b> } @catch { <i>failed</i> }</span>
}
export function App() @{
	let rows = state([{ id: 'a', label: 'A' }]);
	<ul>@for (const row of rows; key row.id) { <li data-row={row.id}><Row label={row.label} /></li> }</ul>
}
`);
	expect(view.keyedRepeats?.[0]?.rowComponent?.componentName).toBe('App');
	expect(view.keyedRepeats?.[0]?.rowTemplate?.html).toContain('<li');
});

// Projected elements take their row's segment, so a projecting row rebuilds like any other.
test('a wrapper around a projecting component ships both halves', async () => {
	const view = await viewOf(`import { state } from '@markless/core';
function Row({ children }) @{
	<span>{children}</span>
}
export function App() @{
	let rows = state([{ id: 'a', label: 'A' }]);
	<ul>@for (const row of rows; key row.id) { <li data-row={row.id}><Row><b>{row.label}</b></Row></li> }</ul>
}
`);
	expect(view.keyedRepeats?.[0]?.rowComponent?.componentName).toBe('App');
	expect(view.keyedRepeats?.[0]?.rowTemplate?.html).toContain('<li');
});

// Pay-per-use inside the field: a row whose props are all derived carries no
// item prop name, because no single prop IS the row's item.
test('a row that passes no bare item carries no item prop name', async () => {
	const view = await viewOf(`import { state } from '@markless/core';
function Row({ label }) @{
	let open = state(false);
	<li onClick={() => open = !open}>{label}</li>
}
export function App() @{
	let rows = state([{ id: 'a', label: 'A' }]);
	<ul>@for (const row of rows; key row.id) { <Row label={row.label} /> }</ul>
}
`);
	expect(view.keyedRepeats?.[0]?.rowComponent).not.toHaveProperty('itemPropName');
});

// Pay-per-use, and the byte-equality half of it: a row that is markup emits no
// rowComponent at all, so its record is what it was before this existed.
test('a markup row carries no component identity', async () => {
	const view = await viewOf(`import { state } from '@markless/core';
export function App() @{
	let rows = state([{ id: 'a' }]);
	<ul>@for (const row of rows; key row.id) { <li>{row.id}</li> }</ul>
}
`);
	expect(view.keyedRepeats?.[0]).toHaveProperty('rowTemplate');
	expect(view.keyedRepeats?.[0]).not.toHaveProperty('rowComponent');
});

// Fail closed on the unknowable: with no interface for the child's module, this
// compile cannot tell whether the child branches, and a guess would mint a row
// that indexes into another row's anchors at click time.
test('a component row whose module published no interface ships no identity', async () => {
	const view = await viewOf(importingApp);
	expect(view.keyedRepeats?.[0]).not.toHaveProperty('rowComponent');
});

test('a component row projecting elements ships its identity', async () => {
	const view = await viewOf(`import { state } from '@markless/core';
function Row({ children }) @{
	let open = state(false);
	<li onClick={() => open = !open}>{children}</li>
}
export function App() @{
	let rows = state([{ id: 'a', label: 'A' }]);
	<ul>@for (const row of rows; key row.id) { <Row><b>{row.label}</b></Row> }</ul>
}
`);
	expect(view.keyedRepeats?.[0]?.rowComponent?.componentName).toBe('App');
});

// Fail closed where nothing keeps a projected value current: it reads page state
// through a call no record follows, and the row's own rebuild never re-reads it.
test.each([
	['through a function is followed', 'shout(tone)', true],
	['no record can name ships no identity', 'shout(tone) + drawn', false],
])('a component row projecting a page read %s', async (_, text, ships) => {
	const view = await viewOf(`import { state } from '@markless/core';
function shout(value) { return String(value).toUpperCase(); }
function Row({ children }) @{
	let open = state(false);
	<li onClick={() => open = !open}>{children}</li>
}
export function App() @{
	let rows = state([{ id: 'a', label: 'A' }]);
	const tone = state('calm');
	let drawn;
	drawn = 1;
	<ul>@for (const row of rows; key row.id) { <Row>{${text}}</Row> }</ul>
}
`);
	expect('rowComponent' in view.keyedRepeats![0]!).toBe(ships);
});

// The transport rides the record, so it is gated by everything the record is
// gated by: a repeat whose rows cannot be placed from either end ships nothing.
test('a repeat that ships no record ships no component identity either', async () => {
	const view = await viewOf(`import { state } from '@markless/core';
function Row({ item }) @{
	let open = state(false);
	<li onClick={() => open = !open}>{item.label}</li>
}
export function App() @{
	let rows = state([{ id: 'a', label: 'A' }]);
	let show = state(true);
	<ul>@if (show) { <li>header</li> }@for (const row of rows; key row.id) { <Row item={row} /> }@if (show) { <li>footer</li> }</ul>
}
`);
	expect(view.keyedRepeats ?? []).toHaveLength(0);
});

// A branch inside the row component anchors on a comment pair the minted row
// counts in its own fragment, the way it already counts its own elements, so the
// identity still ships. A boundary anchors the same way.
const branchingRow = `import { state } from '@markless/core';
function Row({ item }) @{
	let open = state(false);
	<li onClick={() => open = !open}>@if (open) { <b>{item.label}</b> }</li>
}
export function App() @{
	let rows = state([{ id: 'a', label: 'A' }]);
	<ul>@for (const row of rows; key row.id) { <Row item={row} /> }</ul>
}
`;

test('a row component whose body branches still ships its identity', async () => {
	const view = await viewOf(branchingRow);
	expect(view.keyedRepeats?.[0]?.rowComponent?.componentName).toBe('App');
});

// The twin: same row, same component, no branch in the body - the field ships
// either way, so the branch clause withholds nothing on its own.
test('the plain twin of a branching row component still ships its identity', async () => {
	const view = await viewOf(sameModuleRow);
	expect(view.keyedRepeats?.[0]?.rowComponent?.componentName).toBe('App');
});

test('a row component whose body switches still ships its identity', async () => {
	const view = await viewOf(`import { state } from '@markless/core';
function Row({ item }) @{
	<li>@switch (item.kind) { @case 'a': { <b>a</b> } @default: { <i>b</i> } }</li>
}
export function App() @{
	let rows = state([{ id: 'a', kind: 'a' }]);
	<ul>@for (const row of rows; key row.id) { <Row item={row} /> }</ul>
}
`);
	expect(view.keyedRepeats?.[0]?.rowComponent?.componentName).toBe('App');
});

// A minted row registers the boundaries its component renders, wherever they sit in it.
test('a row component whose branch arm opens a boundary ships its identity', async () => {
	const view = await viewOf(`import { computed, state } from '@markless/core';
function Row({ item }) @{
	let open = state(false);
	const details = computed(async () => ({ title: item.id }));
	<li onClick={() => open = !open}>@if (open) { @try { <b>{details.title}</b> } @catch { <i>failed</i> } }</li>
}
export function App() @{
	let rows = state([{ id: 'a', label: 'A' }]);
	<ul>@for (const row of rows; key row.id) { <Row item={row} /> }</ul>
}
`);
	expect(view.keyedRepeats?.[0]?.rowComponent?.componentName).toBe('App');
});

test('a row component whose body opens a boundary ships its identity', async () => {
	const view = await viewOf(`import { computed, state } from '@markless/core';
function Row({ item }) @{
	const details = computed(async () => ({ title: item.id }));
	<li>@try { <b>{details.title}</b> } @catch { <i>failed</i> }</li>
}
export function App() @{
	let rows = state([{ id: 'a' }]);
	<ul>@for (const row of rows; key row.id) { <Row item={row} /> }</ul>
}
`);
	expect(view.keyedRepeats?.[0]?.rowComponent?.componentName).toBe('App');
});

// Position keying leaves a row with no data identity to resume against, so the
// record never ships - and neither does the component identity riding it.
test('an index-keyed component repeat ships no record', async () => {
	const view = await viewOf(`import { state } from '@markless/core';
function Row({ item }) @{
	let open = state(false);
	<li onClick={() => open = !open}>{item.label}</li>
}
export function App() @{
	let rows = state([{ id: 'a', label: 'A' }]);
	<ul>@for (const row of rows; key i) { <Row item={row} /> }</ul>
}
`);
	expect(view.keyedRepeats ?? []).toHaveLength(0);
});

/**
 * A row whose component lives in another file mints on the same terms as a
 * local one.
 *
 * Nothing about the mint is same-module: the record names the OWNER component
 * and the edge inside it, and the row render walks that owner's import chain to
 * reach the child. What the owner's compile cannot see is the child's markup, so
 * the one question it must still answer - does the child branch or open a
 * boundary - is answered off the interface the child's module published.
 */
const plainImportedRow = `export function Row({ item }) @{
	<li>{item.label}</li>
}
`;

test('an imported component row ships the edge and the owning component', async () => {
	const view = await viewOfImportedRow(plainImportedRow, importingApp);
	const repeat = view.keyedRepeats?.[0];
	expect(repeat).not.toHaveProperty('rowTemplate');
	// The owner, not the child: the row render looks the child up through this
	// component's own edge, which is what carries the import.
	expect(repeat?.rowComponent?.componentName).toBe('App');
	expect(repeat?.rowComponent?.itemPropName).toBe('item');
	expect(typeof repeat?.rowComponent?.componentEdgeId).toBe('string');
	expect(Object.keys(repeat!.rowComponent!).sort()).toEqual([
		'componentEdgeId',
		'componentName',
		'itemPropName',
	]);
});

test('an imported component inside a row wrapper ships both halves', async () => {
	const view = await viewOfImportedRow(
		`export function Row({ label }) @{
	<span>{label}</span>
}
`,
		`import { state } from '@markless/core';
import { Row } from './row.tsui';
export function App() @{
	let rows = state([{ id: 'a', label: 'A' }]);
	<ul>@for (const row of rows; key row.id) { <li data-row={row.id}><Row label={row.label} /></li> }</ul>
}
`,
	);
	const repeat = view.keyedRepeats?.[0];
	expect(repeat?.rowTemplate?.html).toContain('<li');
	expect(repeat?.rowComponent?.componentName).toBe('App');
	expect(repeat?.rowComponent?.slotPath).toEqual([0, 0]);
});

// Both arms render one element, so the interface's element count agrees on a
// number - the separate clause that wants a known count is satisfied here, and
// the branch answer is what this case is actually measuring.
const branchingImportedRow = `export function Row({ item }) @{
	<li>@if (item.on) { <b>{item.label}</b> } @else { <i>{item.label}</i> }</li>
}
`;

test('an imported component whose body branches still ships its identity', async () => {
	const child = await buildSemanticGraph({
		filename: 'src/row.tsui',
		source: branchingImportedRow,
	});
	const entry = child.moduleGraphInterface.render.components[0];
	expect(entry?.constructReach).toBe('branches');
	expect(entry?.elementCount).toBe(2);
	expect(entry?.childChunks.map((chunk) => chunk.kind)).toEqual(['branch-arm', 'branch-arm']);

	const view = await viewOfImportedRow(branchingImportedRow, importingApp);
	expect(view.keyedRepeats?.[0]?.rowComponent?.componentName).toBe('App');
});

test('an imported component whose body opens a boundary ships its identity', async () => {
	const boundaryImportedRow = `import { computed } from '@markless/core';
export function Row({ item }) @{
	const details = computed(async () => ({ title: item.id }));
	<li>@try { <b>{details.title}</b> } @catch { <i>failed</i> }</li>
}
`;
	const child = await buildSemanticGraph({
		filename: 'src/row.tsui',
		source: boundaryImportedRow,
	});
	expect(child.moduleGraphInterface.render.components[0]?.constructReach).toBe('boundaries');

	const view = await viewOfImportedRow(boundaryImportedRow, importingApp);
	expect(view.keyedRepeats?.[0]?.rowComponent).toEqual({
		componentEdgeId: 'component-edge:0',
		componentName: 'App',
		itemPropName: 'item',
	});
});

// The browser renders the whole row, so a nested @for counts its own nodes there
// and its rows wire from the row's own records: no known count is needed.
test('an imported component holding a nested @for ships its identity', async () => {
	const nestedRow = `export function Row({ item }) @{
	<li>@for (const tag of item.tags; key tag.id) { <b>{tag.name}</b> }</li>
}
`;
	const child = await buildSemanticGraph({ filename: 'src/row.tsui', source: nestedRow });
	expect(child.moduleGraphInterface.render.components[0]?.constructReach).toBe('repeats');

	const view = await viewOfImportedRow(nestedRow, importingApp);
	expect(view.keyedRepeats?.[0]?.rowComponent).toEqual({
		componentEdgeId: 'component-edge:0',
		componentName: 'App',
		itemPropName: 'item',
	});
});

test('a local component that renders itself in its own @for ships its identity at both levels', async () => {
	const view = await viewOf(`
import { state } from '@markless/core';

function Branch({ twig }) @{
	<details data-twig={twig.key}>
		<summary>{twig.label}</summary>
		@for (const leaf of twig.leaves; key leaf.key) {
			<Branch twig={leaf} />
		}
	</details>
}

export function App() @{
	let twigs = state([{ key: 'root', label: 'Root', leaves: [] }]);

	<aside>
		@for (const twig of twigs; key twig.key) {
			<Branch twig={twig} />
		}
	</aside>
}
`);
	expect(
		view.keyedRepeats?.map((repeat) => [
			repeat.rowComponent?.componentName,
			repeat.rowComponent?.itemPropName,
		]),
	).toEqual([
		['Branch', 'twig'],
		['App', 'twig'],
	]);
});

/**
 * The construct answer is per component, not per module.
 *
 * Each component's interface entry carries whether its OWN reachable tree - its
 * chunks plus every component it renders, across imports - holds a branch or a
 * boundary. A sibling in the same file that branches says nothing about this
 * component, so it no longer refuses this row.
 */
const siblingBranchModule = `export function Row({ item }) @{
	<li>{item.label}</li>
}
export function Other({ item }) @{
	<p>@if (item.on) { <b>x</b> } @else { <i>y</i> }</p>
}
`;

test('a branch in a SIBLING component of the imported module still mints the row', async () => {
	const child = await buildSemanticGraph({
		filename: 'src/row.tsui',
		source: siblingBranchModule,
	});
	const entries = child.moduleGraphInterface.render.components;
	expect(entries.find((entry) => entry.componentName === 'Row')?.constructReach).toBe('free');
	expect(entries.find((entry) => entry.componentName === 'Other')?.constructReach).toBe(
		'branches',
	);

	const view = await viewOfImportedRow(siblingBranchModule, importingApp);
	expect(view.keyedRepeats?.[0]?.rowComponent?.componentName).toBe('App');
});

// The answer is transitive: the row's own body is plain markup, and the boundary
// it refuses on is two files down, reached through the child's own import.
test("a boundary in the imported child's OWN imported child still mints the row", async () => {
	const leaf = await buildSemanticGraph({
		filename: 'src/leaf.tsui',
		source: `import { computed } from '@markless/core';
export function Leaf({ label }) @{
	const shown = computed(async () => label);
	<b>@try { <i>{shown}</i> } @catch { <s>none</s> }</b>
}
`,
	});
	expect(leaf.moduleGraphInterface.render.components[0]?.constructReach).toBe('boundaries');

	const middleSource = `import { Leaf } from './leaf.tsui';
export function Row({ item }) @{
	<li><Leaf label={item.label} /></li>
}
`;
	const middle = await buildSemanticGraph({
		filename: 'src/row.tsui',
		source: middleSource,
		importedModuleInterfaces: { './leaf.tsui': leaf.moduleGraphInterface },
	});
	expect(middle.moduleGraphInterface.render.components[0]?.constructReach).toBe('boundaries');

	const semanticGraph = await buildSemanticGraph({
		filename: 'src/App.tsui',
		source: importingApp,
		importedModuleInterfaces: { './row.tsui': middle.moduleGraphInterface },
	});
	const view = viewFrom(semanticGraph, { './row.tsui': middle.moduleGraphInterface });
	expect(view.keyedRepeats?.[0]?.rowComponent?.componentName).toBe('App');
});

// The branch twin of the case above: the same two-import chain carries
// 'branches' up, and the row still mints on it.
test("a branch in the imported child's OWN imported child still mints the row", async () => {
	const leaf = await buildSemanticGraph({
		filename: 'src/leaf.tsui',
		source: `export function Leaf({ label }) @{
	<b>@if (label) { <i>{label}</i> } @else { <s>none</s> }</b>
}
`,
	});
	expect(leaf.moduleGraphInterface.render.components[0]?.constructReach).toBe('branches');

	const middle = await buildSemanticGraph({
		filename: 'src/row.tsui',
		source: `import { Leaf } from './leaf.tsui';
export function Row({ item }) @{
	<li><Leaf label={item.label} /></li>
}
`,
		importedModuleInterfaces: { './leaf.tsui': leaf.moduleGraphInterface },
	});
	expect(middle.moduleGraphInterface.render.components[0]?.constructReach).toBe('branches');
});

// The twin of the case above with the branch taken out of the leaf: the same
// chain of two imports answers 'free', so the construct question composes across
// modules rather than absorbing. The row still refuses here, on the separate
// clause that wants a known element count - an imported child's elements are not
// counted across the import.
test('a construct-free chain of imported children answers free', async () => {
	const leaf = await buildSemanticGraph({
		filename: 'src/leaf.tsui',
		source: `export function Leaf({ label }) @{
	<b>{label}</b>
}
`,
	});
	const middle = await buildSemanticGraph({
		filename: 'src/row.tsui',
		source: `import { Leaf } from './leaf.tsui';
export function Row({ item }) @{
	<li><Leaf label={item.label} /></li>
}
`,
		importedModuleInterfaces: { './leaf.tsui': leaf.moduleGraphInterface },
	});
	const entry = middle.moduleGraphInterface.render.components[0];
	expect(entry?.constructReach).toBe('free');
	expect(entry?.elementCount).toBe('unknown');
});

// A child the compile never linked leaves the middle module unable to answer, so
// its own component answers unknown - and unknown never mints.
test('an unlinked child leaves the importing component unknown, and unknown refuses', async () => {
	const middle = await buildSemanticGraph({
		filename: 'src/row.tsui',
		source: `import { Leaf } from './leaf.tsui';
export function Row({ item }) @{
	<li><Leaf label={item.label} /></li>
}
`,
	});
	expect(middle.moduleGraphInterface.render.components[0]?.constructReach).toBe('unknown');

	const semanticGraph = await buildSemanticGraph({
		filename: 'src/App.tsui',
		source: importingApp,
		importedModuleInterfaces: { './row.tsui': middle.moduleGraphInterface },
	});
	const view = await viewFrom(semanticGraph, { './row.tsui': middle.moduleGraphInterface });
	expect(view.keyedRepeats?.[0]).not.toHaveProperty('rowComponent');
});

// A barrel republishes the declaring module's interface under the specifier the
// importer would write, so the fact has to survive that hop untouched.
test('a barrel re-export carries the construct answer through unchanged', async () => {
	const child = await buildSemanticGraph({
		filename: 'src/row.tsui',
		source: siblingBranchModule,
	});
	const linked = linkBarrelComponents({
		parent: 'src/App.tsui',
		moduleImports: [
			{ source: './parts.ts', kind: 'named' as const, specifier: './parts.ts' } as never,
		],
		resolution: {
			[moduleLinkResolutionKey('./parts.ts', 'src/App.tsui')]: 'src/parts.ts',
			[moduleLinkResolutionKey('./row.tsui', 'src/parts.ts')]: 'src/row.tsui',
		},
		moduleInterface: (filename: string) =>
			filename === 'src/parts.ts'
				? ({
						passId: 'module-graph-interface',
						filename,
						exports: [],
						reexports: [
							{ exportName: 'Row', importedName: 'Row', source: './row.tsui' },
						],
						render: { version: 1, components: [] },
					} as never)
				: filename === 'src/row.tsui'
					? child.moduleGraphInterface
					: null,
		rebase: (target: string) => `./${target.slice('src/'.length)}`,
	} as never);

	const republished = linked.interfaces['./row.tsui'];
	expect(
		republished?.render.components.find((entry) => entry.componentName === 'Row')
			?.constructReach,
	).toBe('free');
	expect(
		republished?.render.components.find((entry) => entry.componentName === 'Other')
			?.constructReach,
	).toBe('branches');
});

// Pay-per-use in the interface: the entry gains no field it has no use for.
// `propSpends` is here because this row prints `item.label` - a property read
// off a prop is a spend, which a module routing a roster count into it needs.
// `propReads` is here for the same read: an importer serving a loaded value
// into `item` sends only `label` of it.
test('the interface entry grows only the fields this component needs', async () => {
	const child = await buildSemanticGraph({
		filename: 'src/row.tsui',
		source: plainImportedRow,
	});
	expect(Object.keys(child.moduleGraphInterface.render.components[0]!).sort()).toEqual([
		'addressSteps',
		'armMaterial',
		'childChunks',
		'componentName',
		'constructReach',
		'elementCount',
		'exportName',
		'inputs',
		'nesting',
		'nestingPlaces',
		'propReads',
		'propSpends',
		'rootChunkId',
	]);
});

// A bare @try IS the row, so the row renders between row comments and moves as everything between them.
test('an imported row component whose top level is a @try ships identity and a ranged row', async () => {
	const bareTry = `import { computed } from '@markless/core';
export function Row({ item }) @{
	const details = computed(async () => ({ title: item.id }));
	@try { <li>{details.title}</li> } @catch { <li>failed</li> }
}
`;
	const child = await buildSemanticGraph({ filename: 'src/row.tsui', source: bareTry });
	expect(child.moduleGraphInterface.render.components[0]?.rootBoundary).toBe(true);
	const view = await viewOfImportedRow(bareTry, importingApp);
	expect(view.keyedRepeats?.[0]?.rowComponent?.componentName).toBe('App');
	expect(view.keyedRepeats?.[0]?.rowRange).toBe(true);
	expect(view.keyedRepeats?.[0]?.rowComponent).not.toHaveProperty('slotPath');
});

test('the same top-level @try inside a row element still mints the row', async () => {
	const bareTry = `import { computed } from '@markless/core';
export function Row({ item }) @{
	const details = computed(async () => ({ title: item.id }));
	@try { <b>{details.title}</b> } @catch { <b>failed</b> }
}
`;
	const wrappingApp = `import { state } from '@markless/core';
import { Row } from './row.tsui';
export function App() @{
	let rows = state([{ id: 'a', label: 'A' }]);
	<ul>@for (const row of rows; key row.id) { <li data-row={row.id}><Row item={row} /></li> }</ul>
}
`;
	const view = await viewOfImportedRow(bareTry, wrappingApp);
	expect(view.keyedRepeats?.[0]?.rowComponent?.componentName).toBe('App');
});

test('a component whose top level renders a child with a top-level @try carries its ranged root up', async () => {
	const leaf = await buildSemanticGraph({
		filename: 'src/leaf.tsui',
		source: `import { computed } from '@markless/core';
export function Leaf({ label }) @{
	const shown = computed(async () => label);
	@try { <li>{shown}</li> } @catch { <li>none</li> }
}
`,
	});
	const middle = await buildSemanticGraph({
		filename: 'src/row.tsui',
		source: `import { Leaf } from './leaf.tsui';
export function Row({ item }) @{
	<Leaf label={item.label} />
}
`,
		importedModuleInterfaces: { './leaf.tsui': leaf.moduleGraphInterface },
	});
	expect(middle.moduleGraphInterface.render.components[0]?.rootBoundary).toBe(true);
	const semanticGraph = await buildSemanticGraph({
		filename: 'src/App.tsui',
		source: importingApp,
		importedModuleInterfaces: { './row.tsui': middle.moduleGraphInterface },
	});
	expect(middle.moduleGraphInterface.render.components[0]?.rangeRoot).toBe(true);
	const view = viewFrom(semanticGraph, { './row.tsui': middle.moduleGraphInterface });
	expect(view.keyedRepeats?.[0]?.rowComponent?.componentName).toBe('App');
	expect(view.keyedRepeats?.[0]?.rowRange).toBe(true);
});

const indexedRow = (prop: string) => `import { state } from '@markless/core';
function Line({ label, at }) @{
	<li>{at}. {label}</li>
}
export function App() @{
	let rows = state(['a']);
	<ul>@for (const row of rows; index n; key row) { <Line label={row} at={${prop}} /> }</ul>
}
`;

test('a component row whose props read the loop index names the index, so a shifted row is built again', async () => {
	expect((await viewOf(indexedRow('n + 1'))).keyedRepeats?.[0]?.indexName).toBe('n');
	expect((await viewOf(indexedRow('n'))).keyedRepeats?.[0]?.indexName).toBe('n');
});

test('a component row whose props do not read the loop index names no index', async () => {
	const repeat = (await viewOf(indexedRow('row.length'))).keyedRepeats?.[0];
	expect(repeat?.rowComponent).toBeDefined();
	expect(repeat).not.toHaveProperty('indexName');
});

test('a callback prop on a component row reads the loop index from the row it is dispatched in', async () => {
	const compiled = await compileTsrxModule({
		filename: 'src/App.tsui',
		source: `import { state } from '@markless/core';
function Pick({ label, onPick }) @{
	<li><button onClick={() => onPick()}>{label}</button></li>
}
export function App() @{
	let rows = state(['a']);
	let picked = state(-1);
	<ul>@for (const row of rows; index n; key row) { <Pick label={row} onPick={() => (picked = n)} /> }</ul>
}
`,
		symbols: [],
	});
	const callback = compiled.symbolModules.modules.find((module) => module.kind === 'callback-prop');
	expect(callback?.source).toContain('context.locals?.n');
	expect(compiled.protocolView.keyedRepeats?.[0]?.indexName).toBe('n');
});
