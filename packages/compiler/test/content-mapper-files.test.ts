import { spawnSync } from 'node:child_process';
import { mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import {
	createEditorProject,
	cursorAt,
	removeEditorProject,
	TypeScript7LanguageServer,
} from './support/typescript7-language-server.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const tsc = join(repoRoot, 'node_modules/typescript/bin/tsc');
const mapper = { package: '@markless/compiler', extensions: ['.tsui', '.md', '.mdx'] };

const post = (...details: string[]) => `---\n${details.join('\n')}\n---\n\n# Text\n`;

type Files = Readonly<Record<string, string>>;

function projectWith(files: Files, paths: Readonly<Record<string, string[]>> = {}): string {
	const project = realpathSync(
		createEditorProject(
			{ '@markless/core': join(repoRoot, 'packages/core') },
			{ paths, noUnusedLocals: true },
			mapper,
		),
	);
	write(project, files);
	return project;
}

function write(project: string, files: Files): void {
	for (const [name, text] of Object.entries(files)) {
		mkdirSync(dirname(join(project, name)), { recursive: true });
		writeFileSync(join(project, name), text);
	}
}

/** What `tsc` prints about the project's own files. */
function check(files: Files, paths?: Readonly<Record<string, string[]>>): string[] {
	const project = projectWith(files, paths);
	try {
		const { stdout } = spawnSync(
			process.execPath,
			[tsc, '--runExternalCode', '--pretty', 'false', '-p', project],
			{ cwd: project, encoding: 'utf8' },
		);
		return stdout
			.split('\n')
			.filter((line) => line !== '' && !line.startsWith('../') && !line.startsWith(' '));
	} finally {
		removeEditorProject(project);
	}
}

const placesOf = (lines: readonly string[]) =>
	lines.map((line) => /^(\S+): error \w+/.exec(line)?.[1] ?? line);

test('a missing field, a wrong value and an unknown field are errors on their own line', () => {
	const errors = check({
		'posts.ts': `import { files } from '@markless/core';
export type Post = { title: string; date: string; draft?: boolean; tags?: string[]; author?: { name: string } };
export const posts = files<Post>('./posts');
`,
		'posts/a-fine.md': post('title: Fine', 'date: 2026-01-02', 'draft: true', 'tags: [a, b]'),
		'posts/b-missing.md': post('title: No date'),
		'posts/c-wrong.mdx': post('title: Wrong', '', '# a comment', 'date: 12'),
		'posts/d-unknown.md': post('title: Typo', 'date: 2026-01-02', 'darft: true'),
		'posts/e-nested.md': post(
			'title: N',
			'date: d',
			'tags:',
			'  - a',
			'  - 3',
			'author:',
			'  name: 7',
		),
		'posts/f-none.md': '# Only text\n',
		'posts/g-empty.md': '',
		'posts/h-crlf.md': '---\r\ntitle: Windows\r\ndate: 4\r\n---\r\n',
		'posts/deeper/i.md': post('other: 1'),
	});
	expect(placesOf(errors)).toEqual([
		'posts/b-missing.md(1,1)',
		'posts/c-wrong.mdx(5,1)',
		'posts/d-unknown.md(4,1)',
		'posts/e-nested.md(6,5)',
		'posts/e-nested.md(8,3)',
		'posts/f-none.md(1,1)',
		'posts/g-empty.md(1,1)',
		'posts/h-crlf.md(3,1)',
	]);
	expect(errors[0]).toContain("Property 'date' is missing");
	expect(errors[0]).toContain("'Post'");
	expect(errors[2]).toContain("'darft' does not exist in type 'Post'");
	expect(errors.join()).not.toContain('virtual');
});

test('the type is found wherever the call gets it from, under any name', () => {
	const recipe = { bad: post('title: 1') };
	const errors = check({
		'types.ts': `export type Entry = { title: string };
export default interface Main { title: string }
type Inner = { title: string };
export type { Inner as Outer };
`,
		'a.ts': `import { files as list } from '@markless/core';
import type { Entry as Mine } from './types.ts';
export const renamed = list<Mine>('./renamed').filter((item) => item.fileName !== 'x');
`,
		'b.ts': `import { files } from '@markless/core';
import * as core from '@markless/core';
import type Main from './types.ts';
import type * as all from './types.ts';
void files<Main>('./default');
void core.files<all.Outer>('./namespace');
void files<{ title: string }>('./inline');
void files<Pick<Main, 'title'> & { [Key in 'extra']?: Key }>('./combined');
`,
		'c.ts': `import { files } from '@markless/core';
type Hidden = { title: string };
export const hidden = files<Hidden>('./hidden');
`,
		'page.tsui': `import { files } from '@markless/core';
interface Recipe { title: string }
type Drink = { title: string };
export default function Page() @{
	const recipes = files<Recipe>('./recipes');
	const drinks = files<Drink>('./drinks').filter((drink) => drink.fileName !== 'tea');

	<p>{recipes.length + drinks.length}</p>
}
`,
		'local.ts': `const files = <T>(folder: string, item?: T) => [folder, item];
void files<{ title: string }>('./unrelated');
`,
		...Object.fromEntries(
			[
				'renamed',
				'default',
				'namespace',
				'inline',
				'combined',
				'drinks',
				'hidden',
				'recipes',
				'unrelated',
			].map((folder) => [`${folder}/x.md`, recipe.bad]),
		),
	});
	expect(placesOf(errors)).toEqual(
		[
			'combined',
			'default',
			'drinks',
			'hidden',
			'inline',
			'namespace',
			'recipes',
			'renamed',
		].map((folder) => `${folder}/x.md(2,1)`),
	);
});

test('a type that is not exported is one error that says to export it', () => {
	expect(
		check({
			'lib/notes.ts': `import { files } from '@markless/core';
type Note = { title: string };
export const names = files<Note>('../notes').map((note) => note.fileName);
`,
			'notes/a.md': post('title: 1'),
			'notes/b.md': post('title: 2'),
		}),
	).toEqual([
		'notes/a.md(1,1): error TSUI771005: The files in this folder are not checked yet. `Note` is only known inside ../lib/notes.ts. Write `export` in front of it there, so the files in the folder can be checked against it.',
	]);
	expect(
		check({
			'page.tsui': `import { files } from '@markless/core';
export default function Page() @{
	type Note = { title: string };
	const notes = files<Note>('./notes');

	<p>{notes.length}</p>
}
`,
			'notes/a.md': post('title: 1'),
		}),
	).toEqual([
		'page.tsui(4,22): error TSUI771005: `Note` is only known inside one function of page.tsui. Move it to the top of that file, so the files in the folder can be checked against it.',
	]);
});

test('two calls naming one folder each check it, and calls with one type say a mistake once', () => {
	const errors = check({
		'a.ts': `import { files } from '@markless/core';
export type Dated = { title: string; date?: string; minutes?: number };
void files<Dated>('./posts');
`,
		'again.ts': `import { files } from '@markless/core';
import type { Dated as Same } from './a.ts';
void files<Same>('./posts');
`,
		'b.ts': `import { files } from '@markless/core';
export type Timed = { title: string; date?: string; minutes: number };
void files<Timed>('./posts');
`,
		'posts/a.md': post('title: No minutes'),
		'posts/b.md': post('title: B', 'minutes: two'),
	});
	expect(placesOf(errors)).toEqual(['posts/a.md(1,1)', 'posts/b.md(3,1)', 'posts/b.md(3,1)']);
	expect(errors[0]).toContain("'Timed'");
});

test('a folder named through package.json or tsconfig.json is checked', () => {
	const errors = check(
		{
			'package.json': JSON.stringify({
				name: 'app',
				imports: {
					'#news/*': './content/news/*',
					'#content/*': { import: { types: './none/*' }, default: './content/*' },
				},
			}),
			'src/lists.ts': `import { files } from '@markless/core';
export type Entry = { title: string };
void files<Entry>('#news');
void files<Entry>('#content/events');
void files<Entry>('@/jobs');
`,
			'content/news/a.md': post('title: 1'),
			'content/events/a.md': post('title: 1'),
			'src/jobs/a.md': post('title: 1'),
		},
		{ '@/*': ['./src/*'] },
	);
	expect(placesOf(errors)).toEqual([
		'content/events/a.md(2,1)',
		'content/news/a.md(2,1)',
		'src/jobs/a.md(2,1)',
	]);
});

test('a file no call names has the type of what it says', () => {
	const errors = check({
		'about.md': post(
			'title: About',
			'size: 3',
			'tags: [a]',
			'at: 2026-01-02',
			"'two words': true",
		),
		'plain.mdx': '# Plain\n',
		'use.ts': `import { frontmatter, md } from './about.md';
import { frontmatter as none } from './plain.mdx';
export const right: { title: string; size: number; tags: string[]; at: string; 'two words': boolean } = frontmatter;
export const text: string = md;
export const wrong: number = frontmatter.title;
export const missing = none.title;
`,
	});
	expect(placesOf(errors)).toEqual(['use.ts(5,14)', 'use.ts(6,29)']);
});

test('a detail may have any name but fileName, and is checked as the type writes it', () => {
	const errors = check({
		'people.ts': `import { files } from '@markless/core';
export type Person = { name: string; length: number; id?: 7 };
export const people = files<Person>('./people');
export const [name, length]: [string, number] = [people[0]!.name, people[0]!.length];
export type Either = { kind: 'a'; name: string } | { kind: 'b'; length: number };
export const either = files<Either>('./either');
type Hidden = { title: string; name: string };
export const hidden = files<Hidden>('./hidden');
`,
		'people/a.md': post('name: Ann', 'length: 3', 'id: 7'),
		'people/b.md': post('name: 4', 'length: 3'),
		'people/c.md': post('name: Cy', 'length: long'),
		'people/d.md': post('name: Di', 'length: 3', 'id: 8'),
		'either/a.md': post('kind: a', 'name: Ann'),
		'either/b.md': post('kind: b', 'length: 3'),
		'either/c.md': post('kind: b', 'length: x'),
		'hidden/a.md': post('title: A', 'name: Ann'),
		'odd.ts': `import { files } from '@markless/core';
void files<import('./.types/odd.ts').Odd & { many: number[] }>('./odd');
`,
		'.types/odd.ts': `export type Odd = { '': string; 'two lines': string; base?: number[] };\n`,
		'odd/a.md': post(
			'null: x',
			'? two',
			'  lines',
			': y',
			'base: &all [.inf, .nan, 1]',
			'many: *all',
		),
		'odd/b.md': post('null: x', 'two lines: 3', 'many: [1]'),
		'people/e.md': post('name: &word length', '*word : 3'),
		'people/f.md': post('name: &word length', '*word : x'),
		'hidden/b.md': post('title: B', 'name: Bo', 'nmae: Bo'),
		'about.md': post('fileName: free here'),
	});
	expect(placesOf(errors)).toEqual([
		'either/c.md(3,1)',
		'hidden/b.md(4,1)',
		'odd/b.md(3,1)',
		'people/b.md(2,1)',
		'people/c.md(3,1)',
		'people/d.md(4,1)',
		'people/f.md(3,1)',
	]);
});

test('a listed file that sets its own fileName is told so once, whatever the type says', () => {
	expect(
		check({
			'posts.ts': `import { files } from '@markless/core';
void files<{ title: string }>('./posts');
void files<{ title: string; fileName?: string }>('./others');
`,
			'posts/a.md': post('title: A', 'fileName: b'),
			'others/a.md': post('title: A', "'fileName': b"),
			'posts/b.md': post('title: B', 'author:', '  fileName: c'),
		}),
	).toEqual(
		['others', 'posts'].map(
			(folder) =>
				`${folder}/a.md(3,1): error TSUI771006: Markless puts the name of the file on each item as \`fileName\`. Give this detail another name, or delete the line.`,
		),
	);
});

test('the default import of a Markdown file is a component that has the details', () => {
	const errors = check({
		'posts.ts': `import { files } from '@markless/core';
export type Post = { title: string; name: string; length: number; status?: 'draft' | 'live' };
export const posts = files<Post>('./posts');
`,
		'posts/launch.mdx': post('title: Launch', 'name: Ann', 'length: 3', 'status: live'),
		'plain.md': '# Plain\n',
		'pages/about.mdx': post('title: About', 'size: 3'),
		'pages/index.tsui': `import Launch, { frontmatter, md } from '../posts/launch.mdx';
import Plain from '../plain.md';
import About from './about.mdx';
import type { Post } from '../posts.ts';

function Card({ post }: { post: Post }) @{
	<p>{post.title}</p>
}
export default function Page() @{
	const name: string = Launch.name;
	const length: number = Launch.length;
	const size: number = About.size;
	const all: { title: string } = frontmatter;

	<main title={Launch.title} id={md}>
		<Launch />
		<Plain />
		<About />
		<Card post={Launch} />
		<p>{name + length + size + all.title}</p>
	</main>
}
`,
		'wrong.tsui': `import Launch from './posts/launch.mdx';
import Plain from './plain.md';

export default function Page() @{
	const name: number = Launch.name;
	const length: string = Launch.length;

	<main>
		<Launch title="x" />
		<Plain />
		<p>{Launch.titel}</p>
		<p>{Plain.title}</p>
		<p>{name + length}</p>
	</main>
}
`,
	});
	expect(placesOf(errors)).toEqual([
		'wrong.tsui(5,8)',
		'wrong.tsui(6,8)',
		'wrong.tsui(9,11)',
		'wrong.tsui(11,14)',
		'wrong.tsui(12,13)',
	]);
});

test('details that cannot be read are one error at their place', () => {
	expect(
		placesOf(
			check({
				'posts.ts': `import { files } from '@markless/core';
export type Post = { title: string; date: string };
void files<Post>('./posts');
`,
				'posts/a.md': post('title: "no end', 'date: x'),
				'posts/b.md': '---\ntitle: never closed\n',
				'posts/c.md': post('title: Half', 'dat'),
				'posts/d.md': post('title: Loop', 'date: &all { again: *all }'),
			}),
		),
	).toEqual(['posts/a.md(4,1)', 'posts/b.md(1,1)', 'posts/c.md(3,1)', 'posts/d.md(3,21)']);
});

test('a type with its own mistake is reported where it is written and nowhere else', () => {
	expect(
		placesOf(
			check({
				'posts.ts': `import { files } from '@markless/core';
import type { Gone } from './gone.ts';
void files<Gone>('./posts');
void files<Nowhere>('./posts');
`,
				'posts/a.md': post('title: A'),
			}),
		),
	).toEqual(['posts.ts(2,27)', 'posts.ts(4,12)']);
});

describe('in the editor', () => {
	let project = '';
	let server: TypeScript7LanguageServer;
	const path = (name: string) => join(project, name);
	const posts = `import { files } from '@markless/core';
/** What a post says about itself. */
export type Post = { title: string; date: string; status?: 'draft' | 'live' };
export const posts = files<Post>('./posts');
`;

	beforeAll(async () => {
		project = projectWith({
			'package.json': JSON.stringify({
				name: 'app',
				imports: { '#content/*': './content/*' },
			}),
			'posts.ts': posts,
			'posts/a.md': post('title: A', 'date: x'),
			'content/news/b.md': post('title: B'),
			'content/news/c.md': post('title: C'),
		});
		server = await TypeScript7LanguageServer.start(project);
		server.show(path('posts.ts'), posts);
	}, 30_000);

	afterAll(async () => {
		await server?.close();
		if (project) removeEditorProject(project);
	});

	const placesIn = (found: ReadonlyArray<{ file: string; line: number; character: number }>) =>
		found
			.map((at) => `${relative(project, at.file)}:${at.line + 1}:${at.character + 1}`)
			.sort();
	const errorsIn = async (name: string) =>
		(await server.diagnostics(path(name))).map(
			({ line, character, message }) => `${line + 1},${character + 1} ${message}`,
		);

	test('typing in a post and in the type both update its errors', async () => {
		server.show(path('posts/a.md'), post('title: 1', 'date: x'));
		expect(await errorsIn('posts/a.md')).toEqual([
			expect.stringMatching(/^2,1 Type 'number' is not assignable to type 'string'/),
		]);
		server.show(path('posts.ts'), posts.replace('title: string', 'title: number'));
		expect(await errorsIn('posts/a.md')).toEqual([]);
		server.show(path('posts.ts'), posts);
		server.show(path('posts/a.md'), post('title: A', 'date: x'));
		expect(await errorsIn('posts/a.md')).toEqual([]);
	});

	test('a post that sets its own fileName has one message, at that name', async () => {
		server.show(path('posts/a.md'), post('title: A', 'date: x', 'fileName: b'));
		expect(await errorsIn('posts/a.md')).toEqual([
			'4,1 Markless puts the name of the file on each item as `fileName`. Give this detail another name, or delete the line.',
		]);
		server.show(path('posts/a.md'), post('title: 1', 'date: x', 'fileName: b'));
		expect((await errorsIn('posts/a.md')).map((error) => error.slice(0, 4)).sort()).toEqual([
			'2,1 ',
			'4,1 ',
		]);
		server.show(path('posts/a.md'), post('title: A', 'date: x'));
	});

	test('a saved call checks its folder, and a new post in it is checked at once', async () => {
		server.show(path('content/news/b.md'), post('title: B', 'when: 3'));
		expect(await errorsIn('content/news/b.md')).toEqual([]);
		server.show(
			path('posts.ts'),
			`${posts}export const news = files<{ title: string }>('#content/news');\n`,
		);
		server.saved(path('posts.ts'));
		expect(await errorsIn('content/news/b.md')).toEqual([
			expect.stringMatching(/^3,1 .*'when'/),
		]);
		server.show(path('content/news/d.md'), post('title: 4'));
		expect(await errorsIn('content/news/d.md')).toEqual([expect.stringMatching(/^2,1 /)]);
		rmSync(path('content/news/d.md'));
		server.show(path('posts.ts'), posts);
		server.saved(path('posts.ts'));
		expect(await errorsIn('content/news/b.md')).toEqual([]);
	});

	test('the call suggests the folders that have a name', async () => {
		const { text, position } = cursorAt(posts.replace("'./posts'", "'§'"));
		server.show(path('posts.ts'), text);
		expect(await server.completionLabels(path('posts.ts'), position)).toEqual([
			'#content/news',
		]);
		server.show(path('posts.ts'), posts);
	});

	test.each([
		['a half-typed field', ['title: A', 'da§'], ['date', 'status?', 'title']],
		['a field above others', ['da§', 'title: A'], ['date', 'status?', 'title']],
		['an empty line', ['title: A', '§'], ['date', 'status?']],
		['a value from a short list', ['title: A', 'date: x', 'status: dr§'], ['draft', 'live']],
	])('%s is completed from the type', async (_, details, expected) => {
		const { text, position } = cursorAt(post(...details));
		server.show(path('posts/a.md'), text);
		const labels = await server.completionLabels(path('posts/a.md'), position);
		expect(labels.sort()).toEqual(
			expect.arrayContaining(expected.filter((name) => name !== 'title')),
		);
		expect(labels.length).toBeLessThan(5);
	});

	test('a type a page keeps to itself is never suggested to another file', async () => {
		const page = `import { files } from '@markless/core';
type Headline = { title: string };
export type HeadlineSize = number;
export default function Page() @{
	<p>{files<Headline>('#content/news').length}</p>
}
`;
		server.show(path('page.tsui'), page);
		server.saved(path('page.tsui'), path('posts.ts'));
		server.show(path('content/news/b.md'), post('title: 1'));
		expect(await errorsIn('content/news/b.md')).toEqual([expect.stringMatching(/^2,1 /)]);
		expect(await errorsIn('page.tsui')).toEqual([]);
		const { text, position } = cursorAt('const shown: Headl§');
		server.show(path('other.ts'), text);
		const labels = await server.completionLabels(path('other.ts'), position);
		expect(labels.filter((label) => label.includes('Headline'))).toEqual(['HeadlineSize']);

		const inPage = cursorAt(page.replace('type Headline ', 'type §Headline ')).position;
		expect(placesIn(await server.rename(path('page.tsui'), inPage, 'News'))).toEqual([
			'page.tsui:2:6',
			'page.tsui:5:12',
		]);
	});

	test('a field renamed in the type is renamed in the posts', async () => {
		server.show(path('posts/a.md'), post('title: A', 'date: x'));
		const field = cursorAt(posts.replace('{ title', '{ §title')).position;
		expect(placesIn(await server.rename(path('posts.ts'), field, 'name'))).toEqual([
			'posts.ts:3:22',
			'posts/a.md:2:1',
		]);
		const type = cursorAt(posts.replace('type Post', 'type §Post')).position;
		expect(placesIn(await server.rename(path('posts.ts'), type, 'Entry'))).toEqual([
			'posts.ts:3:13',
			'posts.ts:4:28',
		]);
	});

	test('a field of a file no call names offers nothing', async () => {
		const { text, position } = cursorAt(post('title: C', 'da§'));
		server.show(path('content/news/c.md'), text);
		expect(await server.completionLabels(path('content/news/c.md'), position)).toEqual([]);
	});
});
