import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { FIRST_LOAD_BYTES_META } from '../../../bundler/src/build-time-setup/stored-setup-runtime.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A page that reads a stored result it may fetch or compute carries the bytes its route loads before its first input,
// so the page prices a fetch behind its own downloads; a page that reads none carries nothing.

vi.setConfig({ testTimeout: 120_000, hookTimeout: 300_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');

const ROADS = (() => {
	const nodes = 480;
	const edges: [number, number, number][] = [];
	for (let i = 0; i < nodes; i++)
		for (let j = 1; j <= 4; j++) edges.push([i, (i * 7 + j * 31) % nodes, 1 + (Math.imul(i * 4 + j, 2654435761) >>> 22)]);
	return { nodes, edges };
})();

async function travelTimes(unit: string) {
	const roads = (await (await fetch('/roads.json')).json()) as { nodes: number; edges: [number, number, number][] };
	const n = roads.nodes;
	const times = new Uint16Array(n * n).fill(65535);
	for (let i = 0; i < n; i++) times[i * n + i] = 0;
	for (const [a, b, w] of roads.edges)
		if (w < times[a * n + b]!) {
			times[a * n + b] = w;
			times[b * n + a] = w;
		}
	for (let k = 0; k < n; k++)
		for (let i = 0; i < n; i++) {
			const toK = times[i * n + k]!;
			if (toK === 65535) continue;
			for (let j = 0; j < n; j++) {
				const via = toK + times[k * n + j]!;
				if (via < times[i * n + j]!) times[i * n + j] = via;
			}
		}
	return { unit, times };
}

const FILES: Record<string, string> = {
	'public/roads.json': JSON.stringify(ROADS),
	'lib/roads.ts': `export ${travelTimes.toString()}\n`,
	'lib/open.ts': [
		'import { travelTimes } from "./roads.ts";',
		'export async function openRoads(from: number) {',
		'\tconst { times } = await travelTimes("minutes");',
		'\treturn times[from]!;',
		'}',
	].join('\n'),
	'pages/index.tsrx': [
		'import { state } from "@markless/core";',
		'export default function Home() @{',
		'\tlet count = state(0);',
		'\t<main><button type="button" onClick={() => (count = count + 1)}>Count {count}</button></main>',
		'}',
	].join('\n'),
	'pages/roads.tsrx': [
		'import { state } from "@markless/core";',
		'import { openRoads } from "../lib/open.ts";',
		'export default function Roads() @{',
		'\tlet shown = state(0);',
		'\t<main><button id="open" type="button" onClick={async () => (shown = await openRoads(shown + 1))}>Open</button><output>{shown}</output></main>',
		'}',
	].join('\n'),
};

async function writeApp(): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-build-results-first-load-')));
	for (const dir of ['pages', 'lib', 'public', 'node_modules/@markless'])
		await mkdir(join(root, dir), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	for (const [file, source] of Object.entries(FILES)) await writeFile(join(root, file), source);
	return root;
}

const firstLoadBytes = (html: string) =>
	html.match(new RegExp(`<meta name="${FIRST_LOAD_BYTES_META}" content="(\\d+)"`))?.[1];

describe("a route's first-load bytes, for the stored results it may fetch or compute", () => {
	let root: string | undefined;
	let server: BuiltServer | undefined;
	beforeAll(async () => {
		root = await writeApp();
		await buildFixture({ root });
		server = await startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root });
	});
	afterAll(async () => {
		await server?.close();
		if (root) await rm(root, { recursive: true, force: true });
	});

	test('the page that reads one carries the bytes its route loads before its first input', async () => {
		const html = await (await fetch(`${server!.origin}/roads`)).text();
		expect(Number(firstLoadBytes(html))).toBeGreaterThan(1000);
	});

	test('a page that reads none carries nothing', async () => {
		const html = await (await fetch(server!.origin)).text();
		expect(html).not.toContain(FIRST_LOAD_BYTES_META);
	});
});
