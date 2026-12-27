import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import {
	createEditorProject,
	cursorAt,
	type LspPosition,
	removeEditorProject,
	TypeScript7LanguageServer,
} from './support/typescript7-language-server.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const tsc = join(repoRoot, 'node_modules/typescript/bin/tsc');
const core = { '@markless/core': join(repoRoot, 'packages/core') };

const price = `export type Item = { name: string; cents: number };

export function price(cents: number, currency: string) {
	return \`\${cents / 100} \${currency}\`;
}
`;
const total = `import { price, type Item } from './price.ts';

export function Total({ items }: { items: Item[] }) @{
	<p>{price(items.length, 'USD')}</p>
}
`;
const cart = (extension: string) => `import { state } from '@markless/core';
import { price, type Item } from './price.ts';
import { Total } from './total${extension}';

const items: Item[] = [{ name: 'Tea', cents: 450 }];

export default function Cart() @{
	let count = state(0);

	<main>
		@for (const item of items; key item.name) {
			<p>{item.name} {price(item.cents, 'USD')}</p>
		}
		<Total items={items} />
		<button onClick={() => count++}>Pressed {count} times</button>
	</main>
}
`;

const inlayHints = {
	parameterNames: { enabled: 'all' },
	variableTypes: { enabled: true },
};

