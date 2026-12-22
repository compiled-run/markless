import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A constant list never gains a row, but a row holding several components still has to follow the page state it shows.

const UNPAINTED = 'MARKLESS_KEYED_REPEAT_ROW_VALUE_UNPAINTED';

async function compile(row: string, list = 'ROWS') {
	const compiled = await compileTsrxModule({
		filename: 'src/Page.tsrx',
		source: `
import { computed, state } from '@markless/core';
const ROWS = [{ id: 'a', t: 'A' }, { id: 'b', t: 'B' }];
function Icon({ name }: { readonly name: string }) @{ <i>{name}</i> }
export function Page() @{
	let mark = state(0);
	const shown = computed(() => ROWS.slice());
	<section>
		<button onClick={() => mark++}>mark</button>
		<ul>@for (const item of ${list}; key item.id) { ${row} }</ul>
	</section>
}
`,
		symbols: [],
	});
	const diagnostics = compiled.publicRenderPlan.diagnostics;
	return {
		record: compiled.protocolView.keyedRepeats?.[0],
		codes: diagnostics.map((entry) => entry.code),
		unpainted: diagnostics.filter((entry) => entry.code === UNPAINTED),
	};
}

const pair = '<Icon name={item.t} /><Icon name={item.id} />';

test.each(['ROWS', 'shown'])(
	'rows of %s ship the markup that patches a page value, and nothing that builds a row',
	async (list) => {
		const { record, codes } = await compile(`<li>${pair}<span>{mark}</span></li>`, list);
		expect(record?.rowTemplate?.textSlots).toEqual([
			{ path: [0, 4, 0], graphNodeId: 'state:mark', graphPath: [] },
		]);
		expect(record).not.toHaveProperty('rowComponent');
		expect(record?.lazy).toBe(true);
		expect(codes).toEqual([]);
	},
);

test('an @if over page state in such a row flips from the row markup', async () => {
	const { record, codes } = await compile(
		`<li>${pair}@if (mark > 0) { <em>on</em> } @else { <em>off</em> }</li>`,
	);
	expect(record?.rowTemplate?.branchSlots?.[0]?.arms.map((arm) => arm.html)).toEqual([
		'<em>on</em>',
		'<em>off</em>',
	]);
	expect(codes).toEqual([]);
});

test('rows that show no page value ship no markup and no warning', async () => {
	const { record, codes } = await compile(`<li>${pair}<span>{item.t}</span></li>`);
	expect(record?.rowTemplate).toBeUndefined();
	expect(codes).toEqual([]);
});

test('a page value beside other text in such a row warns that it keeps the served value', async () => {
	const { record, unpainted } = await compile(`<li>${pair}<span>{mark} so far</span></li>`);
	expect(record?.rowTemplate).toBeUndefined();
	expect(unpainted).toHaveLength(1);
	expect(unpainted[0]).toMatchObject({
		severity: 'warning',
		message: expect.stringContaining('`mark` stands beside something else in the same element'),
		suggestions: [{ message: expect.stringContaining('<span>{mark}</span>') }],
	});
});

test('a page value beside an @if over page state that renders a component is patched from the row markup', async () => {
	const { record, codes } = await compile(
		`<li>${pair}@if (mark > 0) { <Icon name="on" /> }<u>{mark}</u></li>`,
	);
	expect(record?.rowTemplate?.textSlots).toMatchObject([{ graphNodeId: 'state:mark' }]);
	expect(record?.rowTemplate?.branchSlots).toHaveLength(1);
	expect(codes).toEqual([]);
});

test('a page value in a row whose @if arm holds a list beside a component warns too', async () => {
	const { unpainted } = await compile(
		`<li>${pair}@if (mark > 0) { <div><Icon name="on" /><ol>@for (const tag of ROWS; key tag.id) { <li>{tag.t}</li> }</ol></div> }<u>{mark}</u></li>`,
	);
	expect(unpainted.map((entry) => entry.severity)).toEqual(['warning']);
});

test('a row whose @if holds an event does not leave its row code unloaded', async () => {
	const { record } = await compile(
		`<li>${pair}@if (mark >= 0) { <button onClick={() => mark++}>{mark}</button> }</li>`,
	);
	expect(record?.rowTemplate?.branchSlots).toHaveLength(1);
	expect(record).not.toHaveProperty('lazy');
});

test('an @if that no page value reaches ships nothing, unless a live value stands after it', async () => {
	const badge = '@if (item.t) { <b>{item.t}</b> }';
	const before = await compile(`<li data-mark={mark}>${pair}${badge}</li>`);
	expect(before.record?.rowTemplate).not.toHaveProperty('branchSlots');
	expect(before.record?.rowTemplate?.attributeSlots).toHaveLength(1);
	const after = await compile(`<li>${pair}${badge}<u>{mark}</u></li>`);
	expect(after.record?.rowTemplate?.branchSlots).toHaveLength(1);
	expect([...before.codes, ...after.codes]).toEqual([]);
});
