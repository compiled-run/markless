import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import { KEYED_REPEAT_ROW_MINT_UNSUPPORTED_CODE } from '../src/passes/public-render/diagnostics.ts';

// The refusal that ships the diagnostic and the refusal that withholds the row
// mint are one function, so every warning here has a row that really cannot
// grow, and every silence here has a row the payload really can build.

async function compilePage(body: string) {
	return compileTsrxModule({
		filename: 'src/Rows.tsui',
		source: `import { state } from '@markless/core';

function Cell({ label }) @{
	<span>{label}</span>
}

function Frame({ children }) @{
	<div>{children}</div>
}

// A bare call: the read collector cannot see inside it, so it mints no computed
// and the value exists only where rendering produced it.
function shout(value: string) { return String(value).toUpperCase(); }

export function App() @{
	let rows = state([{ id: 'a', label: 'Alpha', cls: 'plain', on: true }]);
	let chosen = state('a');

	${body}
}
`,
		symbols: [],
	});
}

function rowMintWarnings(compiled: Awaited<ReturnType<typeof compilePage>>) {
	return compiled.publicRenderPlan.diagnostics
		.filter((entry) => entry.code === KEYED_REPEAT_ROW_MINT_UNSUPPORTED_CODE)
		.map((entry) => [entry.severity, entry.message]);
}

function rowRecord(compiled: Awaited<ReturnType<typeof compilePage>>) {
	return compiled.protocolView.keyedRepeats?.[0];
}

// A read outside the item is a graph node the record can name, so it mints.
test('a row reading a cell outside the item mints and stays silent', async () => {
	const compiled = await compilePage(
		`<ul>@for (const row of rows; key row.id) { <li>{chosen}{row.label}</li> }</ul>`,
	);

	expect(rowMintWarnings(compiled)).toEqual([]);
	expect(rowRecord(compiled)?.rowTemplate?.textSlots).toEqual([
		{ path: [0, 0], graphNodeId: 'state:chosen', graphPath: [] },
		{ path: [0, 1], itemPath: ['label'] },
	]);
});

// A value only rendering produces rides as its authored source, answered by the
// page's render-data reader, with the cell outside the row it reads.
test('a row whose value only rendering produces mints from its source and stays silent', async () => {
	const compiled = await compilePage(
		`<ul>@for (const row of rows; key row.id) { <li>{shout(chosen)}{row.label}</li> }</ul>`,
	);

	expect(rowMintWarnings(compiled)).toEqual([]);
	expect(rowRecord(compiled)?.rowTemplate).toMatchObject({
		componentName: 'App',
		textSlots: [
			{ path: [0, 0], source: 'shout(chosen)', reads: [{ graphNodeId: 'state:chosen', path: [] }] },
			{ path: [0, 1], itemPath: ['label'] },
		],
	});
});

// The same cell through a method call mints too, and the silence is the point. The
// page lifts that call into a computed, but a row built in the browser reads its
// slots before that computed has a value, so the row keeps the expression and its read.
test('a row calling a method on that cell mints from the expression and stays silent', async () => {
	const compiled = await compilePage(
		`<ul>@for (const row of rows; key row.id) { <li>{chosen.toUpperCase()}{row.label}</li> }</ul>`,
	);

	expect(rowMintWarnings(compiled)).toEqual([]);
	expect(rowRecord(compiled)?.rowTemplate?.textSlots).toEqual([
		{
			path: [0, 0],
			source: 'chosen.toUpperCase()',
			reads: [{ graphNodeId: 'state:chosen', path: [] }],
		},
		{ path: [0, 1], itemPath: ['label'] },
	]);
});

test('an @if passed as children follows the row item and page state, and only an inner @if over page state warns', async () => {
	const pass = (branch: string) =>
		compilePage(`<ul>@for (const row of rows; key row.id) { <li><Frame>${branch}</Frame></li> }</ul>`);
	const byItem = await pass('@if (row.on) { <em>{row.label}</em> }');
	expect(rowMintWarnings(byItem)).toEqual([]);
	expect(rowRecord(byItem)?.rowComponent).toBeDefined();
	for (const branch of [
		`@if (chosen === 'a') { <em>on</em> }`,
		'@if (row.on) { <em>{chosen}</em> }',
		'@if (row.id === chosen) { <Cell label={row.label} /> }',
	]) {
		const byPage = await pass(branch);
		expect(rowMintWarnings(byPage)).toEqual([]);
		expect(rowRecord(byPage)?.rowComponent?.rowChunkId).toBeDefined();
		// No path counts to it: the browser finds it by its markers wherever <Frame> puts its children.
		expect(rowRecord(byPage)?.rowTemplate?.branchSlots).toEqual([
			expect.objectContaining({ path: [], branchId: 'branch-site:0' }),
		]);
		expect(byPage.protocolView.branches ?? []).toEqual([]);
	}
	const inner = await pass(`@if (row.on) { <em>@if (chosen === 'a') { <b>on</b> }</em> }`);
	expect(rowMintWarnings(inner)).toEqual([['warning', expect.stringContaining('<Frame>')]]);
	expect(rowRecord(inner)?.rowComponent).toBeUndefined();
});

