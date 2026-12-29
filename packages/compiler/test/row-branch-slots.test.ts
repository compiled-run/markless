import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const ROW_MINT_UNSUPPORTED = 'MARKLESS_KEYED_REPEAT_ROW_MINT_UNSUPPORTED';

async function compile(source: string) {
	const result = await compileTsrxModule({ filename: 'src/Page.tsui', source, symbols: [] });
	return {
		repeat: result.protocolView.keyedRepeats?.[0],
		branches: result.protocolView.branches ?? [],
		rowMintCodes: result.publicRenderPlan.diagnostics
			.map((diagnostic) => diagnostic.code)
			.filter((code) => code === ROW_MINT_UNSUPPORTED),
	};
}

// An @if in a row flips per row, so its test, its arms and their events ride the row template.
test('an @if in a row cell over page state and the row item ships as a row branch slot', async () => {
	for (const [list, item, pick, tag] of [
		['rows', 'row', 'editing', 'button'],
		['people', 'person', 'chosen', 'a'],
	] as const) {
		const { repeat, branches, rowMintCodes } = await compile(`
import { state } from '@markless/core';
export default function Page() @{
	let ${pick} = state('');
	let ${list} = state([{ id: 'a', name: 'Ann' }]);
	<table><tbody>
		@for (const ${item} of ${list}; key ${item}.id) {
			<tr><td>{${item}.name}</td><td>
				@if (${pick} === ${item}.id) {
					<${tag} data-save={${item}.id} onClick={() => (${pick} = '')}>Save</${tag}>
				} @else {
					<${tag} data-edit={${item}.id} onClick={() => (${pick} = ${item}.id)}>Edit</${tag}>
				}
			</td></tr>
		}
	</tbody></table>
}`);
		const [branch] = repeat?.rowTemplate?.branchSlots ?? [];
		expect(branch).toMatchObject({
			branchId: 'branch-site:0',
			source: `${pick} === ${item}.id`,
			reads: [{ graphNodeId: `state:${pick}`, path: [] }],
		});
		expect(branch?.arms.map((arm) => arm.attributeSlots)).toEqual([
			[{ path: [0], name: 'data-save', itemPath: ['id'] }],
			[{ path: [0], name: 'data-edit', itemPath: ['id'] }],
		]);
		expect(repeat?.rowEvents.map((event) => [event.hostPath, event.arm])).toEqual([
			[[0], { slot: 0, arm: 0 }],
			[[0], { slot: 0, arm: 1 }],
		]);
		// One page record would name one row's anchors; the row template owns every row's flip.
		expect(branches).toEqual([]);
		expect(rowMintCodes).toEqual([]);
	}
});

test('a row that IS an @if keeps a record whose markup is the branch alone', async () => {
	const { repeat, rowMintCodes } = await compile(`
import { state } from '@markless/core';
export default function Page() @{
	let lines = state([{ code: 1, open: false, label: 'One' }]);
	<ul>
		@for (const line of lines; key line.code) {
			@if (line.open) {
				<li class="open"><b>{line.label}</b></li>
			} @else {
				<li><i>{line.label}</i></li>
			}
		}
	</ul>
}`);
	expect(repeat?.rowTemplate?.html).toBe('<!--markless-slot:0-->');
	expect(repeat?.rowTemplate?.branchSlots?.[0]).toMatchObject({
		path: [0],
		source: 'line.open',
		arms: [
			{ textSlots: [{ path: [0, 0, 0], itemPath: ['label'] }] },
			{ textSlots: [{ path: [0, 0, 0], itemPath: ['label'] }] },
		],
	});
	expect(rowMintCodes).toEqual([]);
});

test('a @switch over the row index and a test over page state alone ship too', async () => {
	const { repeat } = await compile(`
import { state } from '@markless/core';
export default function Page() @{
	let compact = state(false);
	let cards = state([{ key: 'k', size: 'small' }]);
	<ol>
		@for (const card of cards; index at; key card.key) {
			<li>
				@switch (card.size) {
					@case 'small': { <small>{at}</small> }
					@default: { <big>{card.key}</big> }
				}
				@if (compact) { <em>c</em> } @else { <strong>w</strong> }
			</li>
		}
	</ol>
}`);
	const [switched, flag] = repeat?.rowTemplate?.branchSlots ?? [];
	expect(switched).toMatchObject({ armTests: ['small', null], source: 'card.size' });
	expect(flag).toMatchObject({ graphNodeId: 'state:compact', graphPath: [] });
});

