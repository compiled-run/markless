// `as`, `satisfies`, `!` and parentheses around a value written in markup change nothing as the page runs, so the
// page compiles to exactly what the bare value gives. The bare value is padded with spaces to the same length, which
// keeps every offset, and with it every id and span, the same on both sides.
import { expect, test } from 'vitest';
import { compileTsrxForTypeService, compileTsrxModule } from '../src/index.ts';

const page = (markup: string) => `import { state } from '@markless/core';
import { Card } from './Card.tsui';
function Layout({ children }) @{
	<section>{children}</section>
}
function Badge(props: { readonly label: unknown }) @{
	<i>{props.label}</i>
}
export default function Page() @{
	let count = state(0);
	let on = state(false);
	let user = state({ name: 'x' });
	let rows = state([{ id: 1, text: 'a' }]);
	<main>
		<button onClick={() => { count++; on = !on; user.name = 'y'; rows = [...rows, { id: 2, text: 'b' }]; }}>+</button>
		${markup}
	</main>
}
`;

const PLACES: ReadonlyArray<readonly [place: string, before: string, value: string, after: string]> = [
	['text in a component', '<Layout>{', 'count', '}</Layout>'],
	['text in an imported component', '<Card>{', 'count', '}</Card>'],
	['text beside text in a component', '<Layout>n: {', 'count', '}</Layout>'],
	['text beside an element in a component', '<Layout><b>x</b>{', 'count', '}</Layout>'],
	['text beside an element in an imported component', '<Card><b>x</b>{', 'count', '}</Card>'],
	['text beside an @if in a component', '<Layout>@if (on) {<i>y</i>} {', 'user.name', '}</Layout>'],
	['text in an element', '<p>{', 'count', '}</p>'],
	['text beside an element', '<p><b>x</b> {', 'user.name', '}</p>'],
	['text in a fragment', '<>{', 'count', '}</>'],
	['a chosen text', '<p>{', "on ? 'a' : 'b'", '}</p>'],
	['an attribute', '<p title={', 'user.name', '}>x</p>'],
	['a boolean attribute', '<button disabled={', 'on', '}>x</button>'],
	['a field value', '<input value={', 'user.name', '} />'],
	['a style', '<p style={', "{ color: on ? 'red' : 'blue' }", '}>x</p>'],
	['a handler', '<button onClick={', '() => { count++; }', '}>x</button>'],
	['a prop', '<Badge label={', 'count', '} />'],
	['a prop of an imported component', '<Card label={', 'user.name', '} />'],
	['a worked out prop', '<Badge label={', 'count + 1', '} />'],
	['a constant prop', '<Badge label={', '3', '} />'],
	['a spread', '<p {...', "{ title: 'x' }", '}>x</p>'],
	['an @if', '@if (', 'on', ') {<i>y</i>} @else {<i>n</i>}'],
	['a comparing @if', '@if (', 'count > 1', ') {<i>y</i>}'],
	['an @else if', '@if (on) {<i>y</i>} @else if (', 'count > 1', ') {<i>n</i>}'],
	['an @switch', '@switch (', 'count', ') { @case 1: {<i>1</i>} @default: {<i>n</i>} }'],
	['a list', '<ul>@for (const row of ', 'rows', '; key row.id) {<li>{row.text}</li>}</ul>'],
	['a list with an @empty', '<ul>@for (const row of ', 'rows', '; key row.id) {<li>{row.text}</li>} @empty {<Badge label="x" />}</ul>'],
	['a filtered list', '<ul>@for (const row of ', 'rows.filter((row) => row.id > count)', '; key row.id) {<li>{row.text}</li>}</ul>'],
	['a list key', '<ul>@for (const row of rows; key ', 'row.id', ') {<li>{row.text}</li>}</ul>'],
	['text in a row', '<ul>@for (const row of rows; key row.id) {<li>{', 'row.text', '}</li>}</ul>'],
	['text in a component in a row', '<ul>@for (const row of rows; key row.id) {<li><Layout>{', 'row.text', '}</Layout></li>}</ul>'],
];

const WRAPPERS: ReadonlyArray<readonly [before: string, after: string]> = [
	['(', ') as any'],
	['(', ') satisfies unknown'],
	['(', ')!'],
	['(', ')'],
	['((', ')! as unknown as any)'],
];

async function compiled(source: string) {
	const { allowScan: _source, ...result } = await compileTsrxModule({ filename: 'src/Page.tsui', source, symbols: [] });
	const text = JSON.stringify(result, (_key, value: unknown) => (value instanceof Map ? [...value] : value));
	return { diagnostics: result.semanticGraph.diagnostics, text };
}

test.each(PLACES)('%s means the same with a type or parentheses around it', async (_place, before, value, after) => {
	for (const [open, close] of WRAPPERS) {
		const bare = ' '.repeat(open.length) + value + ' '.repeat(close.length);
		const plain = await compiled(page(before + bare + after));
		const typed = await compiled(page(before + open + value + close + after));
		expect(plain.diagnostics).toEqual([]);
		expect(typed.diagnostics, `${open}${value}${close}`).toEqual([]);
		expect(typed.text, `${open}${value}${close}`).toBe(plain.text);
	}
});

test('two values joined by a comma keep the parentheses that make them one', async () => {
	const { diagnostics } = await compiled(page('<Badge label={(on, count) as number} />'));
	expect(diagnostics).toEqual([]);
	const { publicRenderModule, semanticGraph } = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source: page('<Badge label={(on, count) as number} />'),
		symbols: [],
	});
	expect(JSON.stringify(publicRenderModule)).toMatch(/\(on, count\)/);
	expect(semanticGraph.componentEdges[0]!.props[0]).toMatchObject({ kind: 'graph-reference' });
});

test('the type checker still sees the type', () => {
	const { code } = compileTsrxForTypeService(page('<Layout>{count as number}</Layout>'), 'src/Page.tsui');
	expect(code).toContain('count as number');
});
