import { expect, test } from 'vitest';
import type { SemanticMarkupSlot } from '../src/artifacts.ts';
import { compileTsrxModule } from '../src/index.ts';
import { createNativeViewPayload, NATIVE_FACT_COLLECTORS } from '../src/native.ts';
import { buildSemanticGraph } from '../src/passes/semantic-graph/index.ts';

async function chunks(markup: string) {
	const result = await compileTsrxModule({
		filename: 'src/Order.tsui',
		source: `
import { state } from '@markless/core';

export default function Order() @{
	let size = state('m');
	const sizes = state([{ id: 's', label: 'Small' }, { id: 'm', label: 'Medium' }]);
	const names = state(['Red', 'Blue']);

	<main>${markup}</main>
}
`,
		symbols: [],
	});
	return result.semanticGraph.markup.chunks;
}

const template = async (markup: string) =>
	(await chunks(markup)).find((chunk) => chunk.kind === 'template')!;
const row = async (markup: string) =>
	(await chunks(markup)).find((chunk) => chunk.kind === 'repeat-row')!;
const selected = (chunk: { readonly slots: ReadonlyArray<SemanticMarkupSlot> }) =>
	chunk.slots.flatMap((slot) =>
		slot.kind === 'attribute' && slot.selectedOption
			? [slot.name, slot.residue.kind === 'authored-expression' ? slot.residue.source : slot.residue]
			: [],
	);

test('each static option of a bound select is marked selected when the select value names it', async () => {
	const chunk = await template(
		'<select value={size}><option value="s">Small</option><optgroup label="Big"><option value="m">Medium</option></optgroup></select>',
	);
	expect(chunk.statics.join('|')).toBe(
		'<main><select|><option value="s"|>Small</option><optgroup label="Big"><option value="m"|>Medium</option></optgroup></select></main>',
	);
	expect(selected(chunk)).toEqual([
		'selected',
		'String((size))===String("s")',
		'selected',
		'String((size))===String("m")',
	]);
});

test('an option without a value attribute is named by its text, whitespace collapsed', async () => {
	const chunk = await template(
		'<select value={size}><option>  Extra\n\t large </option><option label="L" /></select>',
	);
	expect(selected(chunk)).toEqual([
		'selected',
		'String((size))===String("Extra large")',
		'selected',
		'String((size))===String("")',
	]);
});

test('options from a @for are named by the row value or the row text', async () => {
	const byValue = await row(
		'<select value={size}>@for (const option of sizes; key option.id) {<option value={option.id}>{option.label}</option>}</select>',
	);
	expect(selected(byValue)).toEqual(['selected', 'String((size))===String((option.id))']);
	const byText = await row(
		'<select value={size}>@for (const name of names; key name) {<option>{name}</option>}</select>',
	);
	expect(selected(byText)).toEqual(['selected', 'String((size))===String((name))']);
});

test('a literal select value marks its option in the statics', async () => {
	const chunk = await template(
		'<select value="b"><option value="a">A</option><option value="b">B</option></select>',
	);
	expect(chunk.statics.join('|')).toBe(
		'<main><select value="b"><option value="a">A</option><option value="b" selected="">B</option></select></main>',
	);
	expect(chunk.slots).toEqual([]);
});

test('an option the author marked, or outside a valued select, is left as written', async () => {
	const authored = await template(
		'<select value={size}><option value="s" selected>Small</option></select>',
	);
	expect(selected(authored)).toEqual([]);
	const unvalued = await template('<select><option value="s">Small</option></select>');
	expect(unvalued.slots).toEqual([]);
});

test('a literal select value with options from a @for compares each row value to it', async () => {
	const chunk = await row(
		'<select value="m">@for (const option of sizes; key option.id) {<option value={option.id}>{option.label}</option>}</select>',
	);
	expect(selected(chunk)).toEqual(['selected', 'String("m")===String((option.id))']);
});

const phone = async (markup: string) => {
	const source = `import { state } from '@markless/core';
export function Page() @{
	let size = state('m');
	const sizes = state(['s', 'm']);
	<main>${markup}</main>
}
`;
	return createNativeViewPayload(
		await buildSemanticGraph({ filename: 'src/App.tsui', source, nativeFacts: NATIVE_FACT_COLLECTORS }),
		{ readSource: (file) => (file === 'src/App.tsui' ? source : undefined) },
	);
};

test('a phone build chooses a row option by the literal select value it compares as text', async () => {
	const { payload, diagnostics } = await phone(
		'<select value="m">@for (const s of sizes; key s) {<option value={s}>{s}</option>}</select>',
	);
	expect(diagnostics).toEqual([]);
	expect(payload!.nodes.find((node) => node.kind === 'element' && node.element === 'option')).toMatchObject({
		bindings: [
			{ attribute: 'value', value: { item: 'repeat:0' } },
			{
				property: 'selected',
				value: {
					binary: '===',
					left: { template: ['', { literal: 'm' }] },
					right: { template: ['', { item: 'repeat:0' }] },
				},
			},
		],
	});
});

