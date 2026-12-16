import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, test } from 'vitest';
import {
	createEditorProject,
	cursorAt,
	type LspPosition,
	removeEditorProject,
	TypeScript7LanguageServer,
} from './support/typescript7-language-server.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

const cardSource = `export type CardProps = { readonly heading: string };

/** A card with a heading. */
export function Card({ heading }: CardProps) @{
	<article>{heading}</article>
}
`;

// `«name»` marks a probe position; the marker is removed before the file is shown.
const files: Record<string, string> = {
	'lib/panel.tsrx': `import type { Children } from '@markless/core';

export type «propsTypeDeclaration»PanelProps = { readonly title: string; readonly children?: Children };

/** A titled box. */
export function «panelDeclaration»Panel({ «patternTitle»title, children, ...rest }: «propsTypeUse»PanelProps & { readonly id?: string }) @{
	<section {...rest}>
		<h2>{«bodyTitle»title}</h2>
		{children}
	</section>
}

export function List<Row>({ rows, label }: { readonly rows: readonly Row[]; readonly label: (row: Row) => string }) @{
	<ul>
		@for (const row of rows; key label(row)) {
			<li>{label(row)}</li>
		}
	</ul>
}

export const Tag = ({ tone }: { readonly tone: string }) => @{
	<span class={tone}>{tone}</span>
};

export function Badge({ tone = 'info' }) @{
	<span class={tone}>{tone}</span>
}

export function Echo({ props }: { readonly props: string }) @{
	<p>{props}</p>
}
`,
	'node_modules/acme-cards/package.json': JSON.stringify({
		name: 'acme-cards',
		type: 'module',
		exports: { '.': './src/index.ts' },
	}),
	'node_modules/acme-cards/src/index.ts': `export { Card, type CardProps } from './card.tsrx';\n`,
	'node_modules/acme-cards/src/card.tsrx': cardSource,
	'node_modules/acme-built/package.json': JSON.stringify({
		name: 'acme-built',
		type: 'module',
		exports: { '.': { types: './dist/index.d.ts' } },
	}),
	'pages/index.tsrx': `import { select } from '@markless/ui';
import { Card } from 'acme-cards';
import { Card as BuiltCard } from 'acme-built';
import { «panelImport»Panel, List, Tag, Badge, Echo } from '../lib/panel.tsrx';

export default function Home() @{
	<main>
		<«panelElement»Panel title="One" id="one">
			<«listElement»List rows={[1, 2]} label={(row) => String(row)} />
			<«tagElement»Tag tone="warn" />
			<«cardElement»Card heading="Hi" />
			<«builtCardElement»BuiltCard heading="Hi" />
			<«badgeElement»Badge />
			<«echoElement»Echo props="x" />
		</Panel>
		<select.root>
			<select.«selectContent»content />
		</select.root>
	</main>
}
`,
};

type Probe = { readonly file: string; readonly position: LspPosition };

function markedFiles(): { texts: Record<string, string>; probes: Map<string, Probe> } {
	const texts: Record<string, string> = {};
	const probes = new Map<string, Probe>();
	for (const [file, marked] of Object.entries(files)) {
		texts[file] = marked
			.split('\n')
			.map((line, lineIndex) => {
				let text = line;
				for (;;) {
					const open = text.indexOf('«');
					if (open < 0) return text;
					const close = text.indexOf('»', open);
					probes.set(text.slice(open + 1, close), {
						file,
						position: { line: lineIndex, character: open },
					});
					text = text.slice(0, open) + text.slice(close + 1);
				}
			})
			.join('\n');
	}
	return { texts, probes };
}

let project = '';
let packageBuild = '';
let builtDeclarations = '';
let server: TypeScript7LanguageServer;
const { texts, probes } = markedFiles();
const at = (name: string) => {
	const probe = probes.get(name)!;
	return [join(project, probe.file), probe.position] as const;
};

