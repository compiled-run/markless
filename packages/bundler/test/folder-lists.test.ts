import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'pathe';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createFolderLists } from '../src/folder-lists.ts';

let root = '';
const write = (file: string, text: string) => {
	mkdirSync(dirname(join(root, file)), { recursive: true });
	writeFileSync(join(root, file), text);
};

beforeAll(() => {
	root = realpathSync(mkdtempSync(join(tmpdir(), 'markless-folder-lists-')));
	write('posts/second.md', '---\ntitle: Second\ndate: 2026-02-01\n---\nBODY two\n');
	write('posts/first.mdx', '---\ntitle: First\n"__proto__": odd\nscore: .inf\n---\n\n# BODY one\n');
	write('posts/first-again.md', '# BODY without details\n');
	write('posts/deeper/hidden.md', '---\ntitle: Deeper\n---\n');
	write('posts/picture.txt', 'not listed');
	write('no-posts/notes.txt', 'no posts');
	mkdirSync(join(root, 'empty'));
	write('twins/launch.md', '');
	write('twins/launch.mdx', '');
	write('broken/good.md', '---\ntitle: Good\n---\n');
	write('broken/bad.md', '---\ntitle: Hi\ntags: [a\n---\n');
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

const newLists = () =>
	createFolderLists({
		textOf: async (_context, file) => readFileSync(file, 'utf8'),
		authoredTextOf: async (_context, file) => readFileSync(file, 'utf8'),
		importedFile: async (_context, specifier, importer) =>
			specifier.startsWith('.') ? join(dirname(importer), specifier) : undefined,
		resolve: async (_context, path) =>
			path.startsWith('#notes/') ? join(root, path.slice('#notes/'.length)) : undefined,
	});
const expand = (code: string, file = 'posts.ts') => newLists().expand({}, join(root, file), code);

const inline = (code: string) => `data:text/javascript,${encodeURIComponent(code)}`;

/** What the one list in a module holds, by running the module with the module of its list. */
async function listIn(code: string, file = 'posts.ts'): Promise<unknown> {
	const lists = newLists();
	const expanded = (await lists.expand({}, join(root, file), code))!;
	const list = inline((await lists.moduleText({}, join(expanded.folders[0]!, 'markless-files.js')))!);
	const script = expanded.code.replace(/^type .*$/gm, '').replace(/"[^"]*markless-files\.js"/, JSON.stringify(list));
	return (await import(inline(script))).posts;
}

const IMPORT = "import { files } from '@markless/core';\n";

test('a folder becomes a list sorted by name, with the details and without the text', async () => {
	const list = (await listIn(`${IMPORT}export const posts = files('./posts');`)) as Array<{ fileName: string }>;
	expect(list.map(({ fileName }) => fileName)).toEqual(['first', 'first-again', 'second']);
	expect(list[2]).toEqual({ fileName: 'second', title: 'Second', date: '2026-02-01' });
	expect(list[1]).toEqual({ fileName: 'first-again' });
	expect(Object.entries(list[0]!)).toEqual([
		['fileName', 'first'],
		['title', 'First'],
		['__proto__', 'odd'],
		['score', Infinity],
	]);
	expect(JSON.stringify(list)).not.toContain('BODY');
});

test('a number without an end is that number beside a variable named Infinity', async () => {
	const list = (await listIn(`${IMPORT}const Infinity = 5;\nexport const posts = files('./posts');`)) as Array<{ score?: number }>;
	expect(list[0]!.score).toBe(Number.POSITIVE_INFINITY);
});

test.each([
	['another name', "import { files as read } from '@markless/core';\nexport const posts = read<Post>('./posts');"],
	['beside other imports', "import { files, state } from '@markless/core';\nexport const posts = files<Post>('./posts');\nexport { state };"],
	['the whole package', "import * as core from '@markless/core';\nexport const posts = core.files<Post>('./posts');"],
	['in brackets and filtered', `${IMPORT}export const posts = (files)<Post>('./posts').filter((post) => post.fileName);`],
])('a call is found through its import: %s', async (_name, code) => {
	const expanded = await expand(`${code}\ntype Post = { title: string };`);
	expect(expanded!.code).toContain('export const posts = __marklessFiles0');
	expect(expanded!.code).not.toMatch(/files<|read<|\bfiles as\b|\{ files/);
	if (code.includes('state')) expect(expanded!.code).toContain("import { state } from '@markless/core';");
});

test.each([
	["const files = (folder: string) => folder;\nexport const posts = files('./posts');\nimport '@markless/core';"],
	["import { files } from './files.ts';\nimport { state } from '@markless/core';\nexport const posts = files('./posts');"],
	["import { state } from '@markless/core';\n// files('./posts')\nexport const text = \"files('./posts')\";"],
	["import type { files } from '@markless/core';\nexport type Files = typeof files;"],
])('a module that does not call it stays as it is: %s', async (code) => {
	expect(await expand(code)).toBeNull();
});

test('a .tsui file calls it above its component, and every later line keeps its number', async () => {
	const code = `import {
	files,
	state,
} from '@markless/core';
const posts = files<{ title: string }>(
	'./posts',
);
export default function Page() @{
	let few = state(false);
	<p onClick={() => { few = !few; }}>{posts.length}</p>
}
`;
	const expanded = await expand(code, 'page.tsui');
	const lineOf = (text: string) => text.split('\n').findIndex((line) => line.includes('export default'));
	expect(lineOf(expanded!.code)).toBe(lineOf(code));
	expect(expanded!.code).toContain('let few = state(false)');
});

test('every call for one folder reads the one list its module holds', async () => {
	const code = `${IMPORT}export default function Page() @{
	const posts = files<Post>('./posts');
	const __marklessFiles1 = posts;
	<ul>@for (const post of posts; key post.fileName) { <li>{post.title}</li> }</ul>
}
export const Count = () => @{ <p>{files<Post>('./posts/../posts').length}{files<Post>('./no-posts').length}</p> };
`;
	const { code: expanded } = (await expand(code, 'page.tsui'))!;
	expect(expanded).toContain('import { list as __marklessFiles0 } from "./posts/markless-files.js";');
	expect(expanded).toContain('import { list as __marklessFiles1_ } from "./no-posts/markless-files.js";');
	expect(expanded).toContain('\tconst posts = __marklessFiles0;\n');
	expect(expanded).toContain('<p>{__marklessFiles0.length}{__marklessFiles1_.length}</p>');
	expect(expanded.split('\n')).toHaveLength(code.split('\n').length);
});

test('a folder whose name starts with a dot is listed like any other', async () => {
	write('.drafts/one.md', '---\ntitle: One\n---\n');
	const code = `${IMPORT}export const posts = files('./.drafts');`;
	expect((await expand(code))!.code).toContain('from "./.drafts/markless-files.js"');
	expect(await listIn(code)).toEqual([{ fileName: 'one', title: 'One' }]);
});

test('a folder without posts, and one without files, is an empty list', async () => {
	expect(await listIn(`${IMPORT}export const posts = files('./no-posts');`)).toEqual([]);
	expect(await listIn(`${IMPORT}export const posts = files('./empty/');`)).toEqual([]);
});

test('a file is no folder, readable text or not', async () => {
	writeFileSync(join(root, 'picture'), new Uint8Array([0xff, 0xfe, 0xc0]));
	for (const file of ['picture', 'posts/picture.txt'])
		expect((await refused(`${IMPORT}export const posts = files<Post>('./${file}');`)).message).toContain(
			'MARKLESS_FILES_FOLDER_NOT_FOUND',
		);
});

test('a name from package.json or tsconfig.json leads to the same list', async () => {
	expect(await listIn(`${IMPORT}export const posts = files('#notes/posts');`)).toEqual(
		await listIn(`${IMPORT}export const posts = files('../posts');`, 'deep/posts.ts'),
	);
});

const refused = async (code: string, file?: string) => {
	const error = await expand(code, file).then(
		() => undefined,
		(thrown: unknown) => thrown,
	);
	return error as Error & { loc?: { file?: string; line: number; column: number } };
};

test.each([
	['in a function', `${IMPORT}export const read = () => files<Post>('./posts');`, 'posts.ts'],
	['in a handler', `${IMPORT}export default function Page() @{\n\t<p onClick={() => {\n\t\tfiles<Post>('./posts');\n\t}}>x</p>\n}`, 'page.tsui'],
	['in a computed', `${IMPORT.replace('files', 'files, computed')}export default function Page() @{\n\tconst n = computed(() => files<Post>('./posts').length);\n\t<p>{n}</p>\n}`, 'page.tsui'],
	['in a loop', `${IMPORT}export default function Page() @{\n\t<ul>@for (const a of [1]; key a) { <li>\n{files<Post>('./posts').length}</li> }</ul>\n}`, 'page.tsui'],
	['in a function of a component', `${IMPORT}export default function Page() @{\n\tconst read = () => files<Post>('./posts');\n\t<p>{read().length}</p>\n}`, 'page.tsui'],
	['in a block', `${IMPORT}if (true) { files<Post>('./posts'); }`, 'posts.ts'],
	['as a value', `${IMPORT}export const read = files;`, 'posts.ts'],
	['in a .js file', `${IMPORT}export const posts = files('./posts');`, 'posts.js'],
])('a call the build cannot run is refused at the call: %s', async (_name, code, file) => {
	const error = await refused(code, file);
	expect(error.message).toContain('MARKLESS_FILES_CALL_PLACE');
	const line = code.split('\n').findIndex((each, index) => index > 0 && each.includes('files'));
	expect(error.loc).toMatchObject({ file: join(root, file), line: line + 1 });
});

test.each([['folder'], ['`./${name}`'], ['`./posts`'], ['"./posts", {}'], ['']])(
	'a folder that is not one text in quotes is refused: files(%s)',
	async (written) => {
		const error = await refused(`${IMPORT}const folder = './posts', name = 'x';\nexport const posts = files<Post>(${written});`);
		expect(error.message).toContain('MARKLESS_FILES_FOLDER_NOT_TEXT');
		expect(error.loc?.line).toBe(3);
	},
);

test.each([['./gone'], ['posts'], ['#gone/posts'], ['./posts/second.md'], ['./posts/second.md/deeper']])(
	'a folder that is not there is refused at its name: %s',
	async (folder) => {
		const error = await refused(`${IMPORT}export const posts = files<Post>('${folder}');`);
		expect(error.message).toContain('MARKLESS_FILES_FOLDER_NOT_FOUND');
		expect(error.loc).toMatchObject({ line: 2, column: "export const posts = files<Post>('".length });
	},
);

test('an .md and an .mdx file with one name are refused, naming both', async () => {
	const error = await refused(`${IMPORT}export const posts = files<Post>('./twins');`);
	expect(error.message).toContain('MARKLESS_FILES_SAME_NAME');
	expect(error.message).toContain(join(root, 'twins/launch.md '));
	expect(error.message).toContain(join(root, 'twins/launch.mdx'));
});

test('a detail can have any name but fileName', async () => {
	write('people/ada.md', '---\nname: Ada\nlength: 3\nid: 7\nfilename: small\nabout: { fileName: deeper }\n---\n');
	expect(await listIn(`${IMPORT}export const posts = files('./people');`)).toEqual([
		{ fileName: 'ada', name: 'Ada', length: 3, id: 7, filename: 'small', about: { fileName: 'deeper' } },
	]);
});

test.each([['fileName: own'], ['"fileName": own'], ['fileName:']])('a file that sets its own fileName is refused at that line: %s', async (line) => {
	write('taken/launch.md', `---\ntitle: Launch\n${line}\n---\n`);
	const error = await refused(`${IMPORT}export const posts = files<Post>('./taken');`);
	expect(error.message).toContain('MARKLESS_FILES_OWN_FILE_NAME');
	expect(error.message).toContain('launch.md');
	expect(error.loc).toMatchObject({ file: join(root, 'taken/launch.md'), line: 3, column: 1 });
});

test('a name that stands for fileName is refused where the file writes it', async () => {
	write('stands/launch.md', '---\nword: &word fileName\n*word : forged\n---\n');
	const error = await refused(`${IMPORT}export const posts = files<Post>('./stands');`);
	expect(error.message).toContain('MARKLESS_FILES_OWN_FILE_NAME');
	expect(error.loc).toMatchObject({ file: join(root, 'stands/launch.md'), line: 3, column: 1 });
});

test.each([
	['alone', 'parts: &parts [*parts]\n'],
	['beside a line that does not parse', 'parts: &parts [*parts]\ntags: [a\n'],
])('a value that holds itself is refused in the post: %s', async (_name, details) => {
	write('circle/one.md', `---\n${details}---\n`);
	const error = await refused(`${IMPORT}export const posts = files<Post>('./circle');`);
	expect(error.message).toContain('MARKLESS_FILES_DETAILS_UNREADABLE');
	expect(error.loc?.file).toBe(join(root, 'circle/one.md'));
});

test('details that cannot be read are refused at their place in the post', async () => {
	const error = await refused(`${IMPORT}export const posts = files<Post>('./broken');`);
	expect(error.message).toContain('MARKLESS_FILES_DETAILS_UNREADABLE');
	expect(error.loc?.file).toBe(join(root, 'broken/bad.md'));
});

test('a changed folder is read again, and says who lists it', async () => {
	const lists = newLists();
	const file = join(root, 'live.ts');
	const module = join(root, 'live/markless-files.js');
	const code = `${IMPORT}export const posts = files<Post>('./live');`;
	write('live/one.md', '---\ntitle: One\n---\n');
	expect(lists.isListModule(module)).toBe(false);
	expect((await lists.expand({}, file, code))!.listed).toEqual([join(root, 'live/one.md')]);
	write('live/two.md', '---\ntitle: Two\n---\n');
	expect(lists.readersOf(join(root, 'live/two.md'))).toEqual([module, file]);
	expect(lists.readersOf(join(root, 'live/deeper/two.md'))).toEqual([]);
	expect(lists.readersOf(join(root, 'live/two.txt'))).toEqual([]);
	lists.changed(join(root, 'live/two.md'));
	expect(await lists.moduleText({}, module)).toContain('"Two"');
	for (const without of ['export {}; // files @markless/core', 'export {};']) {
		await lists.expand({}, file, code);
		expect(lists.calls(file)).toBe(true);
		await lists.expand({}, file, without);
		expect(lists.readersOf(join(root, 'live/two.md'))).toEqual([]);
		expect(lists.calls(file)).toBe(false);
		expect(await lists.moduleText({}, module)).toBeUndefined();
	}
});

const CHOICE = (name: string) =>
	`@switch (${name}.fileName) { @case "first": { <MarklessFile0 /> } @case "first-again": { <MarklessFile1 /> } @case "second": { <MarklessFile2 /> } }`;
const drawn = async (body: string, markup: string, head = '') =>
	(
		await expand(
			`import { computed, files, state } from '@markless/core';\n${head}\nexport default function Page({ slug }) @{\n\tconst posts = files<Post>('./posts');\n${body}\n\t<main>${markup}</main>\n}`,
			'page.tsui',
		)
	)?.code;

test.each([
	['a row', '', '@for (const Post of posts; key Post.fileName) { <li>{Post.title} <Post /></li> }', 'Post'],
	['a row of a sorted copy', '', '@for (const Post of [...posts].sort(byDate).slice(0, 2); key Post.fileName) { <Post></Post> }', 'Post'],
	['a row of a computed list', "\tlet word = state('');\n\tconst shown = computed(() => { const few = posts.filter((each) => each.title === word); return word ? few : posts; });", '@for (const Post of shown; key Post.fileName) { <Post /> }', 'Post'],
	['the result of find', '\tconst Post = posts.find((each) => each.fileName === slug);', '@if (Post) { <Post /> }', 'Post?'],
	['a place in the list', '\tconst Post = posts[0]!;', '<Post />', 'Post?'],
	['the first of a list', '\tconst [Post] = posts;', '<Post />', 'Post?'],
	['a row of chosen items', '\tlet shown = state([]);', '<button onClick={() => { shown = [posts[2], ...posts.slice(0, 1)]; }}>x</button>@for (const Post of shown; key Post.fileName) { <Post /> }', 'Post?'],
	['a row of a list in state made from itself', '\tlet shown = state([...posts]);', '<button onClick={() => { shown = [...shown.slice(1), posts[0]!]; }}>x</button>@for (const Post of shown; key Post.fileName) { <Post /> }', 'Post?'],
	['a computed item that is not always returned', '\tconst Post = computed(() => { if (slug) return posts.find((each) => each.fileName === slug); });', '<Post />', 'Post?'],
	['the first item, when a computed returns it', '\tconst Post = computed(() => { if (slug) { for (const each of posts) return each; } });', '<Post />', 'Post?'],
	['an item held in state', '\tlet Post = state<(typeof posts)[number] | undefined>(undefined);', '<button onClick={() => { Post = posts[1]; }}>x</button><Post />', 'Post?'],
])('%s is drawn as a choice between the files of its folder', async (_name, body, markup, name) => {
	const code = await drawn(body, markup);
	expect(code).toContain(CHOICE(name));
	for (const [index, file] of ['first.mdx', 'first-again.md', 'second.md'].entries())
		expect(code).toContain(`import MarklessFile${index} from "./posts/${file}";`);
});

test('a list is followed through other files, renamed and passed on', async () => {
	write('lists/all.ts', `${IMPORT}const all = files<Post>('../posts');\nexport { all as everything };`);
	write('lists/index.ts', "export * from './none.ts';\nexport { everything as posts } from './all.ts';");
	write('lists/none.ts', "export * from './index.ts';");
	const lists = newLists();
	const page = join(root, 'through.tsui');
	const expanded = (await lists.expand(
		{},
		page,
		"import { posts } from './lists/index.ts';\nexport default function Page() @{\n\t<main>@for (const Post of posts; key Post.fileName) { <Post /> }</main>\n}",
	))!;
	expect(expanded.code).toContain(CHOICE('Post'));
	expect(expanded.code.split('\n')[0]).toContain("from './lists/index.ts'; import MarklessFile0 from \"./posts/first.mdx\";");
	expect(expanded.listed).toContain(join(root, 'lists/all.ts'));
	expect(lists.readersOf(join(root, 'posts/second.md'))).toContain(page);
});

test('files that export everything of each other end the search', async () => {
	write('circles/one.ts', "export * from './two.ts';\nexport { b as a } from './two.ts';");
	write('circles/two.ts', "export * from './one.ts';\nexport { a as b } from './one.ts';");
	for (const name of ['posts', 'a'])
		expect(
			await expand(`import { ${name} } from './circles/one.ts';\nexport default function Page() @{\n\tconst Post = ${name}[0];\n\t<Post />\n}`, 'page.tsui'),
		).toBeNull();
});

test('a copy of the list that takes in other values is no longer that list', async () => {
	const rows = '@for (const Post of shown; key Post.fileName) { <Post /> }';
	for (const put of ['shown[0] = other;', 'shown.push(other);', 'shown.splice(0, 1, other);', 'shown.unshift(...others);', 'const same = shown;\n\tsame[0] = other;'])
		expect(await drawn(`\tconst shown = [...posts];\n\t${put}`, rows)).toContain('<Post />');
	for (const put of ['shown[0] = posts[1];', 'shown.push(posts[1], ...posts);', 'shown.splice(0, 1);', 'shown.sort(byDate);', 'shown[0] = shown[1];', 'const same = shown;\n\tsame.push(posts[1]);'])
		expect(await drawn(`\tconst shown = [...posts];\n\t${put}`, rows)).toContain('MarklessFile0');
});

test('a page that draws no item imports no file of the folder', async () => {
	const code = await drawn('', '@for (const post of posts; key post.fileName) { <article class="wide">{post.title}</article> }');
	expect(code).not.toContain('MarklessFile');
	const other = "import { Card } from './card.tsui';\nexport default function Page({ Body }) @{\n\tconst post = Body;\n\t<Card><post /></Card>\n}";
	expect(await expand(other, 'page.tsui')).toBeNull();
});

test('an item whose list the build cannot tell stays a tag, for the error that says so', async () => {
	for (const body of ['\tconst Post = slug ? posts[0] : other;', '\tconst Post = pick(posts);', '\tlet Post = state(posts[0]);\n\tPost = other;'])
		expect(await drawn(body, '<Post />')).toContain('<Post />');
});

test('an item of an empty folder draws nothing', async () => {
	const code = `${IMPORT}export default function Page() @{\n\tconst posts = files<Post>('./empty');\n\t<main>@for (const Post of posts; key Post.fileName) { <Post /> }</main>\n}`;
	expect((await expand(code, 'page.tsui'))!.code).toContain('{ <></> }');
});

const pageRefused = (markup: string) =>
	refused(`${IMPORT}export default function Page() @{\n\tconst posts = files<Post>('./posts');\n\t<main>\n\t\t${markup}\n\t</main>\n}`, 'page.tsui');

test.each([['<post />'], ['<post></post>']])('an item in a lowercase tag is refused at the tag: %s', async (tag) => {
	const error = await pageRefused(`@for (const post of posts; key post.fileName) { ${tag} }`);
	expect(error.message).toContain('MARKLESS_FILES_TAG_LOWERCASE');
	expect(error.message).toContain('`<Post />`');
	expect(error.loc).toMatchObject({ file: join(root, 'page.tsui'), line: 5 });
});

test.each([['<Post tone="calm" />', '`tone`'], ['<Post>words</Post>', 'children'], ['<Post {...posts} />', 'spread props']])(
	'an item drawn with something it would lose is refused: %s',
	async (tag, given) => {
		const error = await pageRefused(`@for (const Post of posts; key Post.fileName) { ${tag} }`);
		expect(error.message).toContain('MARKLESS_MARKDOWN_TAKES_NO_PROPS');
		expect(error.message).toContain(`is given ${given}`);
	},
);