test('a keyed list inside a row arm rides the row template and names the arm its parent sits in', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source: `
import { state } from '@markless/core';
export default function Page() @{
	let open = state(false);
	let rows = state([{ id: 'a', tags: ['x'] }]);
	<ul>
		@for (const row of rows; key row.id) {
			<li>@if (open) { <span>none</span> } @else { <ol>@for (const tag of row.tags; key tag) { <li>{tag}</li> }</ol> }</li>
		}
	</ul>
}`,
		symbols: [],
	});
	const [outer, inner] = result.protocolView.keyedRepeats ?? [];
	expect(outer?.rowTemplate?.branchSlots?.[0]?.arms[1]?.html).toBe('<ol><!--markless-slot:0--></ol>');
	expect(inner?.enclosingRow).toEqual({
		repeatId: outer?.id,
		parentHostPath: [0],
		itemPath: ['tags'],
		arm: { slot: 0, arm: 1 },
	});
	expect(
		result.publicRenderPlan.diagnostics.filter((diagnostic) =>
			diagnostic.code.startsWith('MARKLESS_ROW_BRANCH') || diagnostic.code === ROW_MINT_UNSUPPORTED,
		),
	).toEqual([]);
});

test('an arm the row cannot rebuild keeps the served arm and says so', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source: `
import { state } from '@markless/core';
import Chip from './chip.tsui';
export default function Page() @{
	let open = state(false);
	let rows = state([{ id: 'a', tags: ['x'] }]);
	<ul>
		@for (const row of rows; key row.id) {
			<li>@if (open) { <ol><Chip label={row.id} /></ol> } @else { <span>none</span> }</li>
		}
	</ul>
}`,
		symbols: [],
	});
	expect(result.protocolView.keyedRepeats?.[0]?.rowTemplate).toBeUndefined();
	const flips = result.publicRenderPlan.diagnostics.filter(
		(diagnostic) => diagnostic.code === 'MARKLESS_ROW_BRANCH_FLIP_UNSUPPORTED',
	);
	expect(flips.map((diagnostic) => diagnostic.message)).toEqual([
		expect.stringContaining('each row keeps the arm the server rendered for @if (open)'),
	]);
});

test('the record folds in the row-branch module and names the index its handlers read', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source: `
import { state } from '@markless/core';
export default function Page() @{
	let slots = state([{ open: false }]);
	<ul>
		// markless-allow MARKLESS_REPEAT_KEY_IS_INDEX: slots are positions
		@for (const slot of slots; index at; key at) {
			<li>@if (slot.open) { <b>open</b> } @else { <button onClick={() => (slots = slots.map((each, n) => (n === at ? { open: true } : each)))}>open</button> }</li>
		}
	</ul>
}`,
		symbols: [],
	});
	const record = result.runtimeDemandMap.payloadRecords?.find(
		(entry) => entry.recordId === 'keyed-repeat:repeat:0',
	);
	expect(record?.runtimeModuleIds).toContain('web/fns/row-branch-mint');
	expect(result.protocolView.keyedRepeats?.[0]?.indexName).toBe('at');
	const handler = result.symbolModules.modules.find((module) => module.source.includes('state:slots'));
	expect(handler?.source).toContain('context.locals?.at');
});

test('an @if over page state whose arm shows the row item compiles: the row flips it, not a page-level module', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source: `
import { state } from '@markless/core';
export default function Page() @{
	let open = state(true);
	let rows = state([{ id: 1, name: 'ada' }]);
	<ul>
		@for (const row of rows; key row.id) {
			<li>@if (open) { <button>name {row.name}</button> } @else { <em>closed</em> }</li>
		}
	</ul>
}`,
		symbols: [],
	});
	const errors = [...result.symbolModules.diagnostics, ...result.publicRenderPlan.diagnostics].filter(
		(diagnostic) => diagnostic.severity === 'error',
	);
	expect(errors).toEqual([]);
	expect(result.protocolView.keyedRepeats?.[0]?.rowTemplate?.branchSlots?.[0]?.arms[0]).toMatchObject({
		textSlots: [{ itemPath: ['name'] }],
	});
});

