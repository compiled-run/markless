import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const button = (value: string) =>
	`<button data-on={picked === ${value}} onClick={() => (picked = ${value})}>{${value}}</button>`;

async function compileRows(markup: string) {
	const compiled = await compileTsrxModule({
		filename: 'src/Page.tsui',
		symbols: [],
		source: `import { state } from '@markless/core';
const rows = ['0', '1'];
const columns = ['0', '1', '2'];
export default function Page() @{
	let picked = state('');
	let live = state(['x', 'y']);
	<section><div>${markup}</div><p onClick={() => live.push('z')}>{picked}</p></section>
}`,
	});
	return {
		codes: compiled.publicRenderPlan.diagnostics.map((each) => `${each.severity} ${each.code}`),
		records: (compiled.protocolView.keyedRepeats ?? []).map((each) => ({
			id: each.id,
			ranged: each.rowRange === true,
			parent: each.enclosingRow?.parentHostPath,
		})),
	};
}

test.each([
	['straight in the row', `@for (const b of columns; key b) { ${button('a + b')} }`, []],
	['beside a heading', `<><h3>{a}</h3>@for (const b of columns; key b) { ${button('a + b')} }</>`, []],
	[
		'in an element beside a heading',
		`<><h3>{a}</h3><div>@for (const b of columns; key b) { ${button('a + b')} }</div></>`,
		[1],
	],
])('constant lists nested %s both reach the page', async (_name, row, parent) => {
	const { codes, records } = await compileRows(`@for (const a of rows; key a) { ${row} }`);
	expect(codes).toEqual([]);
	expect(records).toEqual([
		{ id: 'repeat:0', ranged: true, parent: undefined },
		{ id: 'repeat:1', ranged: false, parent },
	]);
});

test.each([
	['a changing list', `@for (const b of live; key b) { ${button('a + b')} }`],
	['a list of lists', `@for (const b of columns; key b) { @for (const c of columns; key c) { ${button('a + b + c')} } }`],
	['rows of two elements', `@for (const b of columns; key b) { <>${button('a + b')}<hr /></> }`],
	['an @if beside the list', `<>@if (a === picked) { <i>on</i> }@for (const b of columns; key b) { ${button('a + b')} }</>`],
])('a constant list whose rows hold %s with buttons stops the build', async (_name, row) => {
	const { codes } = await compileRows(`@for (const a of rows; key a) { ${row} }`);
	expect(codes).toContain('error MARKLESS_KEYED_REPEAT_ROW_NOT_ONE_ELEMENT');
});

test('nested constant lists that only show text ship nothing and say nothing', async () => {
	expect(
		await compileRows('@for (const a of rows; key a) { @for (const b of columns; key b) { <b>{a + b}</b> } }'),
	).toEqual({ codes: [], records: [] });
});

test('page state shown beside a nested constant list is reported', async () => {
	const { codes } = await compileRows(
		`@for (const a of rows; key a) { <><h3 title={picked}>{a}</h3>@for (const b of columns; key b) { ${button('a + b')} }</> }`,
	);
	expect(codes).toContain('warning MARKLESS_KEYED_REPEAT_ROW_VALUE_UNPAINTED');
});
