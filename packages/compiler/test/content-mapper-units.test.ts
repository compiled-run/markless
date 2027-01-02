import { expect, test, vi } from 'vitest';
import { connect } from '../src/content-mapper/connection.ts';
import { exportStub } from '../src/content-mapper/export-stub.ts';
import { ContentMapper } from '../src/content-mapper/mapper.ts';

const noFiles = { list: () => [], read: () => undefined, stamp: () => undefined };
const project = { handle: 'a', configFile: '/app/tsconfig.json', compilerOptions: {} };

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function framed(message: object): Uint8Array {
	const body = encoder.encode(JSON.stringify(message));
	const header = encoder.encode(`Content-Length: ${body.length}\r\n\r\n`);
	const bytes = new Uint8Array(header.length + body.length);
	bytes.set(header);
	bytes.set(body, header.length);
	return bytes;
}

/** Each body the connector sends for these bytes, which arrive `size` at a time. */
async function replies(bytes: Uint8Array, size: number, expected: number): Promise<unknown[]> {
	const sent: string[] = [];
	const receive = connect(new ContentMapper(noFiles), (chunk) =>
		sent.push(decoder.decode(chunk)),
	);
	for (let start = 0; start < bytes.length; start += size)
		receive(bytes.slice(start, start + size));
	await vi.waitFor(() => expect(sent.length).toBeGreaterThanOrEqual(expected));
	return sent.map((text): unknown => JSON.parse(text.slice(text.indexOf('\r\n\r\n'))));
}

test.each([1, 7, 10_000])(
	'a request that arrives %i bytes at a time, accents included, is answered once',
	async (size) => {
		const params = {
			fileName: '/app/Été.tsui',
			content: 'export function Été() @{\n\t<p>été</p>\n}\n',
		};
		const request = framed({ jsonrpc: '2.0', id: 4, method: 'transform', params });
		const both = new Uint8Array(request.length * 2);
		both.set(request);
		both.set(request, request.length);
		const answers = await replies(both, size, 2);
		expect(answers).toHaveLength(2);
		expect(answers[1]).toMatchObject({ id: 4, result: { extension: '.tsx', diagnostics: [] } });
		expect(JSON.stringify(answers[1])).toContain('<p>été</p>');
	},
);

test('a request the connector does not know is an error, and a notification has no answer', async () => {
	const notification = framed({ jsonrpc: '2.0', method: 'initialized' });
	const request = framed({ jsonrpc: '2.0', id: 1, method: 'shutdown' });
	expect(await replies(new Uint8Array([...notification, ...request]), 50, 1)).toMatchObject([
		{ id: 1, error: { code: -32601 } },
	]);
});

test('an option in the content mapper entry is reported, for there are none', () => {
	expect(
		new ContentMapper(noFiles).openProject({
			...project,
			options: { compiler: '@markless/compiler/editor' },
		}).optionDiagnostics,
	).toMatchObject([{ path: ['compiler'] }]);
	expect(
		new ContentMapper(noFiles).openProject({ ...project, options: undefined })
			.optionDiagnostics,
	).toBeUndefined();
});

test('a file that stops compiling keeps every name it exported, for the files that import it', () => {
	const stub = exportStub(`export const { a, b: [c] } = { a: 1, b: [2] };
export default 1;
export type Row = { id: number };
export { c as 'x-y' };
export * from './all.ts';
export * as ns from './ns.ts';
export { q as r, type T } from './named.ts';
`);
	for (const name of ['a', 'c', 'default', 'Row', '"x-y"'])
		expect(stub).toContain(` as ${name} };`);
	expect(stub).toContain('export * from "./all.ts";');
	expect(stub).toContain('export * as ns from "./ns.ts";');
	expect(stub).toContain('export { q as r } from "./named.ts";');
	expect(stub).toContain('export type { T as T } from "./named.ts";');
	expect(exportStub(undefined)).toBe('export {};\n');
});