test('the warning for such an @if says first which rows keep the old content, and names the fix', async () => {
	const warn = async (test: string) => {
		const compiled = await compilePage(
			`<ul>@for (const row of rows; key row.id) { <li><Frame>@if (${test}) { <em>@if (chosen) { <b>on</b> }</em> }</Frame></li> }</ul>`,
		);
		const found = compiled.publicRenderPlan.diagnostics.filter(
			(entry) => entry.code === KEYED_REPEAT_ROW_MINT_UNSUPPORTED_CODE,
		);
		expect(found).toHaveLength(1);
		return { message: found[0]!.message, fix: found[0]!.suggestions![0]!.message };
	};
	const byPage = await warn(`chosen === 'a'`);
	expect(byPage.message).toMatch(
		/^When `chosen === 'a'` changes, only the last row of this @for over row changes, and the other rows keep showing the old content of the @if \(chosen === 'a'\) inside <Frame>\. /,
	);
	expect(byPage.message).toContain('silently ignore every new one');
	expect(byPage.fix).toContain('Move the @if into a component of its own');
	const byItem = await warn('row.on');
	expect(byItem.message).toMatch(/^When `row\.on` or a value it shows changes, every row of this @for over row keeps showing the old content /);
});

test("a press among a row component's children reads the row's item from the row it is in", async () => {
	const compiled = await compilePage(
		`<ul>@for (const row of rows; key row.id) { <li><Frame><button type="button" onClick={() => { chosen = row.id; }}>pick</button></Frame></li> }</ul>`,
	);
	const press = compiled.symbolModules.modules.filter((module) => module.source.includes('.id'));
	expect(press).toHaveLength(1);
	expect(press[0]!.source).toContain('locals');
});

// A test over page state flips per row from the row template, so the row can grow too.
test('a row holding an @if over page state mints and stays silent', async () => {
	const compiled = await compilePage(
		`<ul>@for (const row of rows; key row.id) { <li>@if (chosen === 'a') { <em>on</em> } @else { <em>off</em> }</li> }</ul>`,
	);

	expect(rowMintWarnings(compiled)).toEqual([]);
	// The test is page state alone, so the computed the page already minted for it is what each row reads.
	expect(rowRecord(compiled)?.rowTemplate?.branchSlots).toEqual([
		expect.objectContaining({ graphNodeId: 'computed:templateExpression:0', graphPath: [] }),
	]);
	expect(rowRecord(compiled)?.rowComponent).toBeUndefined();
});

test('a row holding an @if over page state with a component in an arm stays silent - the row is drawn from its chunk', async () => {
	const compiled = await compilePage(
		`<ul>@for (const row of rows; key row.id) { <li>@if (chosen === 'a') { <Cell label={row.label} /> } @else { <em>off</em> }</li> }</ul>`,
	);

	expect(rowMintWarnings(compiled)).toEqual([]);
	expect(rowRecord(compiled)?.rowTemplate?.branchSlots?.[0]).toHaveProperty('drawnArms.length', 2);
	expect(rowRecord(compiled)?.rowComponent?.rowChunkId).toBeDefined();
});

// The row decides its own arm from its template, so a new item object patches the row instead of rebuilding it.
test('a row whose @if reads only the row item stays silent - the payload carries the row template', async () => {
	const compiled = await compilePage(
		`<ul>@for (const row of rows; key row.id) { <li>@if (row.on) { <em>on</em> } @else { <em>off</em> }</li> }</ul>`,
	);

	expect(rowMintWarnings(compiled)).toEqual([]);
	expect(rowRecord(compiled)?.rowComponent).toBeUndefined();
	expect(rowRecord(compiled)?.rowTemplate?.branchSlots?.[0]?.arms.map((arm) => arm.html)).toEqual([
		'<em>on</em>',
		'<em>off</em>',
	]);
});

test('a row whose element wraps a component stays silent - both halves ship', async () => {
	const compiled = await compilePage(
		`<ul>@for (const row of rows; key row.id) { <li data-row={row.id}><Cell label={row.label} /></li> }</ul>`,
	);

	expect(rowMintWarnings(compiled)).toEqual([]);
	// The wrapper is markup, the child is identity, and the path joins them: the
	// mint fills the wrapper's own attribute and drops the child on the marker.
	expect(rowRecord(compiled)?.rowTemplate?.attributeSlots).toEqual([
		expect.objectContaining({ name: 'data-row', itemPath: ['id'] }),
	]);
	expect(rowRecord(compiled)?.rowComponent).toEqual(
		expect.objectContaining({ componentName: 'App', slotPath: expect.any(Array) }),
	);
});

// The wrapper is minted from markup, so a wrapper slot markup cannot finish
// still refuses the whole row - the child's identity does not rescue it.
test('a wrapper whose value the owner reads from page state builds around its component', async () => {
	const compiled = await compilePage(
		`<ul>@for (const row of rows; key row.id) { <li data-row={shout(chosen)}><Cell label={row.label} /></li> }</ul>`,
	);

	expect(rowMintWarnings(compiled)).toEqual([]);
	expect(rowRecord(compiled)?.rowComponent).toMatchObject({ slotPath: [0, 0] });
	expect(rowRecord(compiled)?.rowTemplate?.attributeSlots).toEqual([
		expect.objectContaining({ name: 'data-row', source: 'shout(chosen)' }),
	]);
});

