import { join, resolve } from 'node:path';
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

beforeAll(async () => {
	project = createEditorProject({
		'@markless/ui': join(repoRoot, 'packages/headless/components'),
	});
	server = await TypeScript7LanguageServer.start(project);
	// The first answer waits until the server has read the whole project and @markless/ui.
	const file = join(project, 'first.tsui');
	const { text, position } = cursorAt(
		page(`import { select } from '@markless/ui';`, '\t\t<select.§'),
	);
	server.show(file, text);
	await server.completionLabels(file, position, '.');
}, 30_000);

afterAll(async () => {
	await server?.close();
	if (project) removeEditorProject(project);
});

function page(imports: string, markup: string): string {
	return `${imports}

export default function Board({ count }: { count: number }) @{
	<main>
		<h1>Board</h1>
${markup}
		@try {
			<p>{count}</p>
		} @pending {
			<p>wait</p>
		}
	</main>
}
`;
}

const families = [
	['select', ['root', 'trigger', 'content', 'item', 'itemlabel', 'label', 'field']],
	['menu', ['root', 'trigger', 'content', 'item', 'itemcontent', 'contextarea']],
] as const;

describe.each(families)('a @markless/ui %s tag still being typed', (family, parts) => {
	const imports = `import { ${family} } from '@markless/ui';`;

	test.each([
		['beside other elements', `\t\t<${family}.§\n\t\t<p>after</p>`],
		['inside a parent element', `\t\t<section>\n\t\t\t<${family}.§\n\t\t</section>`],
		['with part of a name typed', `\t\t<${family}.it§\n\t\t<p>after</p>`],
	])('completes the family parts after the dot %s', async (_, markup) => {
		const file = join(project, `${family}-parts.tsui`);
		const { text, position } = cursorAt(page(imports, markup));
		server.show(file, text);

		expect(await server.completionLabels(file, position, '.')).toEqual(
			expect.arrayContaining([...parts]),
		);
	});

	test('completes the props of a part whose opening tag is still open', async () => {
		const file = join(project, `${family}-props.tsui`);
		const { text, position } = cursorAt(
			page(imports, `\t\t<${family}.item §\n\t\t<p>after</p>`),
		);
		server.show(file, text);

		expect(await server.completionLabels(file, position)).toEqual(
			expect.arrayContaining(['disabled?']),
		);
	});
});

describe('a @markless/ui select tag or member access still being typed as the last thing in a block', () => {
	const imports = `import { select } from '@markless/ui';`;
	const parts = ['root', 'trigger', 'content', 'item'];
	const component = (body: string) =>
		`${imports}\n\nexport default function Board({ open }: { open: boolean }) @{\n${body}`;
	const ends = [
		['a component body', (typed: string) => component(`\t<main />\n\t${typed}\n}\n`)],
		['a component body at the end of the file', (typed: string) => component(`\t<main />\n\t${typed}`)],
		['an @if block', (typed: string) => component(`\t<main>\n\t\t@if (open) {\n\t\t\t${typed}\n\t\t}\n\t</main>\n}\n`)],
		[
			'an @for block',
			(typed: string) =>
				component(`\t<ul>\n\t\t@for (const row of [1, 2]; key row) {\n\t\t\t${typed}\n\t\t}\n\t</ul>\n}\n`),
		],
		[
			'an @try block',
			(typed: string) =>
				component(`\t<main>\n\t\t@try {\n\t\t\t${typed}\n\t\t} @pending {\n\t\t\t<p>wait</p>\n\t\t}\n\t</main>\n}\n`),
		],
		['a fragment', (typed: string) => component(`\t<>\n\t\t<p>first</p>\n\t\t${typed}\n\t</>\n}\n`)],
	] as const;

	test.each(ends)('completes the parts after <select. at the end of %s', async (_, place) => {
		const file = join(project, 'select-tail-tag.tsui');
		const { text, position } = cursorAt(place('<select.§'));
		server.show(file, text);

		expect(await server.completionLabels(file, position, '.')).toEqual(
			expect.arrayContaining(parts),
		);
	});

	test.each(ends)('completes the parts after <p>{select.}</p> at the end of %s', async (_, place) => {
		const file = join(project, 'select-tail-member.tsui');
		const { text, position } = cursorAt(place('<p>{select.§}</p>'));
		server.show(file, text);

		expect(await server.completionLabels(file, position, '.')).toEqual(
			expect.arrayContaining(parts),
		);
	});
});

test.each([
	['a tag typed above an @try block', `\t\t<div>§`, '$0</div>'],
	['a fragment typed above an @try block', `\t\t<>§`, '$0</>'],
	['a component typed above an @try block', `\t\t<Panel tone="calm">§`, '$0</Panel>'],
	['a tag typed between two elements', `\t\t<aside>§\n\t\t<hr />`, '$0</aside>'],
])('TypeScript 7.1 closes %s', async (_, markup, closing) => {
	const file = join(project, 'closing.tsui');
	const { text, position } = cursorAt(
		page(
			`function Panel(props: { tone: string; children?: unknown }) @{\n\t<div>{props.tone}</div>\n}`,
			markup,
		),
	);
	server.show(file, text);

	expect(await server.closingTagAfter(file, position)).toBe(closing);
});