// A package that ships declarations: TypeScript 7.1 emits them from the card's .tsrx through the content mapper.
function buildDeclarations(): string {
	const build = createEditorProject(
		{
			'@markless/core': join(repoRoot, 'packages/core'),
			'@markless/typescript-plugin': join(repoRoot, 'packages/typescript-plugin'),
		},
		{
			noEmit: false,
			declaration: true,
			emitDeclarationOnly: true,
			outDir: 'dist',
			rootDir: 'src',
		},
	);
	mkdirSync(join(build, 'src'));
	writeFileSync(join(build, 'src/card.tsrx'), cardSource);
	writeFileSync(
		join(build, 'src/index.ts'),
		`export { Card, type CardProps } from './card.tsrx';\n`,
	);
	const tsc = join(repoRoot, 'scripts/typescript-7/node_modules/typescript/bin/tsc');
	execFileSync(process.execPath, [tsc, '-p', '.', '--runExternalCode'], { cwd: build });
	return build;
}

beforeAll(async () => {
	project = createEditorProject({
		'@markless/core': join(repoRoot, 'packages/core'),
		'@markless/typescript-plugin': join(repoRoot, 'packages/typescript-plugin'),
		'@markless/ui': join(repoRoot, 'packages/headless/components'),
	});
	for (const [file, text] of Object.entries(texts)) {
		mkdirSync(dirname(join(project, file)), { recursive: true });
		writeFileSync(join(project, file), text);
	}
	packageBuild = buildDeclarations();
	builtDeclarations = readFileSync(join(packageBuild, 'dist/card.d.tsrx.ts'), 'utf8');
	cpSync(join(packageBuild, 'dist'), join(project, 'node_modules/acme-built/dist'), {
		recursive: true,
	});
	server = await TypeScript7LanguageServer.start(project);
	for (const [file, text] of Object.entries(texts))
		if (file.endsWith('.tsrx')) server.show(join(project, file), text);
}, 60_000);

afterAll(async () => {
	await server?.close();
	if (project) removeEditorProject(project);
	if (packageBuild) removeEditorProject(packageBuild);
});

test('a component imported from the app hovers with its parameter named props', async () => {
	const expected =
		'(alias) function Panel(props: PanelProps & {\n    readonly id?: string;\n}): Markless.Element';
	expect(await server.hoverText(...at('panelElement'))).toBe(expected);
	expect(await server.hoverText(...at('panelImport'))).toBe(expected);
	expect(await server.hoverText(...at('panelDeclaration'))).toBe(
		expected.replace('(alias) ', ''),
	);
});

test('a generic component and an arrow component hover with props', async () => {
	expect(await server.hoverText(...at('listElement'))).toBe(
		'(alias) function List<Row>(props: {\n    readonly rows: readonly Row[];\n    readonly label: (row: Row) => string;\n}): Markless.Element',
	);
	expect(await server.hoverText(...at('tagElement'))).toBe(
		'(alias) const Tag: (props: {\n    readonly tone: string;\n}) => Markless.Element',
	);
});

test('a @markless/ui part hovers with props', async () => {
	expect(await server.hoverText(...at('selectContent'))).toBe(
		'(alias) function SelectContent(props: select.SelectContentProps): Markless.Element',
	);
});

test('a component from an installed package that ships its .tsrx source hovers with props', async () => {
	expect(await server.hoverText(...at('cardElement'))).toBe(
		'(alias) function Card(props: CardProps): Markless.Element',
	);
});

test('a component from a package that ships emitted declarations hovers with props', async () => {
	expect(builtDeclarations).toContain(
		'export declare function Card(props: CardProps): Markless.Element;',
	);
	const hover = await server.hover(...at('builtCardElement'));
	expect(hover.code).toBe('(alias) function Card(props: CardProps): Markless.Element');
	expect(hover.docs).toBe('A card with a heading.');
});

test('a component keeps its doc text under the props hover', async () => {
	expect((await server.hover(...at('panelElement'))).docs).toBe('A titled box.');
	expect((await server.hover(...at('cardElement'))).docs).toBe('A card with a heading.');
});

test('a pattern without a type, or one that names props, keeps its authored parameter', async () => {
	expect(await server.hoverText(...at('badgeElement'))).toBe(
		'(alias) function Badge({ tone }: {\n    tone?: string | undefined;\n}): Markless.Element',
	);
	expect(await server.hoverText(...at('echoElement'))).toBe(
		'(alias) function Echo({ props }: {\n    readonly props: string;\n}): Markless.Element',
	);
});