describe('the content mapper', () => {
	const extension = '.tsui';
	let project = '';
	let server: TypeScript7LanguageServer;
	let probes = 0;
	const page = cart(extension);
	const path = (name: string) => join(project, name);

	beforeAll(async () => {
		project = createEditorProject(
			core,
			{},
			{ package: '@markless/compiler', extensions: [extension] },
		);
		server = await TypeScript7LanguageServer.start(project, {
			'js/ts': { inlayHints },
			typescript: { inlayHints },
		});
		server.show(path('price.ts'), price);
		server.show(path(`total${extension}`), total);
		server.show(path(`cart${extension}`), page);
	}, 30_000);

	afterAll(async () => {
		await server?.close();
		if (project) removeEditorProject(project);
	});

	/** The position `offset` characters into the first `text` of the cart page. */
	function inCart(text: string, offset = 1): [string, LspPosition] {
		const index = page.indexOf(text) + offset;
		return [path(`cart${extension}`), cursorAt(`${page.slice(0, index)}§`).position];
	}

	function open(marked: string) {
		const file = path(`probe-${++probes}${extension}`);
		const { text, position } = cursorAt(marked);
		server.show(file, text);
		return { file, position };
	}
	const edited = (from: string, to: string) => open(page.replace(from, to));
	const errorsOf = async (file: string) =>
		(await server.diagnostics(file)).filter((item) => item.severity === 1);
	const places = (found: ReadonlyArray<{ file: string } & LspPosition>) =>
		found.map((place) => `${basename(place.file)}:${place.line + 1}:${place.character + 1}`);

	test('an error is at the line and column of its mistake, and a correct page has none', async () => {
		expect(await server.diagnostics(path(`cart${extension}`))).toEqual([]);
		const { file } = edited('<p>{item.name}', '<p>{item.nope}§');
		expect(await errorsOf(file)).toMatchObject([{ code: 2339, line: 11, character: 12 }]);
	});

	test('a name hovers with its type in script and in markup', async () => {
		expect(await server.hoverText(...inCart('count = state'))).toBe('let count: number');
		expect(await server.hoverText(...inCart('{count}'))).toBe('let count: number');
		expect(await server.hoverText(...inCart('item.name}'))).toBe('const item: Item');
		expect(await server.hoverText(...inCart('<Total'))).toContain('items: Item[]');
	});

	test('a dot completes members in script and in markup', async () => {
		const markup = edited('{item.name}', '{item.§}');
		expect((await server.completionLabels(markup.file, markup.position, '.')).sort()).toEqual([
			'cents',
			'name',
		]);
		const script = edited('state(0);', 'state(0);\n\titems.§');
		expect(await server.completionLabels(script.file, script.position, '.')).toEqual(
			expect.arrayContaining(['length', 'push']),
		);
	});

	test('a tag completes the attributes of its element and the props of its component', async () => {
		const element = edited('<button onClick', '<button § onClick');
		expect(await server.completionLabels(element.file, element.position)).toEqual(
			expect.arrayContaining(['disabled?', 'onFocus?']),
		);
		const component = edited('<Total items={items} />', '<Total § />');
		expect(await server.completionLabels(component.file, component.position)).toEqual([
			'items',
		]);
	});

	test('inlay hints name parameters and inferred types', async () => {
		const labels = await server.inlayHintLabels(path(`cart${extension}`), page);
		expect(labels).toEqual(expect.arrayContaining([': number', 'currency:']));
	});

	test('definition and references cross between script and page files', async () => {
		expect(places(await server.definition(...inCart('<Total')))).toEqual([
			`total${extension}:3:17`,
		]);
		expect(places(await server.definition(...inCart('{price(', 2)))).toEqual(['price.ts:3:17']);
		const references = places(
			await server.references(
				path('price.ts'),
				cursorAt(price.replace('cents:', '§cents:')).position,
			),
		);
		expect(references).toEqual(
			expect.arrayContaining([
				'price.ts:1:36',
				`cart${extension}:5:39`,
				`cart${extension}:12:31`,
			]),
		);
	});

	test('a rename from a script file edits the page files that import the name', async () => {
		const { position } = cursorAt(price.replace('function price', 'function §price'));
		const edits = await server.rename(path('price.ts'), position, 'money');
		expect(places(edits)).toEqual(
			expect.arrayContaining([
				'price.ts:3:17',
				`cart${extension}:2:10`,
				`cart${extension}:12:20`,
				`total${extension}:1:10`,
				`total${extension}:4:6`,
			]),
		);
		expect(new Set(edits.map((edit) => edit.newText))).toEqual(new Set(['money']));
	});

	const body = (nodes: string) => `export function Row({ job }: { job: { id: number } }) @{
	const wrong: string = 1;
	${nodes}
}
`;
	const typeError = 2322;

	test.each([
		['a dot in markup', '<p>{job.§}</p>', [1003, 3], 'id'],
		[
			'a dot above another line of script',
			'job.§\n\tconst two = 2;\n\t<p>{two}</p>',
			[1003, 3],
			'id',
		],
		['a lone @ after the element', '<p>{job.id}</p>\n\t@§', [771000, 5], undefined],
		['a lone < after the element', '<p>{job.id}</p>\n\t<§', [771000, 5], 'button'],
		['an open tag inside another', '<main>\n\t\t<b§>{job.id}\n\t</main>', [17002, 4], 'button'],
		['an open tag around everything', '<main§>\n\t\t<b>{job.id}</b>', [17002, 3], 'main'],
	])(
		'%s is one error at its place beside the type errors',
		async (_, nodes, error, completes) => {
			const { file, position } = open(body(nodes));
			const errors = await errorsOf(file);
			expect(errors.map((item) => item.code)).toContain(typeError);
			const syntax = errors.filter((item) => item.code !== typeError);
			expect(syntax.map((item) => [item.code, item.line + 1])).toEqual([error]);
			const labels = await server.completionLabels(file, position);
			if (completes) expect(labels).toContain(completes);
		},
	);

	test('a lone @i, which no repair can read, is one error at its place', async () => {
		const { file, position } = open(body('<p>{job.id}</p>\n\t@i§'));
		expect(await errorsOf(file)).toMatchObject([{ code: 771000, line: 4 }]);
		expect(await server.completionLabels(file, position)).toEqual([]);
	});

	test('two mistakes are two errors, and an open tag still gets its closing tag', async () => {
		const { file } = open(body('<p>{job.§}</p>\n\t@'));
		const codes = (await errorsOf(file)).map((item) => item.code);
		expect(codes.filter((code) => code !== typeError).sort()).toEqual([1003, 771000]);
		const tag = open(body('<main>\n\t\t<b>§\n\t</main>'));
		expect(await server.closingTagAfter(tag.file, tag.position)).toBe('$0</b>');
	});
});

