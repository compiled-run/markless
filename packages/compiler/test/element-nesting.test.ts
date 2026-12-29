import { expect, test } from 'vitest';
import type { ModuleGraphInterfaceArtifact } from '../src/artifacts.ts';
import { compileTsrxModule } from '../src/index.ts';
import { moduleInterfaceHash } from '../src/passes/link/interface-link.ts';

const compile = (
	filename: string,
	source: string,
	importedModuleInterfaces: Record<string, ModuleGraphInterfaceArtifact> = {},
) =>
	compileTsrxModule({
		filename: `/app/${filename}`,
		source,
		symbols: [],
		importedModuleInterfaces,
	});

async function warnings(
	source: string,
	files: Record<string, string> = {},
	filename = 'pages/index.tsui',
) {
	const linked: Record<string, ModuleGraphInterfaceArtifact> = {};
	for (const [specifier, text] of Object.entries(files))
		linked[specifier] = (
			await compile(specifier.replace('../', ''), text, linked)
		).moduleGraphInterface;
	const { semanticGraph } = await compile(filename, source, linked);
	return semanticGraph.diagnostics.filter(
		({ code }) => code === 'MARKLESS_ELEMENT_NESTING_BROKEN',
	);
}

const messages = async (...input: Parameters<typeof warnings>) =>
	(await warnings(...input)).map(({ message }) => message);

const page = (markup: string, before = '') => `${before}export default function Page() @{
	<main>
		${markup}
	</main>
}
`;

test('a warning names both elements with their lines and says what to write', async () => {
	const [warning, ...rest] = await warnings(
		page('<p>\n<span><div>b</div><div>c</div></span></p>'),
	);
	expect(rest).toEqual([]);
	expect(warning).toMatchObject({
		severity: 'warning',
		title: 'This `<div>` (index.tsui:4) is inside a `<p>` (index.tsui:3)',
		message:
			'This `<div>` (index.tsui:4) is inside a `<p>` (index.tsui:3). The browser ends the outer `<p>` there and puts the inner one beside it.',
		suggestions: [
			{
				message:
					'Make the outer `<p>` a `<div>`, or end the `<p>` before the `<div>`. A `<p>` holds text and elements within a line, such as `<span>` and `<a>`.',
			},
		],
	});
});

test('a component that draws itself inside its own <li> is named', async () => {
	const tree = (inner: string) => `export function Tree({ leaf }) @{
	<li>
		<b>{leaf.name}</b>
		${inner}
	</li>
}
`;
	const rows = '@for (const kid of leaf.kids; key kid.id) { <Tree leaf={kid} /> }';
	expect(await messages(tree(rows))).toEqual([
		'This `<Tree>` draws the same `<li>` (index.tsui:2) again inside the outer one. The browser ends the outer `<li>` there and puts the inner one beside it.',
	]);
	expect(await messages(tree(`<ul>${rows}</ul>`))).toEqual([]);
});

test('the first element of an imported component is known, also through another component', async () => {
	const files = {
		'../parts/low.tsui': 'export function Low() @{\n\n\t<li>x</li>\n}\n',
		'../parts/mid.tsui':
			"import { Low } from '../parts/low.tsui';\nexport function Mid() @{\n\t<Low />\n}\n",
	};
	const said = (name: string) => [
		`This \`<${name}>\` draws an \`<li>\` (../parts/low.tsui:3) inside another \`<li>\` (index.tsui:4). The browser ends the outer \`<li>\` there and puts the inner one beside it.`,
	];
	const list = (name: string, file: string) =>
		page(`<ul><li><${name} /></li></ul>`, `import { ${name} } from '../parts/${file}';\n`);
	expect(await messages(list('Low', 'low.tsui'), files)).toEqual(said('Low'));
	expect(await messages(list('Mid', 'mid.tsui'), files)).toEqual(said('Mid'));
	expect(
		await messages(
			page('<ul><Low /></ul>', "import { Low } from '../parts/low.tsui';\n"),
			files,
		),
	).toEqual([]);
});