test('a file no repair can read is a stub with the names of its last good text and the error', async () => {
	const mapper = new ContentMapper(noFiles);
	await mapper.transform('/app/a.tsui', 'export function Card() @{\n\t<p>ok</p>\n}\n', 'a');
	const broken = await mapper.transform(
		'/app/a.tsui',
		'export function Card() @{\n\t<p title=>ok</p>\n}\n',
		'a',
	);
	expect(broken.extension).toBe('.ts');
	expect(broken.text).toContain(' as Card };');
	expect(broken.diagnostics).toHaveLength(1);
});

/** A project held in memory; a file's stamp is its text, a folder's the names in it. */
function projectOf(files: Record<string, string>) {
	const reads: string[] = [];
	const recent = new Set<string>();
	const list = (folder: string) => {
		const names = Object.keys(files)
			.filter((file) => file.startsWith(`${folder}/`))
			.map((file) => file.slice(folder.length + 1).split('/'));
		return [...new Set(names.map(([name]) => name!))].map((name) => ({
			name,
			isFolder: names.some((parts) => parts[0] === name && parts.length > 1),
		}));
	};
	const stamp = (path: string) =>
		recent.has(path)
			? null
			: (files[path] ??
				list(path)
					.map(({ name }) => name)
					.join());
	const mapper = new ContentMapper({
		list: (folder) => {
			reads.push(folder);
			return list(folder);
		},
		read: (file) => {
			reads.push(file);
			const text = files[file];
			return text === undefined
				? undefined
				: { bytes: encoder.encode(text), stamp: stamp(file) };
		},
		stamp,
	});
	const open = (compilerOptions: object = {}) => {
		reads.length = 0;
		return mapper.openProject({ ...project, compilerOptions, options: undefined });
	};
	return { open, reads, recent, mapper };
}

const withMarkdown = `{
	// Comments and trailing commas are fine in a tsconfig.
	"contentMappers": [{ "package": "@markless/compiler", "extensions": [".tsui", ".md"] }],
}`;
const call = "import { files } from '@markless/core';\nvoid files<{ title: string }>('./posts');\n";

test('a project whose settings do not list .md is not searched', () => {
	const { open, reads } = projectOf({
		'/app/tsconfig.json':
			'{ "contentMappers": [{ "package": "@markless/compiler", "extensions": [".tsui"] }] }',
		'/app/posts.ts': call,
		'/app/posts/a.md': '',
	});
	expect(open().watchedFiles).toEqual(['/app/tsconfig.json']);
	expect(reads).not.toContain('/app/posts.ts');
});

test('a project is searched again by reading only the files that changed', () => {
	const files: Record<string, string> = {
		'/app/tsconfig.json': '{ "extends": "./base" }',
		'/app/base.json': withMarkdown,
		'/app/lists.ts': 'export {};\n',
		'/app/other.ts': 'export {};\n',
		'/app/node_modules/x/x.ts': call,
		'/app/posts/a.md': '',
	};
	const { open, reads } = projectOf(files);
	const first = open();
	expect(reads).toEqual(expect.arrayContaining(['/app/lists.ts', '/app/other.ts']));
	expect(reads).not.toContain('/app/node_modules/x/x.ts');
	expect(open().configIdentity).toBe(first.configIdentity);
	expect(reads).not.toContain('/app/lists.ts');

	files['/app/lists.ts'] = call;
	files['/app/posts/b.md'] = '';
	const second = open();
	expect(second.configIdentity).not.toBe(first.configIdentity);
	expect(reads).toContain('/app/lists.ts');
	expect(reads).toContain('/app/posts');
	expect(reads).not.toContain('/app/other.ts');
	expect(reads).not.toContain('/app');
	expect(second.watchedFiles).toEqual(
		expect.arrayContaining([
			'/app/tsconfig.json',
			'/app/base.json',
			'/app/other.ts',
			'/app/posts.ts',
		]),
	);

	files['/app/lists.ts'] = `${call}const half = (\n`;
	expect(open().configIdentity).toBe(second.configIdentity);
	// In `tsc --watch` every watched file costs a whole check, so a file without a call is left out.
	expect(open({ watch: true }).watchedFiles).not.toContain('/app/other.ts');
});

