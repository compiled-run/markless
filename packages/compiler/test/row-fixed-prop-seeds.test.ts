import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// The server keeps a prop a new row shows in the child's own prop cell; composing the child
// takes it out again where the caller passes live state.

const compile = (list: string, page = '') =>
	compileTsrxModule({
		filename: 'src/Page.tsui',
		source: `import { computed, state } from '@markless/core';
const word = 'module';
const shout = (text) => text.toUpperCase();
${list}
export default function Page() @{
	let items = state([{ id: 'a', name: 'Ann' }]);
	<main>${page}<button onClick={() => { items = [...items, { id: 'b', name: 'Bob' }]; }}>more</button></main>
}`,
		symbols: [],
	});

const seeds = async (list: string) => {
	const source = (await compile(list)).publicRenderModule.ssrModuleSource;
	return JSON.parse(/marklessSsrProps, (?:marklessSsrStaticRowCells\()?(\[\{"graphNodeId":"prop:props".*?\}\])[,)]/.exec(source)?.[1] ?? 'null');
};

test('a prop shown beside the item is kept for new rows', async () => {
	expect(
		await seeds(`export function Names({ tag, items, unused }) @{
	<ul title={unused}>@for (const item of items; key item.id) { <li>{tag} {item.name}</li> }</ul>
}`),
	).toEqual([{ graphNodeId: 'prop:props', keys: [], deriveKeys: ['tag'], rowKeys: ['items'] }]);
});

test('a component that passes the prop and the list on keeps both', async () => {
	const { moduleGraphInterface } = await compile(`function Names({ tag, items }) @{
	<ul>@for (const item of items; key item.id) { <li>{tag} {item.name}</li> }</ul>
}
export function Relay({ label, items }) @{ <section><Names tag={label} items={items} /></section> }`);
	expect(
		moduleGraphInterface.render.components.find((entry) => entry.componentName === 'Relay')?.derivedProps,
	).toEqual(['label', 'items']);
});

test('a prop a template expression and an @if both read stays in the cell', async () => {
	const [cell] = await seeds(`export function Names({ tag, items }) @{
	<section>
		@if (items.length) { <b>{tag}</b> }
		<ul>@for (const item of items; key item.id) { <li>{\`\${tag}-\${item.name}\`}</li> }</ul>
	</section>
}`);
	expect(cell.rowKeys).toContain('tag');
});

test('a prop a handler and an @if read, and no row, is left to the route its caller passed', async () => {
	const [cell] = await seeds(`export function Names({ tag, items }) @{
	<section>
		@if (tag) { <b>{tag}</b> }
		<ul>@for (const item of items; key item.id) { <li>{item.name}</li> }</ul>
		<button onClick={() => log(tag)}>log</button>
	</section>
}`);
	expect(cell).toEqual({ graphNodeId: 'prop:props', keys: ['tag'], staticRowKeys: ['items'] });
});

test('the caller says which props never change', async () => {
	const { publicRenderModule } = await compile(
		`export function Names({ tag, items }) @{ <ul>@for (const item of items; key item.id) { <li>{tag} {item.name}</li> }</ul> }`,
		`<Names tag="literal" items={items} /><Names tag={word} items={items} /><Names tag={shout('x')} items={items} />
		@for (const row of items; key row.id) { <Names tag={row.name} items={items} /> }`,
	);
	const kinds = [...publicRenderModule.ssrModuleSource.matchAll(/"name":"tag","kind":"([^"]+)"/g)].map((match) => match[1]);
	expect(kinds).toEqual([
		'compiler-known-constant',
		'compiler-known-constant',
		'compiler-known-constant',
		'opaque',
	]);
});

test('a prop only a component in the row, or an @if in it, reads is kept for new rows', async () => {
	expect(
		await seeds(`function Name({ n }) @{ <i>{n}</i> }
export function Names({ items, plain, mixed, behind }) @{
	const loud = computed(() => behind + '!');
	<ul>@for (const item of items; key item.id) { <li><Name n={plain} /><Name n={mixed + item.id} /><Name n={loud} /></li> }</ul>
}`),
	).toEqual([
		{
			graphNodeId: 'prop:props',
			keys: [],
			deriveKeys: ['plain', 'behind'],
			// `mixed` moves the rows of a fixed list too, so the list is kept whatever the caller fixed.
			rowKeys: ['mixed', 'items'],
		},
	]);
	expect(
		await seeds(`function Name({ n }) @{ <i>{n}</i> }
export function Names({ items, plain }) @{
	<ul>@for (const item of items; key item.id) { <li><Name n={plain} /></li> }</ul>
}`),
	).toEqual([
		{
			graphNodeId: 'prop:props',
			keys: [],
			deriveKeys: ['plain'],
			staticRowKeys: ['items'],
			staticRowDerives: { plain: ['items'] },
		},
	]);
	const [cell] = await seeds(`export function Names({ items, shown, most }) @{
	<ul>@for (const item of items; key item.id) { <li>@if (item.n < most) { <s>{shown + item.name}</s> }</li> }</ul>
}`);
	expect(cell.rowKeys).toEqual(expect.arrayContaining(['shown', 'most', 'items']));
});