test('what a component puts around its children is known', async () => {
	const card = (inner: string) => ({
		'../card.tsui': `export function Card({ children, open }) @{\n\t<div>\n\t\t${inner}\n\t</div>\n}\n`,
	});
	const source = page(
		'<Card><section>x</section></Card>',
		"import { Card } from '../card.tsui';\n",
	);
	expect(await messages(source, card('<p>{children}</p>'))).toEqual([
		'This `<section>` (index.tsui:4) is inside a `<p>` (../card.tsui:3). The browser ends the outer `<p>` there and puts the inner one beside it.',
	]);
	expect(await messages(source, card('<div>{children}</div>'))).toEqual([]);
	expect(
		await messages(source, card('@if (open) { <p>{children}</p> } @else { {children} }')),
	).toEqual([]);
});

test('the rows a component draws are known: they break wherever there is a row', async () => {
	const rows =
		'function Rows({ rows }) @{\n\t@for (const row of rows; key row.id) { <tr><td>{row.id}</td></tr> }\n}\n';
	expect(await messages(page('<table><Rows rows={[{ id: 1 }]} /></table>', rows))).toEqual([
		expect.stringContaining('This `<Rows>` draws a `<tr>`'),
	]);
	expect(
		await messages(page('<table><tbody><Rows rows={[{ id: 1 }]} /></tbody></table>', rows)),
	).toEqual([]);
});

test.each([
	['<a href="/"><div><a href="/b">b</a></div></a>', 'puts the inner one beside it'],
	['<button><button>b</button></button>', 'puts the inner one beside it'],
	['<dl><dt>a<dd>b</dd></dt></dl>', 'puts the inner one beside it'],
	['<form><div><form></form></div></form>', 'leaves the inner `<form>` out'],
	['<form><p><form>a</form></p></form>', 'leaves the inner `<form>` out'],
	[
		'<form><table><tbody><tr><form><td>1</td></form></tr></tbody></table></form>',
		'leaves the inner `<form>` out',
	],
	['<table><tr><td>1</td></tr></table>', 'puts a `<tbody>` between them'],
	['<div><tr><td>1</td></tr></div>', 'takes the `<tr>` out of the `<div>`'],
	['<table><tbody><div>1</div></tbody></table>', 'moves the `<div>` out, in front of the table'],
	['<table><tbody><tr><form><td>1</td></form></tr></tbody></table>', 'keeps that `<form>` empty'],
])('%s gives one warning', async (markup, effect) => {
	expect(await messages(page(markup))).toEqual([expect.stringContaining(effect)]);
});

test.each([
	[
		'a component the build cannot see',
		'<p><Unknown /></p>',
		"import { Unknown } from 'somewhere';\n",
	],
	['a tag that is a value', '<p><{tag}><div>a</div></{tag}></p>', "const tag = 'button';\n"],
	[
		'an element a component draws only sometimes',
		'<a href="/"><Name /></a>',
		'function Name({ href }) @{\n\t@if (href) { <a href={href}>x</a> } @else { <b>x</b> }\n}\n',
	],
	[
		'a hidden input in a table',
		'<table><input type="hidden" name="a" /><tbody><tr><td>a</td></tr></tbody></table>',
		'',
	],
	[
		'an input whose type is a value',
		'<table><input type={kind} /><tbody><tr><td>a</td></tr></tbody></table>',
		"const kind = 'hidden';\n",
	],
	['a tag named like a member of every object', '<div><constructor /></div>', ''],
	['links in a drawing', '<svg><a><a></a></a></svg>', ''],
])('%s gives no warning', async (_, markup, before) => {
	expect(await messages(page(markup, before))).toEqual([]);
});

test('a page is compiled again when the elements of a component change, not when only their lines do', async () => {
	const hash = async (source: string) =>
		moduleInterfaceHash((await compile('low.tsui', source)).moduleGraphInterface);
	const row = await hash('export function Low() @{\n\t<li>x</li>\n}\n');
	expect(await hash('\n\nexport function Low() @{\n\t<li>x</li>\n}\n')).toBe(row);
	expect(await hash('export function Low() @{\n\t<div>x</div>\n}\n')).not.toBe(row);
});