test('a project without a settings file is not searched', () => {
	const { mapper } = projectOf({ '/app/posts.ts': call, '/app/posts/a.md': '' });
	expect(
		mapper.openProject({ ...project, configFile: '', options: undefined }).watchedFiles,
	).toEqual([]);
});

test('a call in a file the settings leave out with a pattern counts for nothing', () => {
	const { open, reads } = projectOf({
		'/app/tsconfig.json': withMarkdown.replace(
			'{',
			'{ "exclude": ["tests/**", "**/*.test.ts"],',
		),
		'/app/tests/a.ts': call,
		'/app/lib/deep/b.test.ts': call,
		'/app/lib/c.ts': 'export {};\n',
		'/app/posts/a.md': '',
	});
	open();
	expect(reads).toContain('/app/lib/c.ts');
	expect(reads).not.toContain('/app/tests/a.ts');
	expect(reads).not.toContain('/app/lib/deep/b.test.ts');
});

test('the file that says a type is out of reach is one the project reads, and a new one when that goes', async () => {
	const files: Record<string, string> = {
		'/app/tsconfig.json': withMarkdown,
		'/app/lists.ts': `type Post = { title: string };\n${call.replace('{ title: string }', 'Post')}`,
		'/app/posts/0.mdx': '',
		'/app/posts/a.md': '',
		'/app/posts/b.md': '',
	};
	const { open, mapper } = projectOf(files);
	const told = async (file: string) =>
		(await mapper.transform(file, files[file]!, 'a')).diagnostics?.length;
	const first = open();
	expect(await told('/app/posts/a.md')).toBe(1);
	expect(await told('/app/posts/b.md')).toBe(0);
	delete files['/app/posts/a.md'];
	expect(open().configIdentity).not.toBe(first.configIdentity);
	expect(await told('/app/posts/b.md')).toBe(1);
});

test('the code of a project without a Markdown file is watched for its first folder', () => {
	const { open } = projectOf({ '/app/tsconfig.json': withMarkdown, '/app/lists.ts': call });
	expect(open().watchedFiles).toEqual(['/app/tsconfig.json', '/app/lists.ts']);
});

test('a file saved a moment ago is read again, for its time may not show a second save', () => {
	const { open, reads, recent } = projectOf({
		'/app/tsconfig.json': withMarkdown,
		'/app/lists.ts': call,
		'/app/posts/a.md': '',
	});
	recent.add('/app/lists.ts');
	recent.add('/app/posts');
	open();
	open();
	expect(reads).toEqual(expect.arrayContaining(['/app/lists.ts', '/app/posts']));
	recent.clear();
	open();
	open();
	expect(reads).not.toContain('/app/lists.ts');
	expect(reads).not.toContain('/app/posts');
});

test('after a call changes, only the files it covers are made again', async () => {
	const files: Record<string, string> = {
		'/app/tsconfig.json': withMarkdown,
		'/app/lists.ts': call,
		'/app/posts/a.md': '---\ntitle: A\n---\n',
		'/app/notes/b.md': '---\ntitle: B\n---\n',
		'/app/page.tsui': 'export function Page() @{\n\t<p>ok</p>\n}\n',
	};
	const { open, mapper } = projectOf(files);
	const made = vi.spyOn(mapper, 'transform');
	const ask = async () => {
		made.mockClear();
		const answers = await Promise.all(
			['/app/posts/a.md', '/app/notes/b.md', '/app/page.tsui'].map((file) =>
				mapper.answer(file, files[file]!, 'a'),
			),
		);
		return { answers, made: made.mock.calls.map(([file]) => file) };
	};
	open();
	const first = await ask();
	expect(first.answers[0]).toContain('title: string');
	files['/app/lists.ts'] = call.replace('string', 'number');
	open();
	const second = await ask();
	expect(second.made).toEqual(['/app/posts/a.md']);
	expect(second.answers[0]).toContain('title: number');
	expect(second.answers.slice(1)).toEqual(first.answers.slice(1));

	files['/app/page.tsui'] = files['/app/page.tsui']!.replace('ok', 'new');
	const third = await ask();
	expect(third.made).toEqual(['/app/page.tsui']);
	expect(third.answers[2]).toContain('<p>new</p>');
});
