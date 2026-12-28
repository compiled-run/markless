import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

// A component's props are worked out outside the row's own body, so one naming a const of the row carries its definition.

async function valueProp(row: string) {
	const compiled = await compileTsrxModule({
		filename: 'src/Page.tsui',
		symbols: [],
		source: `import { state } from '@markless/core';
function Count({ value }) @{ <b>{String(value)}</b> }
export default function Page() @{
	let unit = state(1);
	let items = state([{ id: 1, size: 7 }]);
	<ul onClick={() => { unit++; items = [...items]; }}>
		@for (const item of items; key item.id) { ${row} }
	</ul>
}`,
	});
	const { source, kind, readsRow, rowRead } = compiled.semanticGraph.componentEdges[0]!.props[0] as {
		readonly source: string;
		readonly kind: string;
		readonly readsRow?: true;
		readonly rowRead?: object;
	};
	return {
		source,
		kind,
		readsRow: readsRow === true || rowRead !== undefined,
		errors: collectTsrxModuleDiagnostics(compiled).filter(
			({ severity }) => severity === 'error',
		),
	};
}

for (const [name, row, source] of [
	['a const', 'const size = item.size; <li><Count value={size} /></li>', 'item.size'],
	[
		'a const used in a sum',
		'const size = item.size; <li><Count value={size + 1} /></li>',
		'(item.size) + 1',
	],
	[
		'a const made from another',
		'const size = item.size; const more = size + 1; <li><Count value={more} /></li>',
		'(item.size) + 1',
	],
	[
		'a const of an @if in the row',
		'<li>@if (item.size) { const more = item.size + 1; <Count value={more} /> }</li>',
		'item.size + 1',
	],
] as const)
	test(`${name} reaches the component as what it is made from, and follows the row's item`, async () => {
		expect(await valueProp(row)).toEqual({
			source,
			kind: 'opaque',
			readsRow: true,
			errors: [],
		});
	});

test('a const over page state alone reaches the component as a value that follows the state', async () => {
	expect(await valueProp('const next = unit + 1; <li><Count value={next} /></li>')).toMatchObject(
		{
			kind: 'graph-reference',
			readsRow: false,
			errors: [],
		},
	);
});

test('a value naming no const of the row is passed as written', async () => {
	expect(await valueProp('<li><Count value={item.size + 1} /></li>')).toMatchObject({
		source: 'item.size + 1',
		kind: 'opaque',
		errors: [],
	});
});
