import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { buildFixture } from '../../router/test/support/fixture-build.ts';
import { marklessBuildManifestPath } from '../src/build/build-manifests.ts';
import type { ByteAttribution } from '../src/build/byte-attribution.ts';
import { MARKLESS_BYTE_ATTRIBUTION } from '../src/build/chunking.ts';

// What the widgets around a part drawn later hand down is looked up by code of its own, which only an app with such a part ships.
const field = `import { element, shared, state } from '@markless/core';

const field = shared(() => {
	const own = state({ name: 'one' });
	const input = element<HTMLInputElement | undefined>();
	const help = element<HTMLElement | undefined>();
	return { ...own, input, help };
}, { scope: 'subtree' });

export function Root({ children }) @{
	const own = field();
	<div data-root={own.name}>{children}</div>
}

export function Input() @{
	const own = field();
	<input el={own.input} aria-describedby={own.help} />
}

export function Help({ children }) @{
	const own = field();
	<p el={own.help}>{children}</p>
}

export function App() @{
	<p>beside</p>
}
`;
const app = (inside: string) => `import { state } from '@markless/core';
import { Help, Input, Root } from './field.tsui';

export function App() @{
	let rows = state([{ id: 'a' }]);
	let open = state(false);
	<main>
		<button onClick={() => { rows = [...rows, { id: 'b' }]; open = true; }}>add</button>
		<Root><Input />${inside}</Root>
	</main>
}
`;

const cases = [
	['a part in an @if', '@if (open) { <Help>late</Help> }', 1],
	['a part in a list row', '<ul>@for (const row of rows; key row.id) { <li><Help>{row.id}</Help></li> }</ul>', 1],
	['no part in its @if', '<Help>there</Help>@if (open) { <p>late</p> }', 0],
	['a whole widget in its @if', '@if (open) { <Root><Input /><Help>late</Help></Root> }', 0],
] as const;

const packagesRoot = resolve(import.meta.dirname, '../..');
const roots: string[] = [];
const holding = new Map<string, number>();

// Builds the app and counts the browser files that hold the lookup.
async function filesWithLookup(inside: string): Promise<number> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-parts-drawn-later-')));
	roots.push(root);
	await mkdir(join(root, 'src'), { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const name of ['bundler', 'core'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	await writeFile(join(root, 'package.json'), '{"name":"parts-drawn-later","type":"module"}');
	await writeFile(
		join(root, 'vite.config.ts'),
		"import { markless } from '@markless/bundler/vite';\n\nexport default { plugins: [markless()] };\n",
	);
	await writeFile(join(root, 'index.html'), '<div id="app"></div>\n<script type="module" src="/src/main.ts"></script>\n');
	await writeFile(
		join(root, 'src/main.ts'),
		"import { render } from '@markless/core';\nimport { App } from './app.tsui';\n\nawait render(App, { target: document.querySelector('#app')! });\n",
	);
	await writeFile(join(root, 'src/field.tsui'), field);
	await writeFile(join(root, 'src/app.tsui'), app(inside));
	await buildFixture({ root, configFile: join(root, 'vite.config.ts') });
	const { chunks } = JSON.parse(
		await readFile(marklessBuildManifestPath(join(root, 'dist'), MARKLESS_BYTE_ATTRIBUTION), 'utf8'),
	) as ByteAttribution;
	const files = Object.values(chunks);
	expect(files).not.toEqual([]);
	return files.filter(({ modules }) => modules.some(([, key]) => key === 'web/fns/stands-in')).length;
}

beforeAll(async () => {
	for (const [shape, inside] of cases) holding.set(shape, await filesWithLookup(inside));
}, 240_000);

afterAll(async () => {
	await Promise.all(roots.map((path) => rm(path, { force: true, recursive: true })));
});

test.each(cases)('an app whose widget holds %s ships the lookup only then', (shape, _inside, files) => {
	expect(holding.get(shape)).toBe(files);
});