test("a value behind an inner list is counted from the end, in the row and in an @if's arm", async () => {
	const { repeat } = await compile(`
import { state } from '@markless/core';
export default function Page() @{
	let orders = state([{ id: 1, count: 1, items: ['tea'] }]);
	<ul onClick={() => { orders[0].count = 2; }}>
		@for (const order of orders; key order.id) {
			<li>@if (order.count > 0) {
				<p><u>{order.count}</u>@for (const item of order.items; key item) { <i>{item}</i> }<s title={order.count}>{order.count}</s></p>
			}@for (const item of order.items; key item) { <i>{item}</i> }<s>{order.count}</s></li>
		}
	</ul>
}`);
	const { textSlots, branchSlots } = repeat!.rowTemplate!;
	expect(textSlots).toEqual([{ path: [0, 2, 0], fromEnd: [1], itemPath: ['count'] }]);
	expect(branchSlots![0]!.arms[0]).toMatchObject({
		textSlots: [
			{ path: [0, 0, 0], itemPath: ['count'] },
			{ path: [0, 2, 0], fromEnd: [1], itemPath: ['count'] },
		],
		attributeSlots: [{ path: [0, 2], fromEnd: [1], name: 'title', itemPath: ['count'] }],
	});
	expect(branchSlots![0]!.arms[0]!.textSlots![0]).not.toHaveProperty('fromEnd');
});

test('a list in a row that no count of elements finds has a comment before its rows, and only then', async () => {
	const list = '@for (const item of order.items; key item) { <i>{item}</i> }';
	const compiled = async (row: string, codes: ReadonlyArray<string> = []) => {
		const result = await compileTsrxModule({
			filename: 'src/Page.tsui',
			source: `import { state } from '@markless/core';
export default function Page() @{
	let orders = state([{ id: 1, late: true, paid: true, items: ['tea'], notes: ['n'] }]);
	<ul onClick={() => { orders[0].late = false; }}>@for (const order of orders; key order.id) { <li>${row}</li> }</ul>
}`,
			symbols: [],
		});
		expect(result.publicRenderPlan.diagnostics.map(({ severity, code }) => `${severity} ${code}`)).toEqual(codes);
		return {
			records: result.protocolView.keyedRepeats?.filter((repeat) => repeat.enclosingRow),
			html: result.renderData.chunks.flatMap(({ statics }) => statics).join(''),
		};
	};
	const recordOf = async (row: string) => (await compiled(row)).records?.at(-1);
	const late = '@if (order.late) { <b>late</b> }',
		paid = '@if (order.paid) { <b>paid</b> }';

	const between = await recordOf(`${late}<u>of</u>${list}${paid}`);
	expect(between).toMatchObject({ rowStartMark: 0 });
	expect(between).not.toHaveProperty('rowStartOffset');
	expect(between).not.toHaveProperty('rowEndOffset');
	expect(await recordOf(`${late}${list}`)).toMatchObject({ rowEndOffset: 0 });
	for (const counted of [`${late}${list}`, `${list}${paid}`]) {
		const { records, html } = await compiled(counted);
		expect(records?.at(-1)).not.toHaveProperty('rowStartMark');
		expect(html).not.toContain('markless:rows');
	}

	const notes = '@for (const note of order.notes; key note) { <em>{note}</em> }';
	expect(await recordOf(`${notes}${list}${paid}`)).toMatchObject({ rowStartMark: 0 });
	const both = await compiled(`${late}${notes}${list}${paid}`);
	expect(both.records?.map((record) => record.rowStartMark)).toEqual([0, 1]);
	expect(both.html.match(/<!--markless:rows-->/g)).toHaveLength(2);

	// Straight in an @if with one more on each side, no comment can be told from its neighbours', and the build says so.
	const inArm = await compiled(`${paid}@if (order.late) { <><b>late</b>${list}</> }${paid}`, [
		'warning MARKLESS_KEYED_REPEAT_ROWS_UNPLACED',
	]);
	expect(inArm.records).toEqual([]);
});
