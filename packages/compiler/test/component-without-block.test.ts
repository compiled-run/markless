import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

const CODE = 'MARKLESS_COMPONENT_BLOCK_SPELLING';

async function errors(source: string) {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source,
		buildId: 'test-build',
		resolverId: 'test-resolver',
		symbols: [],
	});
	return collectTsrxModuleDiagnostics(result)
		.filter(({ severity }) => severity === 'error')
		.map(({ code, primarySpan, suggestions }) => ({
			code,
			line: primarySpan && source.slice(0, primarySpan.start).split('\n').length,
			fix: suggestions[0]?.message,
		}));
}

const last = 'with the element last and without `return`.';

test.each([
	[
		'a page',
		'export default function Home() {\n\treturn <main>hi</main>;\n}\n',
		'export default function Home() @{ ... }',
	],
	[
		'a page without return',
		'export default function Home() {\n\t<main>hi</main>\n}\n',
		'export default function Home() @{ ... }',
	],
	[
		'a page with parentheses',
		'export default function Home() {\n\treturn (\n\t\t<main>hi</main>\n\t);\n}\n',
		'export default function Home() @{ ... }',
	],
	[
		'a component with props',
		'export function Card({ title }) {\n\treturn <p>{title}</p>;\n}\n',
		'export function Card({ title }) @{ ... }',
	],
	['an arrow', 'export const Card = () => <p>hi</p>;\n', 'export const Card = () => @{ ... }'],
	[
		'an arrow with a body',
		'export const Card = () => {\n\treturn <p>hi</p>;\n};\n',
		'export const Card = () => @{ ... }',
	],
	[
		'a fragment',
		'export function Card() {\n\treturn <><b>a</b></>;\n}\n',
		'export function Card() @{ ... }',
	],
	[
		'a default export without a name',
		'export default () => <p>hi</p>;\n',
		'export default function Page() @{ ... }',
	],
	[
		'a component exported in a list',
		'function Card() { return <p>hi</p>; }\nexport { Card };\n',
		'function Card() @{ ... }',
	],
	[
		'a component exported by name',
		'function Card() { return <p>hi</p>; }\nexport default Card;\n',
		'function Card() @{ ... }',
	],
])('%s without its @ is told where it goes', async (_name, source, spelled) => {
	expect(await errors(source)).toEqual([
		{ code: CODE, line: 1, fix: `Write \`${spelled}\`, ${last}` },
	]);
});

test('one that a component in the same file shows is refused once, where it is written', async () => {
	const source =
		'export function Page() @{ <main><Card /></main> }\n\nfunction Card() { return <p>hi</p>; }\n';
	expect(await errors(source)).toEqual([
		{ code: CODE, line: 3, fix: `Write \`function Card() @{ ... }\`, ${last}` },
	]);
});

test('a helper in lower case is told a name a tag can have', async () => {
	const source = 'const draw = () => <b>hi</b>;\nexport function Page() @{ <main>hi</main> }\n';
	expect(await errors(source)).toEqual([
		{
			code: CODE,
			line: 1,
			fix: `Write \`function Draw() @{ ... }\`, ${last} Then write \`<Draw />\` where it should show.`,
		},
	]);
});

test.each([
	['helpers only', "export const shout = (text: string) => text + '!';\n"],
	[
		'an unused function beside helpers',
		"export const NAME = 'n';\nfunction Old() { return <p>old</p>; }\n",
	],
	['an empty file', ''],
	['a component', 'export default function Home() @{\n\t<main>hi</main>\n}\n'],
	[
		'a helper beside a component',
		'const twice = (n: number) => { return n * 2; };\nexport function Page() @{ <main>{twice(2)}</main> }\n',
	],
])('%s stays as it was', async (_name, source) => {
	expect(await errors(source)).toEqual([]);
});
