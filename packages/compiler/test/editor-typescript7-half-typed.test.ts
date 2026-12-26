import { join, resolve } from 'node:path';
import { compileToVolarMappings } from '@markless/compiler/editor';
import * as strictEditor from '@markless/compiler/editor-strict';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import {
	createEditorProject,
	cursorAt,
	removeEditorProject,
	TypeScript7LanguageServer,
} from './support/typescript7-language-server.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');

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

const body = '\nexport default function Page() @{\n\t<p>ok</p>\n}\n';

test.each([
	['with a space', `import { § } from '@markless/core';\n${body}`],
	['with no space', `import {§} from '@markless/core';\n${body}`],
	['in a file with nothing else', `import { § } from '@markless/core';\n`],
])('empty import braces %s complete the names the module exports', async (_, marked) => {
	const { file, position } = open(marked);
	expect(await server.completionLabels(file, position)).toEqual(
		expect.arrayContaining(['state', 'computed', 'shared']),
	);
});

const page = (markup: string) => `function Nav() @{
	<nav>menu</nav>
}

export default function Page({ count }: { count: number }) @{
${markup}
}
`;

describe('a bare <', () => {
	test.each([
		['alone in a parent', '\t<main>\n\t\t<Nav />\n\t\t<§\n\t</main>'],
		['before another element', '\t<main>\n\t\t<§\n\t\t<p>{count}</p>\n\t</main>'],
		['between tags on one line', '\t<main><§</main>'],
		['last in a component body', '\t<p>{count}</p>\n\t<§'],
		['first in a component body', '\t<§\n\t<p>{count}</p>'],
		['in an @if', '\t<main>\n\t\t@if (count) {\n\t\t\t<§\n\t\t}\n\t</main>'],
	])('%s completes tag names', async (_, markup) => {
		const { file, position } = open(page(markup));
		expect(await server.completionLabels(file, position, '<')).toEqual(
			expect.arrayContaining(['div', 'button', 'Nav']),
		);
	});

	test('last in a component body keeps the types of the rest of the file', async () => {
		const { file, position } = open(page('\t<p>{co§unt}</p>\n\t<'));
		expect(await server.hoverText(file, position)).toContain('count: number');
	});

	test('in text adds no error, and a wrong type beside it is still reported', async () => {
		const { file } = open(page('\t<main>\n\t\t<p>5 < 6</p>\n\t\t<p>{count.missing}</p>\n\t</main>§'));
		const errors = (await server.diagnostics(file)).filter((item) => item.severity === 1);
		expect(errors.map(({ code, line }) => [code, line])).toEqual([[2339, 7]]);
	});

	test('is left to the strict entry as the author wrote it', () => {
		const text = page('\t<p>5 < 6</p>');
		expect(compileToVolarMappings(text, 'page.tsui').code).toContain('< b/>');
		expect(strictEditor.compileToVolarMappings(text, 'page.tsui').code).not.toContain('< b/>');
		expect(() => strictEditor.compileToVolarMappings(page('\t<p>ok</p>\n\t<'), 'page.tsui')).toThrow(
			'Expected a JSX element name',
		);
	});
});