// A wrapper holding a construct is refused by the same clause for the same
// reason: its anchors were counted once, for the rows the page served.
test('a wrapper holding an item-only branch beside a component renders its whole row chunk, and draws that arm by itself', async () => {
	const compiled = await compilePage(
		`<ul>@for (const row of rows; key row.id) { <li>@if (row.on) { <em>on</em> }<Cell label={row.label} /></li> }</ul>`,
	);

	expect(rowMintWarnings(compiled)).toEqual([]);
	expect(rowRecord(compiled)?.rowComponent).toEqual({
		componentName: 'App',
		rowChunkId: 'repeat:repeat:0:row',
	});
	expect(rowRecord(compiled)?.rowTemplate?.branchSlots).toEqual([
		expect.objectContaining({
			arms: [{ html: '<em>on</em>' }, { html: '' }],
			drawnArms: [expect.any(String), expect.any(String)],
		}),
	]);
});

test('a wrapper holding a page-state branch beside a component flips that branch in its rendered row', async () => {
	const compiled = await compilePage(
		`<ul>@for (const row of rows; key row.id) { <li>@if (chosen === 'a') { <em>on</em> }<Cell label={row.label} /></li> }</ul>`,
	);

	expect(rowMintWarnings(compiled)).toEqual([]);
	expect(rowRecord(compiled)?.rowComponent?.rowChunkId).toBeDefined();
	expect(rowRecord(compiled)?.rowTemplate?.branchSlots).toEqual([
		expect.objectContaining({ arms: [{ html: '<em>on</em>' }, { html: '' }] }),
	]);
});

test('a page-state branch whose arm renders a component beside a nested list warns, naming the branch', async () => {
	const compiled = await compilePage(
		`<ul>@for (const row of rows; key row.id) { <li>@if (chosen === 'a') { <div><Cell label={row.label} />@for (const other of rows; key other.id) { <i>{other.label}</i> }</div> }</li> }</ul>`,
	);

	expect(rowMintWarnings(compiled)).toEqual([
		['warning', expect.stringContaining('This @for row holds @if')],
	]);
	expect(rowRecord(compiled)?.rowComponent).toBeUndefined();
	expect(rowRecord(compiled)?.rowTemplate).toBeUndefined();
});

test('a row that IS a same-module component stays silent - the payload names the component', async () => {
	const compiled = await compilePage(
		`<ul>@for (const row of rows; key row.id) { <Cell label={row.label} /> }</ul>`,
	);

	expect(rowMintWarnings(compiled)).toEqual([]);
	expect(rowRecord(compiled)?.rowComponent).toEqual(
		expect.objectContaining({ componentName: 'App' }),
	);
});

test('a row with an attribute read off the item stays silent - the row template fills it', async () => {
	const compiled = await compilePage(
		`<ul>@for (const row of rows; key row.id) { <li class={row.cls}>{row.label}</li> }</ul>`,
	);

	expect(rowMintWarnings(compiled)).toEqual([]);
	expect(rowRecord(compiled)?.rowTemplate?.attributeSlots).toEqual([
		expect.objectContaining({ name: 'class', itemPath: ['cls'] }),
	]);
});

test('a plain text row stays silent - the row template fills it', async () => {
	const compiled = await compilePage(
		`<ul>@for (const row of rows; key row.id) { <li>{row.label}</li> }</ul>`,
	);

	expect(rowMintWarnings(compiled)).toEqual([]);
	expect(rowRecord(compiled)?.rowTemplate?.textSlots).toEqual([
		expect.objectContaining({ itemPath: ['label'] }),
	]);
});

test('a row of two components mints its whole row chunk and stays silent', async () => {
	const compiled = await compilePage(
		`<ul>@for (const row of rows; key row.id) { <li><Cell label={row.label} /><Cell label={row.id} /></li> }</ul>`,
	);

	expect(rowMintWarnings(compiled)).toEqual([]);
	expect(rowRecord(compiled)?.rowComponent).toEqual({ componentName: 'App', rowChunkId: 'repeat:repeat:0:row' });
});

// Unlinked, the second child's markup is unknown, so the clause names that child rather than the first.
test('a row whose component from another module was not compiled names that component', async () => {
	const compiled = await compileTsrxModule({
		filename: 'src/Rows.tsui',
		source: `import { state } from '@markless/core';
import { Far } from './far.tsui';
function Cell({ label }) @{
	<span>{label}</span>
}
export function App() @{
	let rows = state([{ id: 'a', label: 'Alpha' }]);
	<ul>@for (const row of rows; key row.id) { <li><Cell label={row.id} /><Far label={row.label} /></li> }</ul>
}
`,
		symbols: [],
	});

	expect(rowMintWarnings(compiled)).toEqual([
		['warning', expect.stringContaining('This @for row renders <Far>, and what <Far> renders could not be seen from here')],
	]);
});
