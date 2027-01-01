import { mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { chromium, type Browser } from '@playwright/test';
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

const rows = '<ul>@for (const show of shows; key show.name) { <li>{show.frontmatter.city}</li> }</ul>';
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
type Listed = readonly { readonly name: string; readonly frontmatter: Show }[];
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
		<ul>@for (const show of shows.filter((each) => each.frontmatter.city.includes(word)); key show.name) { <li>{show.frontmatter.city}</li> }</ul>
	</main>
}
`,
	'pages/shared.tsui': `import { state } from '@markless/core';
import { shows } from '../shows.ts';
export default function Tour() @{
	let few = state(false);
	<main>
		<button onClick={() => { few = !few; }}>Few</button>
		<ul>@for (const show of few ? shows.slice(0, 1) : shows; key show.name) { <li>{show.frontmatter.city}</li> }</ul>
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
	'pages/package-name.tsui': folderPage('#content/shows'),
	'pages/tsconfig-name.tsui': folderPage('@shows/shows'),
};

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

	await save('content/shows/oslo.md', '---\ncity: [Oslo\n---\n', dev.changed);
	await expect.poll(() => dev.output(), { timeout: 20_000 }).toContain('MARKLESS_FILES_DETAILS_UNREADABLE');
	await save('content/shows/oslo.md', show('Oslo', '2026-03-01'), dev.changed);
	await page.goto(dev.origin + path);
	await shows('Aarhus', 'Bergen', 'Oslo');
	// A file deeper down or of another kind is not part of the list.
	await mkdir(join(root, 'content/shows/old'));
	await save('content/shows/old/lund.md', show('Lund', '2025-01-01'), dev.added);
	await save('content/shows/notes.txt', 'Lund', dev.added);
	await shows('Aarhus', 'Bergen', 'Oslo');
});
