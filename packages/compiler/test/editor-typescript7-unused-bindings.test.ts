import { join, resolve } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import {
	createEditorProject,
	removeEditorProject,
	TypeScript7LanguageServer,
} from './support/typescript7-language-server.ts';

let project = '';
let server: TypeScript7LanguageServer;

beforeAll(async () => {
	project = createEditorProject(
		{ '@markless/typescript-plugin': resolve(import.meta.dirname, '../../typescript-plugin') },
		{ noUnusedLocals: true, noUnusedParameters: true },
	);
	server = await TypeScript7LanguageServer.start(project);
}, 30_000);

afterAll(async () => {
	await server?.close();
	if (project) removeEditorProject(project);
});

const tryAround = (bindings: string, arm: string) => `export function A({ items }: { items: Promise<string[]> }) @{
	@try {
		<p>{String(items)}</p>
	} @catch (${bindings}) {
		${arm}
	}
}
`;

const forOver = (bindings: string, row: string) => `export function A({ items }: { items: string[] }) @{
	@for (${bindings}) {
		${row}
	}
}
`;

// Each block binding reports unused as a function parameter does, so a leading `_` exempts it.
test.each([
	['an unused @catch error', tryAround('error, reset', '<button onClick={reset}>again</button>'), ['error']],
	['an unused @catch error named with _', tryAround('_error, reset', '<button onClick={reset}>again</button>'), []],
	['an unused @catch reset', tryAround('error, reset', '<p>{String(error)}</p>'), ['reset']],
	['an unused @catch reset named with _', tryAround('error, _reset', '<p>{String(error)}</p>'), []],
	['an unused @for index', forOver('const item of items; index i', '<p>{item}</p>'), ['i']],
	['an unused @for index named with _', forOver('const item of items; index _i', '<p>{item}</p>'), []],
	['an unused @for row', forOver('const item of items; index i', '<p>{i}</p>'), ['item']],
	['an unused @for row named with _', forOver('const _item of items; index i', '<p>{i}</p>'), []],
	[
		'an unused handler parameter',
		'export function A() @{\n\t<button onClick={(event) => {}}>x</button>\n}\n',
		['event'],
	],
	[
		'an unused destructured prop',
		'export function A({ used, spare }: { used: string; spare: string }) @{\n\t<p>{used}</p>\n}\n',
		['spare'],
	],
	[
		'an unused prop in a destructured arrow component',
		'export const A = ({ used, spare }: { used: string; spare: string }) => @{\n\t<p>{used}</p>\n};\n',
		['spare'],
	],
	[
		'an unused handler parameter named with _',
		'export function A() @{\n\t<button onClick={(_event) => {}}>x</button>\n}\n',
		[],
	],
])('TypeScript 7.1 with noUnusedLocals and noUnusedParameters: %s', async (_, text, unused) => {
	const file = join(project, 'unused.tsrx');
	server.show(file, text);
	const reported = (await server.diagnostics(file))
		.filter((diagnostic) => diagnostic.code === 6133)
		.map((diagnostic) => /'([^']+)'/.exec(diagnostic.message)?.[1]);
	expect(reported).toEqual(unused);
	expect((await server.diagnostics(file)).filter((diagnostic) => diagnostic.code !== 6133)).toEqual([]);
});
