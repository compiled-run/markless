import { mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { chromium, type Browser, type Page } from '@playwright/test';
import { dirname, join, resolve } from 'pathe';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev } from '../support/fixture-dev.ts';

vi.setConfig({ testTimeout: 180_000, hookTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const cleanups: Array<() => Promise<void> | void> = [];
let browser: Browser;

beforeAll(async () => {
	browser = await launchBrowser(chromium);
});
afterEach(async () => {
	for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});
afterAll(() => browser?.close());

const show = (city: string, date: string) =>
	`---\ncity: ${city}\ndate: ${date}\n---\n\n# Notes\n\nTICKETS SOLD AT THE DOOR of ${city}\n`;

const SHOWS = {
	'content/shows/oslo.md': show('Oslo', '2026-03-01'),
	'content/shows/bergen.mdx': show('Bergen', '2026-01-09'),
	'content/shows/turku.md': show('Turku', '2026-02-11'),
};

const rows = '<ul>@for (const show of shows; key show.fileName) { <li>{show.city}</li> }</ul>';
const folderPage = (folder: string) => `import { files } from '@markless/core';
import type { Show } from '../shows.ts';
export default function Tour() @{
	const shows = files<Show>('${folder}');
	<main>${rows}</main>
}
`;

const FILES: Record<string, string> = {
	...SHOWS,
	'package.json': JSON.stringify({ type: 'module', imports: { '#content/*': './content/*' } }),
	// A starter app's tsconfig.json includes its .tsui files too; the resolver reads `paths` for no other importer.
	'tsconfig.json': JSON.stringify({
		compilerOptions: { paths: { '@shows/*': ['./content/*'] } },
		include: ['**/*.ts', '**/*.tsui'],
	}),
	'shows.ts': `import { files } from '@markless/core';
export type Show = { city: string; date: string };
export const shows = files<Show>('./content/shows');
`,
	'components/list.tsui': `import type { Show } from '../shows.ts';
type Listed = readonly (Show & { readonly fileName: string })[];
export function List({ shows }: { readonly shows: Listed }) @{
	${rows}
}
`,
	'pages/index.tsui': `import { files, state } from '@markless/core';
import type { Show } from '../shows.ts';
export default function Tour() @{
	const shows = files<Show>('../content/shows');
	let word = state('');
	<main>
		<button onClick={() => { word = word ? '' : 'O'; }}>Only O</button>
		<ul>@for (const show of shows.filter((each) => each.city.includes(word)); key show.fileName) { <li>{show.city}</li> }</ul>
	</main>
}
`,
	'pages/shared.tsui': `import { state } from '@markless/core';
import { shows } from '../shows.ts';
export default function Tour() @{
	let few = state(false);
	<main>
		<button onClick={() => { few = !few; }}>Few</button>
		<ul>@for (const show of few ? shows.slice(0, 1) : shows; key show.fileName) { <li>{show.city}</li> }</ul>
	</main>
}
`,
	'pages/passed.tsui': `import { files } from '@markless/core';
import type { Show } from '../shows.ts';
import { List } from '../components/list.tsui';
export default function Tour() @{
	const shows = files<Show>('../content/shows');
	<main><List shows={shows} /></main>
}
`,
	'pages/nearest.tsui': `import { files, state } from '@markless/core';
import { shows as shared, type Show } from '../shows.ts';
function startsWith(letter: string, shows: readonly Show[]) {
	return shows.find((show) => show.city.startsWith(letter));
}
export default function Tour() @{
	const shows = files<Show>('../content/shows');
	let letter = state('B');
	let picked = state<(typeof shows)[number] | undefined>(undefined);
	<main>
		<button onClick={() => { letter = 'T'; }}>Turku</button>
		<ul>@for (const show of shows; key show.fileName) { <li onClick={() => { picked = show; }}>{startsWith(letter, shows) === show ? 'here' : 'no'}</li> }</ul>
		<p>{picked === undefined ? 'none' : shows.indexOf(picked) + ' ' + shared.indexOf(picked)}</p>
	</main>
}
`,
	'content/people/first.md': '---\nname: Ada\nlength: 3\nid: a-1\nkey: k1\nconstructor: none\n---\n',
	'content/people/second.md': '---\nname: Grace\nlength: 5\nid: g-2\nkey: k2\nconstructor: own\n---\n',
	'components/person.tsui': `type Person = { name: string; length: number; id: string; key: string; constructor: string; fileName: string };
export function Person({ person }: { readonly person: Person }) @{
	<b>{person.fileName + ' ' + person.name + ' ' + person.length + ' ' + person.id + ' ' + person.key + ' ' + person.constructor}</b>
}
`,
	'pages/people.tsui': `import { files, state } from '@markless/core';
import { Person } from '../components/person.tsui';
type Details = { name: string; length: number; id: string; key: string; constructor: string };
export default function People() @{
	const people = files<Details>('../content/people');
	let shortest = state(0);
	let picked = state(people[0]!);
	<main>
		<button onClick={() => { shortest = 4; picked = people[1]!; }}>Long names</button>
		<ul>@for (const person of people.filter((each) => each.length > shortest); key person.id) { <li>{person.name + person.length}</li> }</ul>
		<Person person={picked} />
	</main>
}
`,
	'pages/package-name.tsui': folderPage('#content/shows'),
	'pages/tsconfig-name.tsui': folderPage('@shows/shows'),
};

/** An item is one object wherever the page reads it: in the list, in a row, in state and through another file. */
async function keepsOneObject(page: Page, origin: string) {
	await page.goto(`${origin}/nearest`);
	const rows = page.locator('main li');
	expect(await rows.allTextContents()).toEqual(['here', 'no', 'no']);
	await page.getByRole('button').click();
	await expect.poll(() => rows.allTextContents()).toEqual(['no', 'no', 'here']);
	await rows.nth(1).click();
	await expect.poll(() => page.locator('p').textContent()).toBe('1 1');
}

/** A detail can have any name but `fileName`, also one that arrays, functions and objects have themselves. */
async function readsEveryName(page: Page, origin: string) {
	await page.goto(`${origin}/people`);
	const rows = page.locator('main li');
	expect(await rows.allTextContents()).toEqual(['Ada3', 'Grace5']);
	expect(await page.locator('b').textContent()).toBe('first Ada 3 a-1 k1 none');
	await page.getByRole('button').click();
	await expect.poll(() => rows.allTextContents()).toEqual(['Grace5']);
	await expect.poll(() => page.locator('b').textContent()).toBe('second Grace 5 g-2 k2 own');
}

async function app(files = FILES): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-files-')));
	cleanups.push(() => rm(root, { recursive: true, force: true }));
	for (const [file, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	return root;
}

test('a built app lists a folder, filters it in the browser and never sends the text of a file', async () => {
	const root = await app();
	await buildFixture({ root, resolve: { tsconfigPaths: true } });
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'));
	cleanups.push(() => server.close());
	const page = await browser.newPage();
	cleanups.push(() => page.close());
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	const sent: Array<Promise<string>> = [];
	page.on('response', (response) => sent.push(response.text().catch(() => '')));
	const cities = page.locator('main li');
	const all = ['Bergen', 'Oslo', 'Turku'];

	await page.goto(server.origin);
	expect(await cities.allTextContents()).toEqual(all);
	await page.getByRole('button').click();
	await expect.poll(() => cities.allTextContents()).toEqual(['Oslo']);
	await page.getByRole('button').click();
	await expect.poll(() => cities.allTextContents()).toEqual(all);

	await page.goto(`${server.origin}/shared`);
	await page.getByRole('button').click();
	await expect.poll(() => cities.allTextContents()).toEqual(['Bergen']);

	await keepsOneObject(page, server.origin);
	await readsEveryName(page, server.origin);
	for (const path of ['passed', 'package-name', 'tsconfig-name']) {
		await page.goto(`${server.origin}/${path}`);
		expect(await cities.allTextContents(), path).toEqual(all);
	}
	expect(errors).toEqual([]);
	expect((await Promise.all(sent)).join('\n')).toContain('Turku');
	expect((await Promise.all(sent)).join('\n')).not.toContain('TICKETS SOLD');

	const output = join(root, '.output');
	for (const file of await readdir(output, { recursive: true, withFileTypes: true }))
		if (file.isFile())
			expect(await readFile(join(file.parentPath, file.name), 'utf8'), file.name).not.toContain('TICKETS SOLD');
});

test('a build stops at a folder that is not there, naming the call', async () => {
	const root = await app({ ...SHOWS, 'pages/index.tsui': folderPage('../content/show').replace(/^import type.*\n/m, 'type Show = { city: string };\n') });
	const error = await buildFixture({ root }).then(
		() => undefined,
		(thrown: Error) => thrown,
	);
	expect(error?.message).toContain('MARKLESS_FILES_FOLDER_NOT_FOUND: files("../content/show") leads to no folder.');
	expect(error?.message).toContain('pages/index.tsui:4:');
});

test.each(['/', '/shared'])('the dev server follows each change in the folder, and %s shows it', async (path) => {
	const root = await app();
	const dev = await startFixtureDev(root, { tsconfigPaths: true });
	cleanups.push(() => dev.close());
	const page = await browser.newPage();
	cleanups.push(() => page.close());
	await page.goto(dev.origin + path);
	const shows = async (...cities: string[]) =>
		expect
			.poll(() => page.locator('main li').allTextContents(), { timeout: 20_000, message: dev.output() })
			.toEqual(cities);
	const save = async (file: string, text: string, told: (file: string) => void) => {
		await writeFile(join(root, file), text);
		told(join(root, file));
	};
	await shows('Bergen', 'Oslo', 'Turku');
	for (const named of ['package-name', 'tsconfig-name'])
		expect(await (await fetch(`${dev.origin}/${named}`, { headers: { accept: 'text/html' } })).text()).toContain('<li>Turku');

	await save('content/shows/oslo.md', show('Oslo twice', '2026-03-01'), dev.changed);
	await shows('Bergen', 'Oslo twice', 'Turku');

	await save('content/shows/aarhus.md', show('Aarhus', '2026-04-01'), dev.added);
	await shows('Aarhus', 'Bergen', 'Oslo twice', 'Turku');

	await rm(join(root, 'content/shows/turku.md'));
	await dev.removed(join(root, 'content/shows/turku.md'));
	await shows('Aarhus', 'Bergen', 'Oslo twice');

	// The fix is saved while the page that shows the error is loading, before it can hear of any save.
	let connect = () => {};
	const held = new Promise<void>((done) => (connect = done));
	await page.route('**/@vite/client', async (route) => {
		await held;
		await route.continue();
	});
	const loading = page.waitForRequest('**/@vite/client');
	await save('content/shows/oslo.md', '---\ncity: [Oslo\n---\n', dev.changed);
	await loading;
	expect(dev.output()).toContain('MARKLESS_FILES_DETAILS_UNREADABLE');
	await save('content/shows/oslo.md', show('Oslo', '2026-03-01'), dev.changed);
	await expect
		.poll(async () => (await fetch(dev.origin + path, { headers: { accept: 'text/html' } })).text(), { timeout: 20_000 })
		.toContain('<li>Oslo<');
	connect();
	await shows('Aarhus', 'Bergen', 'Oslo');
	// A file deeper down or of another kind is not part of the list.
	await mkdir(join(root, 'content/shows/old'));
	await save('content/shows/old/lund.md', show('Lund', '2025-01-01'), dev.added);
	await save('content/shows/notes.txt', 'Lund', dev.added);
	await shows('Aarhus', 'Bergen', 'Oslo');
});

test('an item is one object and keeps every detail in the dev server too', async () => {
	const root = await app();
	const dev = await startFixtureDev(root, { tsconfigPaths: true });
	cleanups.push(() => dev.close());
	const page = await browser.newPage();
	cleanups.push(() => page.close());
	await keepsOneObject(page, dev.origin);
	await readsEveryName(page, dev.origin);
});

const note = (title: string) => `---\ntitle: ${title}\n---\n\n# ${title} page\n`;
const PAGES_AND_FOLDERS: Record<string, string> = {
	'content/shows/oslo.md': show('Oslo', '2026-03-01'),
	'content/later/.keep': '',
	'pages/notes/one.md': note('One'),
	'pages/notes/two.mdx': note('Two'),
	'notes.ts': `import { files } from '@markless/core';
type Note = { title: string };
export const notes = files<Note>('./pages/notes');
`,
	'pages/index.tsui': `import { files } from '@markless/core';
import { notes } from '../notes.ts';
type Show = { city: string };
export default function Home() @{
	const shows = files<Show>('../content/shows');
	const later = files<Show>('../content/later');
	<main>
		<ul>@for (const note of notes; key note.fileName) { <li>{note.title}</li> }</ul>
		<ol>@for (const show of [...shows, ...later]; key show.fileName) { <li>{show.city}</li> }</ol>
	</main>
}
`,
};

test('a built app lists a folder of .md pages and serves each page, beside a folder that is no page', async () => {
	const root = await app(PAGES_AND_FOLDERS);
	await buildFixture({ root });
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'));
	cleanups.push(() => server.close());
	const page = await browser.newPage();
	cleanups.push(() => page.close());
	await page.goto(server.origin);
	expect(await page.locator('main li').allTextContents()).toEqual(['One', 'Two', 'Oslo']);
	for (const [name, title] of [['one', 'One'], ['two', 'Two']]) {
		await page.goto(`${server.origin}/notes/${name}`);
		expect(await page.locator('h1').textContent()).toBe(`${title} page`);
	}
	const posts = await fetch(`${server.origin}/content/shows/oslo`, { headers: { accept: 'text/html' } });
	expect(posts.status).toBe(404);
});

test('an edit of a listed page reaches the page itself and the open page that lists it', async () => {
	const root = await app(PAGES_AND_FOLDERS);
	const dev = await startFixtureDev(root);
	cleanups.push(() => dev.close());
	const open = async (path: string) => {
		const page = await browser.newPage();
		cleanups.push(() => page.close());
		await page.goto(dev.origin + path);
		return page;
	};
	const home = await open('/');
	const one = await open('/notes/one');
	const two = await open('/notes/two');
	const lists = (...titles: string[]) =>
		expect.poll(() => home.locator('main li').allTextContents(), { timeout: 20_000, message: dev.output() }).toEqual(titles);
	const heads = (page: typeof home, text: string) =>
		expect.poll(() => page.locator('h1').textContent(), { timeout: 20_000, message: dev.output() }).toBe(text);
	await lists('One', 'Two', 'Oslo');
	await heads(one, 'One page');
	await heads(two, 'Two page');

	await writeFile(join(root, 'pages/notes/one.md'), note('First'));
	dev.changed(join(root, 'pages/notes/one.md'));
	await lists('First', 'Two', 'Oslo');
	await heads(one, 'First page');

	await writeFile(join(root, 'pages/notes/two.mdx'), note('Second'));
	dev.changed(join(root, 'pages/notes/two.mdx'));
	await lists('First', 'Second', 'Oslo');
	await heads(two, 'Second page');

	await writeFile(join(root, 'content/later/turku.md'), show('Turku', '2026-05-01'));
	dev.added(join(root, 'content/later/turku.md'));
	await lists('First', 'Second', 'Oslo', 'Turku');
});
