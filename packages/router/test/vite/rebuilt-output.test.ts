import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'pathe';
import { expect, onTestFinished, test } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';

const packagesRoot = resolve(import.meta.dirname, '../../..');
// Long enough work over a known argument that the build runs it and reports the call.
const WORK = `export function departedTotal(seed: number) {
	let total = 0;
	for (let step = 0; step < 3_000_000; step++) total = (total + ((step * seed) % 97)) % 1_000_003;
	return { seed, total };
}`;
const DEPARTED = `import { departedTotal } from '../lib/departed-work.ts';
import Shared from '../lib/shared.tsui';
export default function Departed() @{
	const sum = departedTotal(7);
	<main><h1>departed-heading {sum.total}</h1><Shared label="departed-label" /></main>
}`;
const KEPT = `import Shared from '../lib/shared.tsui';
export default function Home() @{
	<main><h1>kept-heading</h1><Shared label="kept-label" /></main>
}`;
const SHARED = `import { state } from '@markless/core';
export default function Shared({ label }: { label: string }) @{
	let count = state(0);
	<button type="button" onClick={() => (count = count + 1)}>{label} {count}</button>
}`;

async function app(): Promise<string> {
	const root = await mkdtemp(join(tmpdir(), 'markless-rebuilt-'));
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	await mkdir(join(root, 'pages'));
	await mkdir(join(root, 'lib'));
	await writeFile(join(root, 'package.json'), '{"name":"rebuilt","type":"module"}');
	await writeFile(join(root, 'lib/departed-work.ts'), WORK);
	await writeFile(join(root, 'lib/shared.tsui'), SHARED);
	await writeFile(join(root, 'pages/index.tsui'), KEPT);
	await writeFile(join(root, 'pages/departed.tsui'), DEPARTED);
	return root;
}

/** Every file a build left, by its path, without the app's sources and packages. */
async function output(root: string): Promise<Map<string, string>> {
	const files = (await readdir(root, { recursive: true, withFileTypes: true }))
		.filter((entry) => entry.isFile())
		.map((entry) => relative(root, join(entry.parentPath, entry.name)))
		.filter((file) => !/^(?:node_modules|pages|lib|package\.json|vite\.config|[^/]+\.html$)/.test(file))
		.toSorted();
	return new Map(
		await Promise.all(
			files.map(async (file) => [file, await readFile(join(root, file), 'utf8')] as const),
		),
	);
}

const naming = (files: ReadonlyMap<string, string>) =>
	[...files].flatMap(([file, text]) => (`${file} ${text}`.includes('departed') ? [file] : []));

const report = async (root: string) =>
	readFile(join(root, 'markless/build/build-time-setup.json'), 'utf8');

test('a second build after a page is removed leaves nothing of it', async () => {
	const root = await app();
	await buildFixture({ root });
	expect(naming(await output(root))).not.toEqual([]);
	await rm(join(root, 'pages/departed.tsui'));
	await buildFixture({ root });
	expect(naming(await output(root))).toEqual([]);
}, 120_000);

test('a client-only build leaves nothing of a removed page either, though nothing empties the folder of its build facts', async () => {
	const root = await app();
	const html = (page: string) =>
		`<div id="app"></div><script type="module">import { render } from '@markless/core'; import Page from '/pages/${page}.tsui'; render(Page, document.getElementById('app'));</script>`;
	await writeFile(join(root, 'index.html'), html('index'));
	await writeFile(join(root, 'departed.html'), html('departed'));
	await writeFile(
		join(root, 'vite.config.ts'),
		`import { readdirSync } from 'node:fs';
import { markless } from '@markless/core/vite';
const input = readdirSync(import.meta.dirname).filter((file) => file.endsWith('.html'));
// One plugin instance for the whole build, as a plain vite build has.
const builder = { sharedConfigBuild: true };
export default { plugins: [markless()], builder, build: { rolldownOptions: { input } } };
`,
	);
	const build = { root, configFile: join(root, 'vite.config.ts') };
	await buildFixture(build);
	const first = await output(root);
	expect(naming(first)).toContain('markless/build/build-time-setup.json');
	expect(await report(root)).toContain('departedTotal');

	await rm(join(root, 'pages/departed.tsui'));
	await rm(join(root, 'departed.html'));
	await buildFixture(build);
	expect(naming(await output(root))).toEqual([]);
	expect(await report(root)).toBe('');
}, 120_000);