test("a phone build follows a bound select value through each option's selected, as the web's select.value chooses one", async () => {
	const { payload, diagnostics } = await phone(
		'<select value={size}><option value="s">Small</option><option value="m">Medium</option></select>',
	);
	expect(diagnostics).toEqual([]);
	const select = payload!.nodes.find((node) => node.kind === 'element' && node.element === 'select')!;
	expect('bindings' in select ? select.bindings : undefined).toBeUndefined();
	const options = payload!.nodes.filter((node) => node.kind === 'element' && node.element === 'option');
	expect(options.map((option) => 'bindings' in option && option.bindings?.map((binding) => 'property' in binding && binding.property))).toEqual([
		['selected'],
		['selected'],
	]);
});

test('options in a list inside the select\'s own row are named by that row, unless both call their item the same', async () => {
	const nested = (item: string) =>
		chunks(
			`<ul>@for (const row of sizes; key row.id) {<li><select value={row.label}>@for (const ${item} of names; key ${item}) {<option value={${item}}>{${item}}</option>}</select></li>}</ul>`,
		);
	const marks = async (item: string) =>
		(await nested(item)).filter((chunk) => chunk.kind === 'repeat-row').flatMap(selected);
	expect(await marks('name')).toEqual(['selected', 'String((row.label))===String((name))']);
	expect(await marks('row')).toEqual([]);
});

const pageUpdates = async (body: string) => {
	const result = await compileTsrxModule({
		filename: 'src/Order.tsui',
		source: `
import { state } from '@markless/core';

export default function Order() @{
	let open = state(false);
	let size = state('m');
	const names = state(['Red', 'Blue']);

	<main><button onClick={() => (open = !open)}>Open</button>@if (open) { ${body} }</main>
}
`,
		symbols: [],
	});
	expect(result.symbolModules.diagnostics).toEqual([]);
	return result.symbolModules.modules.map((module) => module.source).join('\n');
};

test('an @if that opens writes the mark on the options, and only a page with such a select loads what does', async () => {
	const fixed = await pageUpdates('<select value={size}><option value="s">Small</option></select>');
	expect(fixed).toContain('{ "selected": [{ "read": { "graphNodeId": "state:size", "path": [] } }, { "literal": "s" }] }');
	const listed = await pageUpdates(
		'<select value={size}>@for (const name of names; key name) { <option value={name}>{name}</option> }</select>',
	);
	expect(listed).toContain('{ "selected": [{ "read": { "graphNodeId": "state:size", "path": [] } }, { "itemPath": [] }] }');
	expect(await pageUpdates('<select><option value="s">Small</option></select>')).not.toContain('elected');
});

const placed = (chunk: { readonly slots: ReadonlyArray<SemanticMarkupSlot> }) =>
	chunk.slots.flatMap((slot) => ('selectValue' in slot && slot.selectValue ? [slot.selectValue] : []));
const optionValues = (chunk: { readonly slots: ReadonlyArray<SemanticMarkupSlot> }) =>
	chunk.slots.flatMap((slot) => (slot.kind === 'attribute' && slot.optionValue ? [slot.optionValue] : []));
const size = { kind: 'graph-read', graphNodeId: 'state:size', path: [] };

test('an option written outside a select has a slot for its mark, one in a select or a datalist does not', async () => {
	const given = (await chunks('<Menu><option value="s">Small</option><option>{size}</option></Menu>')).find(
		({ kind }) => kind === 'component-projection',
	)!;
	expect(optionValues(given)).toEqual([[{ literal: 's' }], [size]]);
	for (const tag of ['select', 'datalist'])
		expect(
			optionValues(await template(`<${tag}><option value="s">Small</option><option>{size}</option></${tag}>`)),
		).toEqual([]);
});

test('a component in a select is told its value, one beside it is not', async () => {
	const chunk = await template('<Beside /><select value={size}><Choice /></select><select><Choice /></select>');
	expect(placed(chunk)).toEqual([size]);
	expect(placed(await template('<select value="m"><Choice /></select>'))).toEqual([{ literal: 'm' }]);
});

test('children are drawn where a component puts them only when that is one select and they are read nowhere else', async () => {
	const drawnInPlace = async (body: string) => {
		const { semanticGraph } = await compileTsrxModule({
			filename: 'src/Menu.tsui',
			source: `
function Pick({ children, value }) @{
	<div>${body}</div>
}
function Outer({ children }) @{
	<p><Pick value="s">{children}</Pick></p>
}
export default function Page() @{
	<main><Outer><option>s</option></Outer></main>
}
`,
			symbols: [],
		});
		return semanticGraph.markup.chunks.flatMap(({ slots }) =>
			slots.flatMap((slot) => (slot.kind === 'child-component' && slot.drawnInPlace ? [slot.childComponentName] : [])),
		);
	};
	const select = '<select value={value}>{children}</select>';
	expect(await drawnInPlace(select)).toEqual(['Pick', 'Outer']);
	expect(await drawnInPlace(`@if (children) { <b>some</b> } ${select}`)).toEqual(['Pick', 'Outer']);
	expect(await drawnInPlace(`@if (value) { ${select} } @else { <select multiple>{children}</select> }`)).toEqual(['Pick', 'Outer']);
	expect(await drawnInPlace(`${select}${select}`)).toEqual([]);
	expect(await drawnInPlace(`<b title={children}>x</b>${select}`)).toEqual([]);
	expect(await drawnInPlace('<select>{children}</select>')).toEqual([]);
	expect(await drawnInPlace('<ul>{children}</ul>')).toEqual([]);
});