test('the destructuring pattern still completes the prop names', async () => {
	const file = join(project, 'lib/pattern.tsrx');
	const { text, position } = cursorAt(`import type { Children } from '@markless/core';

export function Edit({ ti§ }: { readonly title: string; readonly children?: Children }) @{
	<p />
}
`);
	server.show(file, text);
	expect(await server.completionLabels(file, position)).toEqual(['title', 'children?']);
});

test('a destructured prop keeps its hover, definition and rename inside the component', async () => {
	const panel = join(project, 'lib/panel.tsrx');
	const pattern = probes.get('patternTitle')!.position;
	const body = probes.get('bodyTitle')!.position;
	expect(await server.hoverText(...at('patternTitle'))).toBe('(parameter) title: string');
	expect(await server.hoverText(...at('bodyTitle'))).toBe('(parameter) title: string');
	expect(await server.definition(...at('bodyTitle'))).toEqual([{ file: panel, ...pattern }]);
	const edits = await server.rename(...at('bodyTitle'), 'heading');
	expect(
		edits
			.map(({ file, line, character }) => ({ file, line, character }))
			.sort((a, b) => a.line - b.line),
	).toEqual([
		{ file: panel, ...pattern },
		{ file: panel, ...body },
	]);
});

test('the component and its props type keep one definition, rename and reference per authored name', async () => {
	const panel = join(project, 'lib/panel.tsrx');
	const page = join(project, 'pages/index.tsrx');
	const declaration = probes.get('panelDeclaration')!.position;
	expect(await server.definition(...at('panelElement'))).toEqual([
		{ file: panel, ...declaration },
	]);

	const componentEdits = await server.rename(...at('panelDeclaration'), 'Box');
	const componentSites = componentEdits.map(
		({ file, line, character }) => `${file}:${line}:${character}`,
	);
	expect(new Set(componentSites).size).toBe(componentSites.length);
	expect(componentSites).toContain(`${panel}:${declaration.line}:${declaration.character}`);
	expect(componentSites.filter((site) => site.startsWith(page)).length).toBe(3);

	const references = (await server.references(...at('panelImport'))).map(
		({ file, line, character }) => `${file}:${line}:${character}`,
	);
	expect(new Set(references).size).toBe(references.length);
	expect(references).toContain(`${panel}:${declaration.line}:${declaration.character}`);

	const typeEdits = await server.rename(...at('propsTypeDeclaration'), 'BoxProps');
	expect(typeEdits.map(({ file, line, character }) => ({ file, line, character }))).toEqual([
		{ file: panel, ...probes.get('propsTypeDeclaration')!.position },
		{ file: panel, ...probes.get('propsTypeUse')!.position },
	]);
});

test('the call site still completes the prop names and reports a wrong prop once', async () => {
	const file = join(project, 'pages/complete.tsrx');
	const { text, position } = cursorAt(`import { Panel } from '../lib/panel.tsrx';

export default function Complete() @{
	<Panel title={1} §/>
}
`);
	server.show(file, text);
	expect(await server.completionLabels(file, position)).toEqual(
		expect.arrayContaining(['id?', 'children?']),
	);
	const diagnostics = await server.diagnostics(file);
	expect(diagnostics.map((diagnostic) => diagnostic.message)).toEqual([
		"Type 'number' is not assignable to type 'string'.",
	]);
	expect(await server.diagnostics(join(project, 'lib/panel.tsrx'))).toEqual([]);
});

test('a missing props type is reported once, at the authored annotation', async () => {
	const file = join(project, 'lib/broken.tsrx');
	server.show(
		file,
		`export function Broken({ value }: MissingProps) @{
	<p>{String(value)}</p>
}
`,
	);
	expect(
		(await server.diagnostics(file)).map(({ message, line }) => ({ message, line })),
	).toEqual([{ message: "Cannot find name 'MissingProps'.", line: 0 }]);
});
