import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

type Interfaces = NonNullable<Parameters<typeof compileTsrxModule>[0]['importedModuleInterfaces']>;

const compile = (filename: string, source: string, importedModuleInterfaces: Interfaces = {}) =>
	compileTsrxModule({ filename, source, symbols: [], importedModuleInterfaces });

const field = compile(
	'src/field.tsui',
	`import { element, shared } from '@markless/core';
const field = shared(() => {
	const help = element<HTMLElement | undefined>();
	return { help };
}, { scope: 'subtree' });
export function Root({ children }) @{
	const own = field();
	<div aria-describedby={own.help}>{children}</div>
}
export function Help({ children, ...rest }: { children?: unknown; id?: string }) @{
	const own = field();
	<p el={own.help} {...rest}>{children}</p>
}
export function Card({ children }) @{ <article>{children}</article> }
`,
);

/** What the page's record says about each chunk a row draws by itself, with placements by component name. */
async function surroundings(body: string) {
	const { moduleGraphInterface } = await field;
	const compiled = await compile(
		'src/page.tsui',
		`import { state } from '@markless/core';
import { Card, Help, Root } from './field.tsui';
export default function Page() @{
	const rows = state([{ id: 'a', bad: false, parts: ['one'] }]);
	<main><button onClick={() => { rows.push({ id: 'b', bad: true, parts: ['two'] }); for (const row of rows) row.bad = !row.bad; }}>Go</button>${body}</main>
}`,
		{ './field.tsui': moduleGraphInterface },
	);
	return compiled.publicRenderModule.componentDefinitions.flatMap((definition) => {
		const { edges = [], rowSurroundings } = definition as {
			readonly edges?: ReadonlyArray<{ readonly id: string; readonly childComponentName: string }>;
			readonly rowSurroundings?: Readonly<Record<string, readonly string[]>>;
		};
		return Object.values(rowSurroundings ?? {}).map(([writtenInto, ...ids]) => [
			writtenInto !== '',
			...ids.map((id) => edges.find((edge) => edge.id === id)?.childComponentName),
		]);
	});
}

const ROWS = '@for (const row of rows; key row.id)';

test.each([
	['a row in a widget', `<Root><ul>${ROWS} { <li><Card>{row.id}</Card><Help>{row.id}</Help></li> }</ul></Root>`, [[false, 'Root']]],
	['a block of a row in a widget of that row', `${ROWS} { <section><Card>{row.id}</Card><Root>@if (row.bad) { <Help>Bad</Help> }</Root></section> }`, [[true, 'Root'], [true, 'Root']]],
	[
		'a block of a row in a card, in a widget around the list',
		`<Root><div>${ROWS} { <section><Card>{row.id}</Card><Card>@if (row.bad) { <Help>Bad</Help> }</Card></section> }</div></Root>`,
		[[false, 'Root'], [true, 'Card', 'Root'], [true, 'Card', 'Root']],
	],
	[
		'a block of a row that holds a list too, in a card, in a widget around the list',
		`<Root><div>${ROWS} { <section><Card>@if (row.bad) { <Help>Bad</Help> }</Card><ul>@for (const part of row.parts; key part) { <li>{part}</li> }</ul></section> }</div></Root>`,
		[[false, 'Root'], [true, 'Card', 'Root'], [true, 'Card', 'Root']],
	],
	['a row that is one part, beside one with an id of its author\'s', `<Root><Help id="mine">One</Help><ul>${ROWS} { <li><Help>{row.id}</Help></li> }</ul></Root>`, [[false, 'Root']]],
	['a row that is one part, where no id is given', `<Root><Help>One</Help><ul>${ROWS} { <li><Help>{row.id}</Help></li> }</ul></Root>`, []],
	['a card alone around a row', `<Card><ul>${ROWS} { <li><Card>{row.id}</Card><Card>{row.id}</Card></li> }</ul></Card>`, []],
	['a card alone around a block', `${ROWS} { <section><Card>{row.id}</Card><Card>@if (row.bad) { <Card>Bad</Card> }</Card></section> }`, []],
	['no component around a row', `<ul>${ROWS} { <li><Card>{row.id}</Card><Card>{row.id}</Card></li> }</ul>`, []],
])('the build says where %s stands, and nothing where no widget is around it', async (_, body, expected) => {
	expect(await surroundings(body)).toEqual(expected);
});

test('a module says it starts a widget, and one that only places a widget or a part does not', async () => {
	const page = await compile(
		'src/page.tsui',
		"import { Root } from './field.tsui';\nexport default function Page() @{ <main><Root>One</Root></main> }",
		{ './field.tsui': (await field).moduleGraphInterface },
	);
	const plain = await compile('src/plain.tsui', 'export default function Plain() @{ <p>One</p> }');
	expect([await field, page, plain].map(({ runtimeDemandMaps }) => runtimeDemandMaps['plain-ssr'].widgets)).toEqual([true, undefined, undefined]);
});

/** Whether the page's component is told to look for widgets around what it draws later. */
async function looksAround(body: string, before = '') {
	const { moduleGraphInterface } = await field;
	const { publicRenderModule } = await compile(
		'src/page.tsui',
		`import { state } from '@markless/core';
import { Card, Help, Root } from './field.tsui';
${before}
export default function Page() @{
	let open = state(false);
	const rows = state([{ id: 'a' }]);
	<main><button onClick={() => { open = !open; rows.push({ id: 'b' }); }}>Go</button>${body}</main>
}`,
		{ './field.tsui': moduleGraphInterface },
	);
	return publicRenderModule.componentDefinitions
		.filter((definition) => definition.partsDrawnLater)
		.map(({ name }) => name);
}

