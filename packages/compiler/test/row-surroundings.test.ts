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
	const rows = state([{ id: 'a', bad: false }]);
	<main><button onClick={() => { rows.push({ id: 'b', bad: true }); for (const row of rows) row.bad = !row.bad; }}>Go</button>${body}</main>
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
