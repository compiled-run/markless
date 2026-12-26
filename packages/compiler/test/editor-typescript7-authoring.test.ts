import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import {
	createEditorProject,
	cursorAt,
	removeEditorProject,
	TypeScript7LanguageServer,
} from './support/typescript7-language-server.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const importsFixture = join(import.meta.dirname, 'fixtures/typecheck/imports');

let project = '';
let server: TypeScript7LanguageServer;
let probe = 0;

beforeAll(async () => {
	project = createEditorProject({ '@markless/core': join(repoRoot, 'packages/core') });
	server = await TypeScript7LanguageServer.start(project);
}, 30_000);

afterAll(async () => {
	await server?.close();
	if (project) removeEditorProject(project);
});

function open(marked: string) {
	const file = join(project, `probe-${++probe}.tsui`);
	const { text, position } = cursorAt(marked);
	server.show(file, text);
	return { file, position };
}

async function completions(marked: string): Promise<string[]> {
	const { file, position } = open(marked);
	// An optional property is listed with a trailing `?`.
	return (await server.completionLabels(file, position)).map((label) => label.replace(/\?$/, ''));
}

const body = (statement: string) => `import { computed, state } from '@markless/core';

export function Shelf() @{
	const model = state({ title: 'Books', count: 1 });
	const derived = computed(() => ({ summary: model.title, doubled: model.count * 2 }));
	${statement}
	<p>{derived.summary}</p>
}
`;

test.each([
	['the names @markless/core exports', `import { s§ } from '@markless/core';\n`, ['state', 'computed', 'shared']],
	['the fields of a state() object', body('model.§;'), ['title', 'count']],
	['the fields of a computed() value', body('derived.§;'), ['summary', 'doubled']],
	['the DOM', body('document.§;'), ['createElement', 'body']],
	['an array', body('[1, 2].§;'), ['map', 'filter']],
	['local names', body('mod§;'), ['model']],
	['style property names', `export function Box() @{\n\t<div style={{ § }}>ok</div>\n}\n`, ['position', 'marginTop']],
	['style keyword values', `export function Box() @{\n\t<div style={{ position: '§' }}>ok</div>\n}\n`, ['absolute']],
	['both spellings of an event attribute', `export function Box() @{\n\t<div § />\n}\n`, ['onClick', 'onKeyDown', 'onKeydown', 'tabindex']],
	['document and window events', `export function Box() @{\n\t<div on§ />\n}\n`, ['onDocumentKeyDown', 'onWindowResize']],
])('TypeScript 7.1 completes %s in .tsui', async (_, marked, expected) => {
	expect(await completions(marked)).toEqual(expect.arrayContaining(expected));
});

test.each([
	['a package', 'stat§', 'state', '@markless/core'],
	['a local file', 'shelfHelp§', 'shelfHelper', './shelf-helper'],
])('accepting a name from %s in .tsui also writes its import', async (_, typed, name, from) => {
	server.show(join(project, 'shelf-helper.ts'), 'export const shelfHelper = 1;\n');
	const { file, position } = open(`export function Shelf() @{\n\tconst value = ${typed}\n\t<p>ok</p>\n}\n`);
	const [edit] = await server.completionEdits(file, position, name);
	expect(edit).toMatchObject({ line: 0 });
	expect(edit!.newText).toContain(`import { ${name} } from "${from}";`);
});

test('events that never reach the document or the window are not offered', async () => {
	const names = await completions(`export function Box() @{\n\t<div on§ />\n}\n`);
	expect(names).not.toContain('onDocumentFocus');
	expect(names).not.toContain('onWindowSelectionChange');
});

test('TypeScript 7.1 completes element, imported and local tag names once a letter is typed', async () => {
	server.show(join(project, 'nav.tsui'), `export function Nav() @{\n\t<nav>menu</nav>\n}\n`);
	const names = await completions(`import { Nav } from './nav.tsui';

function Inner() @{
	<strong>in</strong>
}

export function Page() @{
	<section><N§</section>
}
`);
	expect(names).toEqual(expect.arrayContaining(['div', 'span', 'Nav', 'Inner']));
});

test('a half-typed @ block keeps the types of the rest of the file, and a broken file says where', async () => {
	const halfTyped = open(`export function Half({ va§lue }: { value: string }) @{\n\t@\n\t<p>{value}</p>\n}\n`);
	expect(await server.hoverText(halfTyped.file, halfTyped.position)).toContain('value: string');
	expect(await server.diagnostics(halfTyped.file)).toEqual([
		expect.objectContaining({ code: 771000, severity: 1, line: 2, character: 1 }),
	]);

	const broken = open(`export function Broken() @{\n\t<main>\n\t\t<p>text</section>\n\t</main>§\n}\n`);
	const errors = (await server.diagnostics(broken.file)).filter((item) => item.severity === 1);
	expect(errors).toHaveLength(1);
	expect(errors[0]).toMatchObject({ line: 2 });
});

test('a .ts file hovers a .tsui component through a barrel with its real props and its doc text', async () => {
	for (const name of ['panel-types.ts', 'panel.tsui', 'documented.tsui', 'index.ts'])
		server.show(join(project, name), readFileSync(join(importsFixture, name), 'utf8'));
	const file = join(project, 'reader.ts');
	const { text, position } = cursorAt(`import { root } from './index.ts';
import DocumentedPanel from './documented.tsui';

export const parts = [ro§ot, DocumentedPanel];
`);
	server.show(file, text);
	expect(await server.hoverText(file, position)).toContain('PanelRootProps');
	const documented = { line: position.line, character: position.character + 6 };
	expect((await server.hover(file, documented)).docs).toContain('A panel whose authored documentation');
});