test.each([
	['a part in a block, its widget around the block', '<Root>@if (open) { <Help>Bad</Help> }</Root>', ['Page']],
	['a part in a block, its widget wherever the caller has it', '@if (open) { <Help>Bad</Help> }', ['Page']],
	['a part in a list row', `<Root><ul>${ROWS} { <li><Help>{row.id}</Help></li> }</ul></Root>`, ['Page']],
	['a part deeper in a block, in a card', '<Root>@if (open) { <Card><Card><Help>Bad</Help></Card></Card> }</Root>', ['Page']],
	['a part in a block of a widget that is drawn with a block around both', '@if (open) { <Root>@if (rows.length > 1) { <Help>Bad</Help> }</Root> }', ['Page']],
	['a widget drawn whole in a block', '@if (open) { <Root><Help>Bad</Help></Root> }', []],
	['a widget drawn whole in a row', `<ul>${ROWS} { <li><Root><Help>{row.id}</Help></Root></li> }</ul>`, []],
	['a block in a widget without a part', '<Root><Help>Fine</Help>@if (open) { <Card>Bad</Card> }</Root>', []],
	['a widget with no block', '<Root><Help>Fine</Help></Root>', []],
	['a block and no widget', '@if (open) { <Card>Bad</Card> }', []],
])('of %s, the build says which component must look around', async (_, body, expected) => {
	expect(await looksAround(body)).toEqual(expected);
});

test('a component between a block and the part passes the part on, and only the one with the block looks around', async () => {
	expect(await looksAround('<Root>@if (open) { <Note /> }</Root>', 'function Note() @{ <Card><Help>Bad</Help></Card> }')).toEqual(['Page']);
	expect(await looksAround('<Root><Note open={open} /></Root>', 'function Note({ open }: { open: boolean }) @{ <div>@if (open) { <Help>Bad</Help> }</div> }')).toEqual(['Note']);
});

test('of two components that place each other, each passes on the part only one of them writes', async () => {
	const { moduleGraphInterface: field_ } = await field;
	const loop = await compile(
		'src/loop.tsui',
		`import { Help } from './field.tsui';
export function First({ deep }: { deep: boolean }) @{ <div><Help>Bad</Help>@if (deep) { <Second deep={false} /> }</div> }
export function Second({ deep }: { deep: boolean }) @{ <div>@if (deep) { <First deep={false} /> }</div> }`,
		{ './field.tsui': field_ },
	);
	const page = (name: string) =>
		compile(
			'src/page.tsui',
			`import { state } from '@markless/core';
import { Root } from './field.tsui';
import { ${name} } from './loop.tsui';
export default function Page() @{
	let open = state(false);
	<main><button onClick={() => { open = !open; }}>Go</button><Root>@if (open) { <${name} deep={true} /> }</Root></main>
}`,
			{ './field.tsui': field_, './loop.tsui': loop.moduleGraphInterface },
		);
	for (const name of ['First', 'Second']) {
		const { publicRenderModule } = await page(name);
		expect(publicRenderModule.componentDefinitions.map(({ partsDrawnLater }) => partsDrawnLater !== undefined)).toEqual([true]);
	}
});

test('a press that draws a part in a block of a @try names what that part needs', async () => {
	const { moduleGraphInterface } = await field;
	const { runtimeDemandMap } = await compile(
		'src/page.tsui',
		`import { state } from '@markless/core';
import { Help, Root } from './field.tsui';

export default function Page() @{
	let open = state(false);
	let other = state(0);
	const said = state(async () => (await fetch('/said')).text());
	<main>
		<button onClick={() => { open = !open; }}>Open</button>
		<button onClick={() => { other++; }}>{other}</button>
		<Root>@try { <div><b>{said}</b>@if (open) { <Help>Bad</Help> }</div> } @pending { <i>Wait</i> }</Root>
	</main>
}`,
		{ './field.tsui': moduleGraphInterface },
	);
	expect(runtimeDemandMap.actions.map(({ runtimeModuleIds }) => runtimeModuleIds.includes('web/fns/stands-in'))).toEqual([true, false]);
});

test('a press names what a later part needs only when it draws that part itself', async () => {
	const { moduleGraphInterface } = await field;
	const { runtimeDemandMap } = await compile(
		'src/page.tsui',
		`import { state } from '@markless/core';
import { Help, Root } from './field.tsui';

function Note({ shown }: { shown: boolean }) @{ <Root>@if (shown) { <Help>Bad</Help> }</Root> }

export default function Page() @{
	let open = state(false);
	let other = state(0);
	let inner = state(false);
	const rows = state([{ id: 'a' }]);
	<main>
		<button onClick={() => { open = !open; }}>Open</button>
		<button onClick={() => { other++; }}>{other}</button>
		<button onClick={() => { rows.push({ id: 'b' }); }}>Add</button>
		<button onClick={() => { inner = !inner; }}>Inner</button>
		<Root>@if (open) { <Help>Bad</Help> }<ul>@for (const row of rows; key row.id) { <li><Help>{row.id}</Help></li> }</ul></Root>
		<Note shown={inner} />
	</main>
}`,
		{ './field.tsui': moduleGraphInterface },
	);
	const names = runtimeDemandMap.actions.map(({ runtimeModuleIds }) => runtimeModuleIds.includes('web/fns/stands-in'));
	expect(names).toEqual([true, false, true, true]);
});