describe('a tag chosen at run time', () => {
	const page = (body: string) => `import type { Children } from '@markless/core';

const Box = ({ icon }: { icon: Children }) => <b>{icon}</b>;

export function Page({ tag, on }: { tag: 'div' | 'p'; on: boolean }) @{
	${body}
}
`;
	const places = [
		['as the whole component', '<{tag} title="a">x</{tag}>'],
		['after statements', 'const n = 1;\n\t<{tag} title="a">{n}</{tag}>'],
		['inside an element', '<p><{tag} title="a" /></p>'],
		['inside another one', '<{tag}><{tag} title="a" /></{tag}>'],
		['in an arm', '<p>@if (on) { <{tag} title="a">x</{tag}> }</p>'],
		['in an attribute', '<Box icon={<{tag} title="a" />} />'],
		['in a condition', '<p>{on ? <{tag} title="a">x</{tag}> : null}</p>'],
		['from a function', 'const one = () => <{tag} title="a">x</{tag}>;\n\t<p>{one()}</p>'],
	] as const;
	let project = '';
	const result: Record<string, string[]> = {};

	beforeAll(() => {
		project = createEditorProject(
			core,
			{},
			{ package: '@markless/compiler', extensions: ['.tsui'] },
		);
		for (const [index, [, body]] of places.entries()) {
			writeFileSync(join(project, `right-${index}.tsui`), page(body));
			writeFileSync(
				join(project, `wrong-${index}.tsui`),
				page(body.replace('title="a"', 'title={missing}')),
			);
		}
		const { stdout } = spawnSync(
			process.execPath,
			[tsc, '--runExternalCode', '--pretty', 'false', '-p', project],
			{ cwd: project, encoding: 'utf8' },
		);
		for (const [, file, at, code] of stdout.matchAll(
			/([\w-]+\.tsui)\((\d+,\d+)\): error (\w+):/g,
		))
			(result[file!] ??= []).push(`${at} ${code}`);
	}, 60_000);

	afterAll(() => {
		if (project) removeEditorProject(project);
	});

	test.each(places.map(([place], index) => [place, index] as const))(
		'is checked %s',
		(_, index) => {
			const wrong = page(places[index]![1].replace('title="a"', 'title={missing}'));
			const { position } = cursorAt(wrong.replace('missing', '§missing'));
			expect(result[`right-${index}.tsui`]).toBeUndefined();
			expect(result[`wrong-${index}.tsui`]).toEqual([
				`${position.line + 1},${position.character + 1} TS2304`,
			]);
		},
	);
});

test('tsc fails on a type error and on every half-typed page, each at its place', () => {
	const project = createEditorProject(
		core,
		{},
		{ package: '@markless/compiler', extensions: ['.tsui'] },
	);
	const pages = join(project, 'pages');
	mkdirSync(pages);
	const check = (files: Readonly<Record<string, string>>) => {
		for (const [name, text] of Object.entries(files)) writeFileSync(join(pages, name), text);
		const result = spawnSync(
			process.execPath,
			[tsc, '--runExternalCode', '--pretty', 'false', '-p', project],
			{
				cwd: project,
				encoding: 'utf8',
			},
		);
		const errors = [...result.stdout.matchAll(/^\S*pages\/(\S+): error (\w+):/gm)];
		return {
			status: result.status,
			errors: errors.map(([, at, code]) => `${at} ${code}`).sort(),
		};
	};
	try {
		expect(check({ 'good.tsui': 'export function Good() @{\n\t<p>5 < 6</p>\n}\n' })).toEqual({
			status: 0,
			errors: [],
		});
		expect(
			check({
				'type.tsui': 'export function Type() @{\n\tconst a: string = 1;\n\t<p>{a}</p>\n}\n',
			}),
		).toEqual({ status: 2, errors: ['type.tsui(2,8) TS2322'] });
		expect(
			check({
				'at.tsui': 'export function At() @{\n\t<p>a</p>\n\t@\n}\n',
				'dot.tsui': 'export function Dot({ a }: { a: string }) @{\n\t<p>{a.}</p>\n}\n',
				'open.tsui': 'export function Open() @{\n\t<main>\n\t\t<b>a\n\t</main>\n}\n',
				'tag.tsui': 'export function Tag() @{\n\t<p>a</p>\n\t<\n}\n',
			}),
		).toEqual({
			status: 2,
			errors: [
				'at.tsui(4,1) TSUI771000',
				'dot.tsui(2,8) TS1003',
				'open.tsui(3,4) TS17002',
				'tag.tsui(4,1) TSUI771000',
			],
		});
	} finally {
		removeEditorProject(project);
	}
}, 30_000);
