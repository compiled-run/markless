import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { afterAll, expect, test } from 'vitest';
import type { ByteAttribution } from '../../../bundler/src/build/byte-attribution.ts';
import { marklessBuildManifestPath } from '../../../bundler/src/build/build-manifests.ts';
import { MARKLESS_BYTE_ATTRIBUTION } from '../../../bundler/src/build/chunking.ts';
import { buildFixture, buildFixtureOutput } from '../support/fixture-build.ts';

// The data docs' loader: two pages call it with no arguments, and its server half reaches a package that imports
// Node built-ins across several files, so the build's analysis resolves many of them at once.

const packagesRoot = resolve(import.meta.dirname, '../../..');
const PARTS = ['clock', 'disk', 'host', 'lock', 'log', 'pool', 'queue', 'store'];

const loaderPage = (name: string) =>
	[
		'import { computed, state } from "@markless/core";',
		'import { load } from "../lib/load.ts";',
		`export default function ${name}() @{`,
		'\tlet again = state(0);',
		'\tconst result = computed(async () => {',
		'\t\tagain;',
		'\t\treturn load();',
		'\t});',
		'\t<main>',
		'\t\t@try {',
		'\t\t\t<pre>{JSON.stringify(result)}</pre>',
		'\t\t} @pending {',
		'\t\t\t<p>Loading</p>',
		'\t\t} @catch (error) {',
		'\t\t\t<p>{error.message}</p>',
		'\t\t}',
		'\t\t<button onClick={() => again++}>Again</button>',
		'\t</main>',
		'}',
	].join('\n');

const SHARED: Record<string, string> = {
	'lib/load.ts': [
		'export async function load(): Promise<unknown> {',
		'\tif (import.meta.env.SSR) {',
		'\t\tconst { count } = await import("../server/counter.ts");',
		'\t\treturn count();',
		'\t}',
		'\tconst response = await fetch("/api/count");',
		'\treturn response.json();',
		'}',
	].join('\n'),
	'server/counter.ts': [
		'import { openCounter } from "node-counter";',
		'const counter = openCounter();',
		'export async function count() {',
		'\treturn counter.next();',
		'}',
	].join('\n'),
	'node_modules/node-counter/package.json': JSON.stringify({
		name: 'node-counter',
		version: '1.0.0',
		type: 'module',
		main: 'index.js',
	}),
	'node_modules/node-counter/index.js': [
		...PARTS.map((part) => `import { ${part} } from "./${part}.js";`),
		'export function openCounter() {',
		'\tlet value = 0;',
		`\treturn { next: () => ++value, parts: [${PARTS.join(', ')}].map((part) => part()) };`,
		'}',
	].join('\n'),
	...Object.fromEntries(
		PARTS.map((part, index) => [
			`node_modules/node-counter/${part}.js`,
			[
				'import fs from "fs";',
				'import os from "os";',
				'import path from "path";',
				`export const ${part} = () => [fs.existsSync("/"), os.hostname(), path.join("a", "${index}")];`,
			].join('\n'),
		]),
	),
};

const roots: string[] = [];

async function app(files: Record<string, string>): Promise<string> {
	const root = await mkdtemp(join(tmpdir(), 'markless-server-half-'));
	roots.push(root);
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	for (const [file, source] of Object.entries({ ...SHARED, ...files })) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	return root;
}

afterAll(async () => {
	for (const root of roots) await rm(root, { recursive: true, force: true });
});

test('two pages calling the split loader build, and no browser chunk holds its server half', async () => {
	const root = await app({
		'pages/index.tsui': loaderPage('Home'),
		'pages/second.tsui': loaderPage('Second'),
	});
	await buildFixture({ root });
	const attribution = JSON.parse(
		await readFile(
			marklessBuildManifestPath(join(root, '.output/public'), MARKLESS_BYTE_ATTRIBUTION),
			'utf8',
		),
	) as ByteAttribution;
	const shipped = Object.values(attribution.chunks).flatMap((chunk) =>
		chunk.modules.map(([, module]) => module),
	);
	expect(shipped).toContain('lib/load.ts');
	expect(shipped).not.toContain('server/counter.ts');
	expect(shipped).not.toContain('npm:node-counter');
}, 240_000);

test('a page whose server code never reaches the browser builds without a word about its Node imports', async () => {
	const root = await app({
		'server/teas.ts': [
			'import { readFile } from "node:fs/promises";',
			'export const teas = async () => JSON.parse(await readFile("data/teas.json", "utf8"));',
		].join('\n'),
		'pages/index.tsui': [
			'import { computed } from "@markless/core";',
			'import { teas } from "../server/teas.ts";',
			'export default function Home() @{',
			'\tconst found = computed(async () => teas());',
			'\t<main>',
			'\t\t@try {',
			'\t\t\t<p>{found.length}</p>',
			'\t\t} @catch (error) {',
			'\t\t\t<p>{error.message}</p>',
			'\t\t}',
			'\t</main>',
			'}',
		].join('\n'),
		'pages/second.tsui': loaderPage('Second'),
	});
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		expect(await buildFixtureOutput({ root, logLevel: 'warn' })).not.toContain('externalized');
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
}, 240_000);

test('a page that imports a Node package at the top, outside server/, still fails, naming the chain to the built-in', async () => {
	const root = await app({
		'lib/open.ts': [
			'import { openCounter } from "node-counter";',
			'export const count = async () => openCounter().next();',
		].join('\n'),
		'pages/index.tsui': [
			'import { count } from "../lib/open.ts";',
			'export default function Wrong() @{',
			'\t<button onClick={async () => console.log(await count())}>Count</button>',
			'}',
		].join('\n'),
	});
	const message = await buildFixture({ root }).then(
		() => '',
		(error: Error) => error.message,
	);
	expect(message).toContain('MARKLESS_NODE_IN_BROWSER');
	expect(message).toContain('→ lib/open.ts');
	expect(message).toContain('→ node_modules/node-counter/index.js');
}, 240_000);
