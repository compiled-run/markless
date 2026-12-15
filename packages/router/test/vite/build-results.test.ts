import {
	mkdir,
	mkdtemp,
	readFile,
	readdir,
	realpath,
	rm,
	symlink,
	writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { crc32, deflateSync } from 'node:zlib';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { marklessBuildManifestPath } from '../../../bundler/src/build/build-manifests.ts';
import {
	MARKLESS_ASSETS,
	MARKLESS_BUILD_TIME_SETUP_REPORT,
} from '../../../bundler/src/build/chunking.ts';
import { FILE_FETCHED, type TrackedFilesRecord } from '../../../bundler/src/build/tracked-files.ts';
import { FIRST_LOAD_BYTES_META } from '../../../bundler/src/build-time-setup/stored-setup-runtime.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev } from '../support/fixture-dev.ts';

// Calls in a .tsrx page whose arguments the build knows run at build time; the browser reads their stored results
// wherever the compiler put the call (component body, computed, handler, attach), and the server render runs the call
// as written, in the engine the build checked it in, so both show one value.

vi.setConfig({ testTimeout: 60_000, hookTimeout: 300_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');

// One row of the table the calls read: a chunk that holds it ships the table, so setup would run in the browser.
const TABLE_MARK = 987_654_321;
const ROWS = Array.from({ length: 20_000 }, (_, index) => (index === 12_345 ? TABLE_MARK : (index * 7919) % 100_003));
// The sync calls read no file, so they are stored for their counted work: 110 passes over the table clear the floor.
const PASSES = 110;

const tableTotal = (seed: number) => {
	let total = 0;
	for (let pass = 0; pass < PASSES; pass++)
		for (const row of ROWS) total = (total + ((row * seed + pass) % 97)) % 1_000_003;
	return total;
};

const wordCount = (seed: number, word: number) =>
	ROWS.filter((row) => (row * seed) % 64 === word).length;

const FILES: Record<string, string> = {
	'public/table.json': JSON.stringify({ rows: ROWS }),
	'lib/prepare.ts': [
		`const ROWS = [${ROWS.join(', ')}];`,
		'export function tableTotal(seed: number) {',
		'\tlet total = 0;',
		`\tfor (let pass = 0; pass < ${PASSES}; pass++)`,
		'\t\tfor (const row of ROWS) total = (total + ((row * seed + pass) % 97)) % 1_000_003;',
		'\treturn { seed, total };',
		'}',
		'export async function wordCounts(seed: number) {',
		'\tconst table = (await (await fetch("/table.json")).json()) as { rows: number[] };',
		'\tconst counts = new Uint32Array(64);',
		'\tfor (const row of table.rows) counts[(row * seed) % 64]! += 1;',
		'\treturn { seed, counts };',
		'}',
	].join('\n'),
	'pages/index.tsrx': [
		'import { state } from "@markless/core";',
		'export default function Home() @{',
		'\tlet count = state(0);',
		'\t<main><button type="button" onClick={() => (count = count + 1)}>Count {count}</button></main>',
		'}',
	].join('\n'),
	'pages/board.tsrx': [
		'import { computed, state } from "@markless/core";',
		'import { tableTotal, wordCounts } from "../lib/prepare.ts";',
		'const SEED = 7;',
		'const STEP = 3;',
		'function doubled(seed: number) {',
		'\treturn { twice: tableTotal(seed).total * 2 };',
		'}',
		'export default function Board() @{',
		'\tlet count = state(0);',
		'\tlet open = state(false);',
		'\tlet words = state("");',
		'\tconst table = tableTotal(SEED);',
		'\tconst plus = computed(() => tableTotal(STEP).total + count);',
		'\t<main>',
		'\t\t<p id="body">{table.total}</p>',
		'\t\t<p id="computed">{plus}</p>',
		'\t\t<button id="more" type="button" onClick={() => (count = count + 1)}>More</button>',
		'\t\t<button id="open" type="button" onClick={() => (open = !open)}>Open</button>',
		'\t\t@if (open) {',
		'\t\t\t<p id="late">{table.total}</p>',
		'\t\t}',
		'\t\t<button id="words" type="button" onClick={async () => { const index = await wordCounts(5); words = String(index.counts[1]); }}>Words {words}</button>',
		'\t\t<output id="attached" attach={(element: HTMLElement) => { element.textContent = String(doubled(11).twice); }} />',
		'\t</main>',
		'}',
	].join('\n'),
};

type Expected = {
	readonly body: number;
	readonly computed: number;
	readonly words: number;
	readonly attached: number;
};
type App = { readonly root: string; readonly server: BuiltServer; readonly expected: Expected };

async function writeApp(): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-build-results-')));
	for (const dir of ['pages', 'lib', 'public', 'node_modules/@markless'])
		await mkdir(join(root, dir), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	for (const [file, source] of Object.entries(FILES)) await writeFile(join(root, file), source);
	return root;
}

function expectedValues(): Expected {
	return {
		body: tableTotal(7),
		computed: tableTotal(3),
		words: wordCount(5, 1),
		attached: tableTotal(11) * 2,
	};
}

async function outputFiles(dir: string): Promise<string[]> {
	const entries = await readdir(dir, { withFileTypes: true });
	const nested = await Promise.all(
		entries.map((entry) =>
			entry.isDirectory() ? outputFiles(join(dir, entry.name)) : [join(dir, entry.name)],
		),
	);
	return nested.flat();
}

async function buildManifest<T>(app: App, file: string): Promise<T> {
	const publicDir = join(app.root, '.output/public');
	return JSON.parse(await readFile(marklessBuildManifestPath(publicDir, file), 'utf8')) as T;
}

type Report = {
	readonly calls: ReadonlyArray<{
		readonly call: string;
		readonly chosen: false | 'file' | 'inline';
		readonly reasons: ReadonlyArray<{ readonly text: string }>;
	}>;
};

describe('calls the build runs in a .tsrx page', () => {
	let app: App | undefined;
	let browser: Browser | undefined;
	beforeAll(async () => {
		const root = await writeApp();
		await buildFixture({ root });
		browser = await launchBrowser(chromium);
		app = {
			root,
			server: await startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root }),
			expected: expectedValues(),
		};
	});
	afterAll(async () => {
		await browser?.close();
		await app?.server.close();
		if (app) await rm(app.root, { recursive: true, force: true });
	});

	test('the build stores each call wherever it sits, and no browser chunk carries the setup code', async () => {
		const report = await buildManifest<Report>(app!, MARKLESS_BUILD_TIME_SETUP_REPORT);
		const chosen = Object.fromEntries(
			report.calls.map(({ call, chosen }) => [call.replace(/ in .*/, ''), chosen]),
		);
		expect(chosen).toMatchObject({
			'tableTotal(7)': 'inline',
			'tableTotal(3)': 'inline',
			'wordCounts(5)': 'file',
			'doubled(11)': 'inline',
		});
		const chunks = join(app!.root, '.output/public/build');
		for (const chunk of (await readdir(chunks)).filter((name) => name.endsWith('.js'))) {
			const code = await readFile(join(chunks, chunk), 'utf8');
			expect(code).not.toContain(String(TABLE_MARK));
		}
	});

	test('the server render and the browser read one value: the body, its arm, a computed and attach', async () => {
		const { expected, server } = app!;
		const html = await (await fetch(`${server.origin}/board`)).text();
		expect(html).toContain(`<p id="body">${expected.body}</p>`);
		const context = await browser!.newContext();
		try {
			const tab = await context.newPage();
			await tab.goto(`${server.origin}/board`, { waitUntil: 'load' });
			await expect
				.poll(() => tab.locator('#attached').textContent())
				.toBe(String(expected.attached));
			await tab.click('#open');
			await expect.poll(() => tab.locator('#late').textContent()).toBe(String(expected.body));
			await tab.click('#more');
			await expect
				.poll(() => tab.locator('#computed').textContent())
				.toBe(String(expected.computed + 1));
		} finally {
			await context.close();
		}
	});

	test("a handler's stored result is a file fetched with that handler's code, never at load", async () => {
		const { expected, server } = app!;
		const record = await buildManifest<TrackedFilesRecord>(app!, MARKLESS_ASSETS);
		const result = record.files.find((file) => file.file.endsWith('.bin'))!;
		const words = result.usedBy.find(({ kind }) => kind === 'action')!;
		expect(result.firstLoadBytes['pages/board.tsrx']).toBe(0);
		expect(result.fetched['pages/board.tsrx']).toContain(
			`${FILE_FETCHED.intent}${words.consumer}`,
		);
		expect(result.fetched['pages/board.tsrx']).not.toContain(FILE_FETCHED.headPreload);
		const context = await browser!.newContext();
		try {
			const tab = await context.newPage();
			await tab.addInitScript(() =>
				Object.defineProperty(navigator, 'connection', {
					value: { saveData: true, effectiveType: '4g' },
				}),
			);
			const requests: string[] = [];
			tab.on('request', (request) => requests.push(new URL(request.url()).pathname));
			await tab.goto(`${server.origin}/board`, { waitUntil: 'networkidle' });
			expect(requests).not.toContain(`/${result.emitted}`);
			await tab.hover('#words');
			await expect.poll(() => requests.includes(`/${result.emitted}`)).toBe(true);
			await tab.click('#words');
			await expect
				.poll(() => tab.locator('#words').textContent())
				.toBe(`Words ${expected.words}`);
			expect(requests.filter((path) => path === `/${result.emitted}`)).toHaveLength(1);
		} finally {
			await context.close();
		}
	});

	test('an app no route of which may fetch or compute a result ships no first-load pricing, server or client', async () => {
		const files = await outputFiles(join(app!.root, '.output'));
		expect(files.some((file) => file.endsWith('ssr.mjs'))).toBe(true);
		for (const file of files)
			expect(await readFile(file, 'utf8'), file).not.toContain(FIRST_LOAD_BYTES_META);
	});

	test('a page with no such call loads nothing of this feature', async () => {
		const record = await buildManifest<TrackedFilesRecord>(app!, MARKLESS_ASSETS);
		const results = new Set(record.files.map((file) => `/${file.emitted}`));
		const context = await browser!.newContext();
		try {
			const tab = await context.newPage();
			const scripts: string[] = [];
			tab.on('request', (request) => scripts.push(new URL(request.url()).pathname));
			await tab.goto(app!.server.origin, { waitUntil: 'networkidle' });
			await tab.click('button');
			await expect.poll(() => tab.locator('button').textContent()).toBe('Count 1');
			expect(scripts.filter((path) => results.has(path))).toEqual([]);
			const loaded = await Promise.all(
				scripts
					.filter((path) => path.endsWith('.js'))
					.map(async (path) => (await fetch(`${app!.server.origin}${path}`)).text()),
			);
			for (const code of loaded) expect(code).not.toContain('MARKLESS_BUILD_RESULT_MISSING');
		} finally {
			await context.close();
		}
	});
});

test('the dev server runs each call as written, so an edit is never answered with an older result', async () => {
	const root = await writeApp();
	const dev = await startFixtureDev(root);
	try {
		const page = await (await fetch(`${dev.origin}/pages/board.tsrx?import`)).text();
		expect(page).not.toContain('markless:build-result');
		expect(page).toContain('tableTotal');
	} finally {
		await dev.close();
		await rm(root, { recursive: true, force: true });
	}
});

const ROADS = (() => {
	const nodes = 480;
	const edges: [number, number, number][] = [];
	for (let i = 0; i < nodes; i++)
		for (let j = 1; j <= 4; j++)
			edges.push([i, (i * 7 + j * 31) % nodes, 1 + (Math.imul(i * 4 + j, 2654435761) >>> 22)]);
	return { nodes, edges };
})();

async function travelTimes(unit: string) {
	const roads = (await (await fetch('/roads.json')).json()) as {
		nodes: number;
		edges: [number, number, number][];
	};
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

const FIRST_LOAD_FILES: Record<string, string> = {
	'lib/first-load/roads.ts': `export ${travelTimes.toString()}\n`,
	'lib/first-load/open.ts': [
		'import { travelTimes } from "./roads.ts";',
		'export async function openRoads(from: number) {',
		'\tconst { times } = await travelTimes("minutes");',
		'\treturn times[from]!;',
		'}',
	].join('\n'),
	'pages/roads.tsrx': [
		'import { state } from "@markless/core";',
		'import { openRoads } from "../lib/first-load/open.ts";',
		'export default function Roads() @{',
		'\tlet shown = state(0);',
		'\t<main><button id="open" type="button" onClick={async () => (shown = await openRoads(shown + 1))}>Open</button><output>{shown}</output></main>',
		'}',
	].join('\n'),
};

// Two unrelated workers: one posts a size picked by a conditional, the other a mode the page checks against a list and
// hands through a parameter. Each worker's handler calls a pure function with the message's field.
const TILE_ROWS = Array.from({ length: 20_000 }, (_, index) => (index * 104_729) % 65_521);
const tileSum = (size: number) => {
	let total = 0;
	for (let pass = 0; pass < PASSES; pass++)
		for (const row of TILE_ROWS) total = (total + ((row ^ (size + pass)) % 251)) % 1_000_033;
	return { size, total };
};
const MODES = ['walk', 'bike'];
const pathCount = (mode: string) => {
	const step = mode === 'bike' ? 3 : 1;
	let paths = 0;
	for (let pass = 0; pass < PASSES; pass++)
		for (const row of ROWS) paths = (paths + ((row >> step) % 89) + pass) % 999_983;
	return paths;
};

const WORKER_FILES: Record<string, string> = {
	'lib/tiles.ts': [
		`const TILE_ROWS = [${TILE_ROWS.join(', ')}];`,
		`export function tileSum(size: number) {`,
		'\tlet total = 0;',
		`\tfor (let pass = 0; pass < ${PASSES}; pass++)`,
		'\t\tfor (const row of TILE_ROWS) total = (total + ((row ^ (size + pass)) % 251)) % 1_000_033;',
		'\treturn { size, total };',
		'}',
	].join('\n'),
	'workers/tiles.ts': [
		'import { tileSum } from "../lib/tiles.ts";',
		'self.onmessage = (event: MessageEvent<{ size: number }>) => {',
		'\tconst { size } = event.data;',
		'\tself.postMessage(tileSum(size));',
		'};',
	].join('\n'),
	'lib/start-tiles.ts': [
		'export function tilesFor(large: boolean): Promise<{ total: number }> {',
		"\tconst worker = new Worker(new URL('../workers/tiles.ts', import.meta.url), { type: 'module' });",
		'\treturn new Promise((done) => {',
		'\t\tworker.onmessage = (event) => (worker.terminate(), done(event.data));',
		'\t\tworker.postMessage({ size: large ? 512 : 256 });',
		'\t});',
		'}',
	].join('\n'),
	'lib/paths.ts': [
		`const ROWS = [${ROWS.join(', ')}];`,
		'export function pathCount(mode: string) {',
		"\tconst step = mode === 'bike' ? 3 : 1;",
		'\tlet paths = 0;',
		`\tfor (let pass = 0; pass < ${PASSES}; pass++)`,
		'\t\tfor (const row of ROWS) paths = (paths + ((row >> step) % 89) + pass) % 999_983;',
		'\treturn paths;',
		'}',
	].join('\n'),
	'workers/paths.ts': [
		'import { pathCount } from "../lib/paths.ts";',
		"addEventListener('message', (event: MessageEvent<{ mode: string }>) => postMessage(pathCount(event.data.mode)));",
	].join('\n'),
	'lib/start-paths.ts': [
		`const MODES = ${JSON.stringify(MODES)};`,
		'function ask(mode: string): Promise<number> {',
		"\tconst worker = new Worker(new URL('../workers/paths.ts', import.meta.url), { type: 'module' });",
		'\treturn new Promise((done) => {',
		"\t\tworker.addEventListener('message', (event) => (worker.terminate(), done(event.data)));",
		'\t\tworker.postMessage({ mode });',
		'\t});',
		'}',
		'export function pathsFor(asked: string | null) {',
		"\treturn ask(MODES.includes(asked as string) ? (asked as string) : 'walk');",
		'}',
	].join('\n'),
	'pages/index.tsrx': FILES['pages/index.tsrx']!,
	'pages/tiles.tsrx': [
		'import { state } from "@markless/core";',
		'import { tilesFor } from "../lib/start-tiles.ts";',
		'export default function Tiles() @{',
		'\tlet shown = state(0);',
		'\t<main><button id="open" type="button" onClick={async () => (shown = (await tilesFor(true)).total)}>Open</button><output>{shown}</output></main>',
		'}',
	].join('\n'),
	'pages/paths.tsrx': [
		'import { state } from "@markless/core";',
		'import { pathsFor } from "../lib/start-paths.ts";',
		'export default function Paths() @{',
		'\tlet shown = state(0);',
		"\t<main><button id=\"open\" type=\"button\" onClick={async () => (shown = await pathsFor(new URL(location.href).searchParams.get('mode')))}>Open</button><output>{shown}</output></main>",
		'}',
	].join('\n'),
};

// A worker whose result the page may fetch or compute: the worker cannot time the page's requests, so it asks the page.
// The page first fetches a large file of its own, which is how it learns its link.
const WARM_BYTES = (() => {
	const bytes = new Uint8Array(300_000);
	let seed = 1;
	for (let index = 0; index < bytes.length; index++) bytes[index] = (seed = Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 24;
	return bytes;
})();

const LINKED_WORKER_FILES: Record<string, string> = {
	'lib/worker-link/roads.ts': `export ${travelTimes.toString()}\n`,
	'workers/roads.ts': [
		'import { travelTimes } from "../lib/worker-link/roads.ts";',
		'self.onmessage = async (event: MessageEvent<{ unit: string }>) => {',
		'\tconst { times } = await travelTimes(event.data.unit);',
		"\tself.postMessage(Array.from(times.subarray(480, 488)).join(','));",
		'};',
	].join('\n'),
	'lib/worker-link/start-roads.ts': [
		'export async function roadsRow(): Promise<string> {',
		"\tawait (await fetch('/warm.bin')).arrayBuffer();",
		"\tconst worker = new Worker(new URL('../../workers/roads.ts', import.meta.url), { type: 'module' });",
		'\treturn new Promise((done) => {',
		'\t\tworker.onmessage = (event) => (worker.terminate(), done(event.data));',
		"\t\tworker.postMessage({ unit: 'minutes' });",
		'\t});',
		'}',
	].join('\n'),
	'pages/worker-roads.tsrx': [
		'import { state } from "@markless/core";',
		'import { roadsRow } from "../lib/worker-link/start-roads.ts";',
		'export default function WorkerRoads() @{',
		"\tlet shown = state('');",
		'\t<main><button id="open" type="button" onClick={async () => (shown = await roadsRow())}>Open</button><output>{shown}</output></main>',
		'}',
	].join('\n'),
};

function digest(values: ArrayLike<number>) {
	let sum = 0;
	for (let index = 0; index < values.length; index++) sum = (sum * 31 + values[index]!) % 1_000_000_007;
	return sum;
}

// A call whose arguments the page reads from its address, each from a set of values the build can list: the build
// stores one result per combination and the page reads the one for its own values. Two unrelated calls: a terrain
// table over a look and a detail flag; a palette over a night flag.
async function terrain(name: string, look: string, detail: boolean) {
	let state = Number(await (await fetch('/values/seed.txt')).text()) + name.length + look.charCodeAt(0) * (detail ? 3 : 1);
	const table = new Uint32Array(64);
	for (let index = 0; index < 4_000_000; index++) {
		state = (Math.imul(state ^ (state >>> 15), 2246822507) + index) >>> 0;
		table[state & 63] += 1;
	}
	return { look, detail, table };
}

function palette(night: boolean) {
	const colors = new Uint32Array(32);
	let state = night ? 7 : 11;
	for (let index = 0; index < 3_000_000; index++) {
		state = (Math.imul(state ^ (state >>> 13), 1597334677) + index) >>> 0;
		colors[state & 31] += 1;
	}
	return { night, colors };
}

const VALUES_SEED = '20261212';
const VALUES_FILES: Record<string, string> = {
	'public/values/seed.txt': VALUES_SEED,
	'lib/values/terrain.ts': `export ${terrain.toString()}\n`,
	'lib/values/palette.ts': `export ${palette.toString()}\n`,
	'lib/values/open.ts': [
		'import { terrain } from "./terrain.ts";',
		'import { palette } from "./palette.ts";',
		'const LOOKS = ["a", "b"];',
		`export ${digest.toString()}`,
		'export async function openLand(search: string) {',
		'\tconst query = new URLSearchParams(search);',
		'\tconst asked = query.get("look");',
		'\tconst look = LOOKS.includes(asked as never) ? asked : "a";',
		'\tconst detail = query.get("detail") !== "0";',
		'\treturn terrain("forest", look, detail);',
		'}',
		'export function openPalette(search: string) {',
		'\tconst night = new URLSearchParams(search).get("mode") === "night";',
		'\treturn palette(night);',
		'}',
	].join('\n'),
	'pages/values.tsrx': [
		'import { state } from "@markless/core";',
		'import { digest, openLand, openPalette } from "../lib/values/open.ts";',
		'export default function Values() @{',
		'\tlet shown = state("");',
		'\t<main>',
		'\t\t<button id="open" type="button" onClick={async () => { const land = await openLand(location.search); shown = `${land.look} ${land.detail} ${digest(land.table)} ${digest(openPalette(location.search).colors)}`; }}>Open</button>',
		'\t\t<output id="values">{shown}</output>',
		'\t</main>',
		'}',
	].join('\n'),
};

async function valuesExpected(look: string, detail: boolean, night: boolean) {
	vi.stubGlobal('fetch', async () => new Response(VALUES_SEED));
	try {
		const land = await terrain('forest', look, detail);
		return `${look} ${detail} ${digest(land.table)} ${digest(palette(night).colors)}`;
	} finally {
		vi.unstubAllGlobals();
	}
}

// A result too big to pay at the slowest link but slow to compute is stored and left computable: each visitor's page
// fetches it when its own link beats the work and computes it otherwise. Two unrelated calls (a noise field and travel
// times over a road graph) get different thresholds, so one link speed can pick a different path for each.
const SEEDS = Array.from({ length: 250 }, (_, k) => Math.imul(k, 2654435761) >>> 0);

async function noiseField(size: number) {
	const seeds = (await (await fetch('/seeds.json')).json()) as number[];
	const heights = new Uint32Array(size * size);
	for (let z = 0; z < size; z++)
		for (let x = 0; x < size; x++) {
			let h = 0x811c9dc5;
			for (let k = 0; k < seeds.length; k++)
				h = Math.imul(h ^ (seeds[k]! + x * 73856093 + z * 19349663), 16777619) >>> 0;
			heights[z * size + x] = h;
		}
	return { size, heights };
}

// A real picture the page shows anyway: its download is what tells the page how fast its link is.
function coverPng(side: number) {
	const chunk = (type: string, data: Buffer) => {
		const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
		const out = Buffer.alloc(body.length + 8);
		out.writeUInt32BE(data.length, 0);
		body.copy(out, 4);
		out.writeUInt32BE(crc32(body), body.length + 4);
		return out;
	};
	const header = Buffer.alloc(13);
	header.writeUInt32BE(side, 0);
	header.writeUInt32BE(side, 4);
	header.set([8, 2, 0, 0, 0], 8);
	const rows = Buffer.alloc(side * (side * 3 + 1));
	let state = 7;
	for (let index = 0; index < rows.length; index++) {
		state = Math.imul(state ^ (state >>> 15), 2246822507) + index;
		rows[index] = index % (side * 3 + 1) === 0 ? 0 : state >>> 24;
	}
	return Buffer.concat([
		Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
		chunk('IHDR', header),
		chunk('IDAT', deflateSync(rows, { level: 0 })),
		chunk('IEND', Buffer.alloc(0)),
	]);
}

const LINK_FILES: Record<string, string | Buffer> = {
	'public/seeds.json': JSON.stringify(SEEDS),
	'public/cover.png': coverPng(300),
	'lib/link/field.ts': `export ${noiseField.toString()}\n`,
	'lib/link/roads.ts': `export ${travelTimes.toString()}\n`,
	'lib/link/world.ts': [
		'import { noiseField } from "./field.ts";',
		'import { travelTimes } from "./roads.ts";',
		`export ${digest.toString()}`,
		'export async function openWorld() {',
		'\tconst [field, roads] = await Promise.all([noiseField(384), travelTimes("minutes")]);',
		'\treturn { field, roads };',
		'}',
	].join('\n'),
	'pages/world.tsrx': [
		'import { state } from "@markless/core";',
		'import { digest, openWorld } from "../lib/link/world.ts";',
		'export default function World() @{',
		'\tlet shown = state("");',
		'\t<main>',
		'\t\t<img src="/cover.png" alt="" width="300" height="300" />',
		'\t\t<button id="open" type="button" onClick={async () => { const world = await openWorld(); shown = `${digest(world.field.heights)} ${digest(world.roads.times)}`; }}>Open</button>',
		'\t\t<output id="world">{shown}</output>',
		'\t</main>',
		'}',
	].join('\n'),
};

async function linkExpected() {
	const files: Record<string, unknown> = { '/seeds.json': SEEDS, '/roads.json': ROADS };
	vi.stubGlobal('fetch', async (url: string) => new Response(JSON.stringify(files[url])));
	try {
		const [field, roads] = await Promise.all([noiseField(384), travelTimes('minutes')]);
		return `${digest(field.heights)} ${digest(roads.times)}`;
	} finally {
		vi.unstubAllGlobals();
	}
}

// A small costly call that takes a big cheap call's result, where both come from sets of values the page reads from
// its address: the build stores the small result once per pairing and the page computes the big one. Two unrelated
// chains: a field by detail, shaded by look; a sky by night, its brightest stars.
async function field(detail: boolean) {
	let state = Number(await (await fetch('/paired/seed.txt')).text());
	const size = detail ? 400 : 300;
	const cells = new Float64Array(size * size);
	for (let index = 0; index < cells.length; index++) {
		state = (Math.imul(state ^ (state >>> 15), 2246822507) + index) >>> 0;
		cells[index] = state / 4294967296;
	}
	return { size, cells };
}

const pairedShade = function shade(land: { cells: Float64Array }, look: string) {
	const bins = new Float64Array(16);
	const passes = look === 'b' ? 50 : 40;
	for (let pass = 0; pass < passes; pass++)
		for (let index = 0; index < land.cells.length; index++) bins[Math.floor(land.cells[index]! * 16)] += 1 / passes;
	return { look, bins };
};

function sky(night: boolean) {
	const stars = new Float64Array(night ? 200_000 : 150_000);
	let state = night ? 7 : 11;
	for (let index = 0; index < stars.length; index++) {
		state = (Math.imul(state ^ (state >>> 13), 1597334677) + index) >>> 0;
		stars[index] = state / 4294967296;
	}
	return stars;
}

function brightest(stars: Float64Array) {
	const counts = new Uint32Array(32);
	for (let pass = 0; pass < 40; pass++)
		for (let index = 0; index < stars.length; index++) if (stars[index]! > 0.5) counts[(index + pass) & 31] += 1;
	return counts;
}

const pairedDigest = function digest(values: ArrayLike<number>) {
	let sum = 0;
	for (let index = 0; index < values.length; index++) sum = (sum * 31 + Math.round(values[index]! * 1000)) % 1_000_000_007;
	return sum;
};

const PAIRED_SEED = '20261213';
const PAIRED_FILES: Record<string, string> = {
	'public/paired/seed.txt': PAIRED_SEED,
	'lib/paired/land.ts': `export ${field.toString()}\nexport ${pairedShade.toString()}\n`,
	'lib/paired/sky.ts': `export ${sky.toString()}\nexport ${brightest.toString()}\n`,
	'lib/paired/open.ts': [
		'import { field, shade } from "./land.ts";',
		'import { sky, brightest } from "./sky.ts";',
		'const LOOKS = ["a", "b"];',
		`export ${pairedDigest.toString()}`,
		'export async function openLand(search: string) {',
		'\tconst query = new URLSearchParams(search);',
		'\tconst asked = query.get("look");',
		'\tconst look = LOOKS.includes(asked as never) ? asked : "a";',
		'\tconst detail = query.get("detail") !== "0";',
		'\tconst land = await field(detail);',
		'\treturn shade(land, look);',
		'}',
		'export function openSky(search: string) {',
		'\tconst night = new URLSearchParams(search).get("mode") === "night";',
		'\tconst stars = sky(night);',
		'\treturn brightest(stars);',
		'}',
	].join('\n'),
	'pages/paired.tsrx': [
		'import { state } from "@markless/core";',
		'import { digest, openLand, openSky } from "../lib/paired/open.ts";',
		'export default function Paired() @{',
		'\tlet shown = state("");',
		'\t<main>',
		'\t\t<button id="open" type="button" onClick={async () => { const land = await openLand(location.search); shown = `${land.look} ${digest(land.bins)} ${digest(openSky(location.search))}`; }}>Open</button>',
		'\t\t<output id="paired">{shown}</output>',
		'\t</main>',
		'}',
	].join('\n'),
};

async function pairedExpected(look: string, detail: boolean, night: boolean) {
	vi.stubGlobal('fetch', async () => new Response(PAIRED_SEED));
	try {
		const land = await field(detail);
		const shaded = pairedShade(land, look);
		return `${look} ${pairedDigest(shaded.bins)} ${pairedDigest(brightest(sky(night)))}`;
	} finally {
		vi.unstubAllGlobals();
	}
}

// A sync call whose result is too large to carry inline, taking the result of an async call that waits on an app file:
// its file is fetched from the moment the land's combination is picked and used at the call only if it is there.
const readyHeights = async function heights(look: string) {
	const bytes = new Uint8Array(await (await fetch('/warm.bin')).arrayBuffer());
	const cells = new Float64Array(bytes.length);
	for (let index = 0; index < cells.length; index++) cells[index] = (bytes[index]! + (look === 'b' ? 1 : 0)) / 257;
	return { look, cells };
};

const readyDress = function dress(land: { cells: Float64Array }, look: string) {
	const out = new Float32Array(18_000);
	const passes = look === 'b' ? 1_100 : 1_000;
	for (let index = 0; index < out.length; index++) {
		let sum = 0;
		for (let pass = 0; pass < passes; pass++) sum += land.cells[(index * 7 + pass * 13) % land.cells.length]!;
		out[index] = sum / passes;
	}
	return out;
};

// A call inside an async call that fills the array it is handed: stored on its own while the outer call computes.
function paint(land: { cover: Float32Array }, bytes: Uint8Array, passes: number) {
	for (let index = 0; index < land.cover.length; index++) {
		let sum = 0;
		for (let pass = 0; pass < passes; pass++) sum += bytes[(index * 11 + pass * 7) % bytes.length]!;
		land.cover[index] = sum / passes;
	}
}

async function grid(look: string) {
	const bytes = new Uint8Array(await (await fetch('/ready/grid.dat')).arrayBuffer());
	const land = { look, cover: new Float32Array(20_000), cells: new Float64Array(bytes.length) };
	for (let index = 0; index < bytes.length; index++) land.cells[index] = bytes[index]! / 257;
	paint(land, bytes, look === 'b' ? 900 : 800);
	return land;
}

const READY_FILES: Record<string, string | Uint8Array> = {
	'public/ready/grid.dat': WARM_BYTES,
	'lib/ready/grid.ts': `${paint.toString()}\nexport ${grid.toString()}\n`,
	'lib/ready/land.ts': `export ${readyHeights.toString()}\nexport ${readyDress.toString()}\n`,
	'lib/ready/open.ts': [
		'import { heights, dress } from "./land.ts";',
		'import { grid } from "./grid.ts";',
		'const LOOKS = ["a", "b"];',
		`export ${pairedDigest.toString()}`,
		'export async function openReady(search: string) {',
		'\tconst asked = new URLSearchParams(search).get("look");',
		'\tconst look = LOOKS.includes(asked as never) ? asked : "a";',
		'\tconst land = await heights(look);',
		'\tconst dressed = dress(land, look);',
		'\treturn { dressed, cover: (await grid(look)).cover };',
		'}',
	].join('\n'),
	'pages/ready.tsrx': [
		'import { state } from "@markless/core";',
		'import { digest, openReady } from "../lib/ready/open.ts";',
		'export default function Ready() @{',
		'\tlet shown = state("");',
		'\t<main>',
		'\t\t<img src="/cover.png" alt="" width="300" height="300" />',
		'\t\t<button id="open" type="button" onClick={async () => { const made = await openReady(location.search); shown = `${digest(made.dressed)} ${digest(made.cover)}`; }}>Open</button>',
		'\t\t<output id="ready">{shown}</output>',
		'\t</main>',
		'}',
	].join('\n'),
};

async function readyExpected(look: string) {
	vi.stubGlobal('fetch', async () => new Response(WARM_BYTES));
	try {
		return `${pairedDigest(readyDress(await readyHeights(look), look))} ${pairedDigest((await grid(look)).cover)}`;
	} finally {
		vi.unstubAllGlobals();
	}
}

// A call whose argument is another call's result: the small result that costs much work is stored, and the big one
// that costs little is still made by the page. Two unrelated chains: heights then a shade table; a link list then
// reach counts.
const chainHeights = async function heights(size: number) {
	let state = Number(await (await fetch('/chain/seed.txt')).text());
	const cells = new Float64Array(size * size);
	for (let index = 0; index < cells.length; index++) {
		state = (Math.imul(state ^ (state >>> 15), 2246822507) + index) >>> 0;
		cells[index] = state / 4294967296;
	}
	return { size, cells };
};

const chainShade = function shade(field: { size: number; cells: Float64Array }, passes: number) {
	const table = new Uint32Array(64);
	for (let pass = 0; pass < passes; pass++)
		for (let index = 1; index < field.cells.length; index++)
			table[Math.floor(((field.cells[index]! + field.cells[index - 1]! * pass) % 1) * 64)] += 1;
	return { table };
};

function links(nodes: number) {
	const list: number[] = [];
	for (let node = 0; node < nodes; node++) list.push(node, (node * 7 + 3) % nodes);
	return list;
}

function reach(list: number[], rounds: number) {
	const counts = new Uint32Array(32);
	for (let round = 0; round < rounds; round++)
		for (let index = 0; index < list.length; index += 2) counts[(list[index + 1]! + round) % 32] += 1;
	return { counts };
}

const CHAIN_SEED = '20261212';
const CHAIN_FILES: Record<string, string> = {
	'public/chain/seed.txt': CHAIN_SEED,
	'lib/chain/land.ts': `export ${chainHeights.toString()}\nexport ${chainShade.toString()}\n`,
	'lib/chain/graph.ts': `export ${links.toString()}\nexport ${reach.toString()}\n`,
	'lib/chain/open.ts': [
		'import { heights, shade } from "./land.ts";',
		'import { links, reach } from "./graph.ts";',
		`export ${digest.toString()}`,
		'export async function openLand(times: number) {',
		'\tconst field = await heights(512);',
		'\treturn { times, table: shade(field, 60).table };',
		'}',
		'export function openGraph(times: number) {',
		'\treturn { times, counts: reach(links(30000), 300).counts };',
		'}',
	].join('\n'),
	'pages/chain.tsrx': [
		'import { state } from "@markless/core";',
		'import { digest, openGraph, openLand } from "../lib/chain/open.ts";',
		'export default function Chain() @{',
		'\tlet shown = state("");',
		'\tlet times = state(1);',
		'\t<main>',
		'\t\t<button id="open" type="button" onClick={async () => { const land = await openLand(times); shown = `${digest(land.table)} ${digest(openGraph(times).counts)}`; }}>Open</button>',
		'\t\t<output id="chain">{shown}</output>',
		'\t</main>',
		'}',
	].join('\n'),
};

async function chainExpected() {
	vi.stubGlobal('fetch', async () => new Response(CHAIN_SEED));
	try {
		return `${digest(chainShade(await chainHeights(512), 60).table)} ${digest(reach(links(30000), 300).counts)}`;
	} finally {
		vi.unstubAllGlobals();
	}
}

// A call whose arguments are constants another module exports: the build reads them from that module and stores the
// result. Two unrelated calls: a height table over an imported map name and size; a glyph mask over an imported list
// of rows narrowed by the address.
const importedHeights = function heights(name: string, size: number) {
	const table = new Uint32Array(size);
	let state = name.length * 977;
	for (let index = 0; index < 3_000_000; index++) {
		state = (Math.imul(state ^ (state >>> 15), 2246822507) + index) >>> 0;
		table[state % size] += 1;
	}
	return { name, table };
};

function glyphs(rows: readonly string[], row: string) {
	const mask = new Uint32Array(16);
	let state = rows.indexOf(row) + 3;
	for (let index = 0; index < 3_000_000; index++) {
		state = (Math.imul(state ^ (state >>> 13), 1597334677) + index) >>> 0;
		mask[state & 15] += 1;
	}
	return { row, mask };
}

// Two unrelated literals no module writes into (a terrain's bands, a menu's prices), read through a function each
// holds, a helper's own total, a lookup and a pattern test; and a third literal another module writes into.
function ridge(name: string) {
	const table = new Float64Array(64);
	let state = name.length * 131;
	for (let index = 0; index < 2_000_000; index++) {
		state = (Math.imul(state ^ (state >>> 11), 1103515245) + index) >>> 0;
		if (BANDS.shape(state / 4294967296) > BANDS.low) table[state & 63] += 1;
	}
	return { name, total: tally(table) };
}

function tally(values: ArrayLike<number>) {
	let total = 0;
	Array.from(values).forEach((value) => {
		total += value;
	});
	return total;
}

function receipt(id: string) {
	const item = PRICES.find((entry) => entry.id === id);
	let cents = 0;
	for (let index = 0; index < 2_000_000; index++) cents = (cents + (item?.cents ?? 0) * (CODE.test(id) ? 1 : 2)) % 1_000_003;
	return { id, cents };
}

function boosted(name: string) {
	let level = 0;
	for (let index = 0; index < 2_000_000; index++) level = (level + TUNING.gain * name.length) % 1_000_003;
	return level;
}

// Two more literals that stay as written: one copied out as primitives (a held row, sorted keys, an eased range), one
// only tested by a filter; and a tool script no entry reaches that writes into the prices.
function shaded(name: string) {
	const held = [{ r: SHADE.keep.camp }];
	held.push({ r: name.length });
	const keys = Object.keys(SHADE).sort();
	let level = Math.min(SHADE.range[0], SHADE.range[1]);
	for (let index = 0; index < 2_000_000; index++) level = (level * 1.000001 + held.length + keys.length) % 1_000_003;
	return level;
}

function cragged(ids: readonly string[]) {
	const crags = ids.filter((id) => CRAGS[id]);
	let count = 0;
	for (let index = 0; index < 2_000_000; index++) count = (count + crags.length * 7 + index) % 1_000_003;
	return count;
}

// Two unrelated tables fixed once their modules load: one another module the call loads adds rows to while it loads;
// one built by calls while loading, holding another table by name, read through a spread copy.
function widths(keys: readonly string[]) {
	let total = 0;
	for (let index = 0; index < 2_000_000; index++) for (const key of keys) total = (total + BOUNDS[key]![3]! - BOUNDS[key]![0]!) % 1_000_003;
	return total;
}

function planned(turns: number) {
	const first = { ...PLAN.pads[0]!, y: 1 };
	let level = 0;
	for (let index = 0; index < 2_000_000; index++) level = (level + PLAN.camp[0]! * turns + first.r + first.y) % 1_000_003;
	return level;
}

declare const BOUNDS: Record<string, number[]>;
declare const PLAN: { camp: number[]; pads: { x: number; r: number }[] };
declare const SHADE: { range: readonly [number, number]; keep: { camp: number } };
declare const CRAGS: Readonly<Record<string, { face: number }>>;
declare const BANDS: { low: number; shape: (x: number) => number };
declare const PRICES: readonly { id: string; cents: number }[];
declare const CODE: RegExp;
declare const TUNING: { gain: number };

const IMPORTED_FILES: Record<string, string> = {
	'lib/imported/terrain.ts': 'export const BANDS = { low: 0.2, high: 0.8, shape: (x: number) => x * x };\n',
	'lib/imported/ridge.ts': `import { BANDS } from "./terrain.ts";\n${tally.toString()}\nexport ${ridge.toString()}\n`,
	'lib/imported/menu.ts': `export const PRICES = [{ id: "tea", cents: 350 }, { id: "cake", cents: 500 }];\nconst CODE = /^[a-z]+$/;\nexport ${receipt.toString()}\n`,
	'lib/imported/tuning.ts': 'export const TUNING = { gain: 2 };\n',
	'lib/imported/tuner.ts': 'import { TUNING } from "./tuning.ts";\nexport function louder() { TUNING.gain += 1; }\n',
	'lib/imported/boost.ts': `import { TUNING } from "./tuning.ts";\nexport ${boosted.toString()}\n`,
	'lib/imported/shade.ts': `export const SHADE = { range: [0.2, 0.9], keep: { camp: 3 } };\nexport ${shaded.toString()}\n`,
	'lib/imported/crags.ts': `export const CRAGS = { north: { face: 2 }, west: { face: 5 } };\nexport ${cragged.toString()}\n`,
	'lib/imported/tools/probe.mjs': 'import { PRICES } from "../menu.ts";\nexport async function probe(page) { PRICES.push({ id: "pie", cents: 1 }); return import(page.origin + "/x.js"); }\n',
	'lib/imported/bounds.ts': 'export const BOUNDS: Record<string, number[]> = { cliff: [-8, -2, -6, 7, 3, 0] };\n',
	'lib/imported/more-bounds.ts': 'import { BOUNDS } from "./bounds.ts";\nconst LEDGE = { ledge: [-1, 0, -1, 2, 1, 1] };\nObject.assign(BOUNDS, LEDGE);\n',
	'lib/imported/widths.ts': `import "./more-bounds.ts";\nimport { BOUNDS } from "./bounds.ts";\nexport ${widths.toString()}\n`,
	'lib/imported/plan.ts': [
		'const CAMP = [-4, 2];',
		'const pad = (r: number) => ({ x: CAMP[0]!, r });',
		'export const PLAN = { camp: CAMP, pads: [pad(3), pad(5)] };',
		`export ${planned.toString()}`,
	].join('\n'),
	'lib/imported/heights.ts': `export ${importedHeights.toString()}\n`,
	'lib/imported/glyphs.ts': `export ${glyphs.toString()}\n`,
	'lib/imported/layout.ts': 'export const MAP = "valley";\nexport const SIZE = 48;\n',
	'lib/imported/rows.ts': 'const ROWS = ["upper", "lower"];\nexport default ROWS;\n',
	'lib/imported/open.ts': [
		'import { heights } from "./heights.ts";',
		'import { glyphs } from "./glyphs.ts";',
		'import { MAP, SIZE } from "./layout.ts";',
		'import ROWS from "./rows.ts";',
		`export ${digest.toString()}`,
		'export async function openHeights(search: string) {',
		'\tif (search === "?flat") return { name: MAP, table: new Uint32Array(SIZE) };',
		'\treturn heights(MAP, SIZE);',
		'}',
		'import { ridge } from "./ridge.ts";',
		'import { receipt } from "./menu.ts";',
		'import { boosted } from "./boost.ts";',
		'import { louder } from "./tuner.ts";',
		'export const tune = louder;',
		'import { shaded } from "./shade.ts";',
		'import { cragged } from "./crags.ts";',
		'import { widths } from "./widths.ts";',
		'import { planned } from "./plan.ts";',
		'export function openLiterals() { return [ridge("north"), receipt("tea"), boosted("x"), shaded("dusk"), cragged(["north", "east"]), widths(["cliff", "ledge"]), planned(3)]; }',
		'export function openGlyphs(search: string) {',
		'\tconst asked = new URLSearchParams(search).get("row");',
		'\tconst row = ROWS.includes(asked as never) ? asked : "upper";',
		'\treturn glyphs(ROWS, row);',
		'}',
	].join('\n'),
	'pages/imported.tsrx': [
		'import { state } from "@markless/core";',
		'import { digest, openGlyphs, openHeights } from "../lib/imported/open.ts";',
		'export default function Imported() @{',
		'\tlet shown = state("");',
		'\t<main>',
		'\t\t<button id="open" type="button" onClick={async () => { const land = await openHeights(location.search); const marks = openGlyphs(location.search); shown = `${land.name} ${digest(land.table)} ${marks.row} ${digest(marks.mask)}`; }}>Open</button>',
		'\t\t<output id="values">{shown}</output>',
		'\t</main>',
		'}',
	].join('\n'),
};

const GLYPH_ROWS = ['upper', 'lower'];
const importedExpected = (row: string) =>
	`valley ${digest(importedHeights('valley', 48).table)} ${row} ${digest(glyphs(GLYPH_ROWS, row).mask)}`;

async function writeFiles(prefix: string, files: Record<string, string | Uint8Array>): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), prefix)));
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	for (const [file, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	return root;
}

const label = (call: string) => call.replace(/ in .*/, '').replace(/@\d+/g, '');
// Each case's calls, by the modules that make them, so one case's expectations never see another's calls.
const callsIn = (report: Report, ...places: string[]) =>
	report.calls.filter(({ call }) => places.some((place) => call.includes(` in ${place}`)));
const chosenIn = (report: Report, ...places: string[]) =>
	Object.fromEntries(callsIn(report, ...places).map(({ call, chosen }) => [label(call), chosen]));

describe('stored results a page reads, fetches or computes, every case in one app', { timeout: 120_000 }, () => {
	let root: string | undefined;
	let server: BuiltServer | undefined;
	let browser: Browser | undefined;
	let report: Report;
	beforeAll(async () => {
		root = await writeFiles('markless-build-results-stored-', {
			'pages/index.tsrx': FILES['pages/index.tsrx']!,
			'public/roads.json': JSON.stringify(ROADS),
			'public/warm.bin': WARM_BYTES,
			...FIRST_LOAD_FILES,
			...WORKER_FILES,
			...LINKED_WORKER_FILES,
			...VALUES_FILES,
			...LINK_FILES,
			...PAIRED_FILES,
			...READY_FILES,
			...CHAIN_FILES,
			...IMPORTED_FILES,
		});
		await buildFixture({ root });
		browser = await launchBrowser(chromium);
		server = await startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root });
		report = JSON.parse(
			await readFile(marklessBuildManifestPath(join(root, '.output/public'), MARKLESS_BUILD_TIME_SETUP_REPORT), 'utf8'),
		) as Report;
	});
	afterAll(async () => {
		await browser?.close();
		await server?.close();
		if (root) await rm(root, { recursive: true, force: true });
	});

	describe("a route's first-load bytes, for a stored result it may fetch or compute", () => {
		test('the page that reads one carries the bytes its route loads before its first input; the other page nothing', async () => {
			const meta = new RegExp(`<meta name="${FIRST_LOAD_BYTES_META}" content="(\\d+)"`);
			const roads = await (await fetch(`${server!.origin}/roads`)).text();
			expect(Number(roads.match(meta)?.[1])).toBeGreaterThan(1000);
			expect(await (await fetch(server!.origin)).text()).not.toContain(FIRST_LOAD_BYTES_META);
		});
	});

	describe('calls in a Web Worker, taking the fields of the messages the page posts it', () => {
		test("the build stores one result per listed value of each worker's message", () => {
			const chosen = report.calls
				.filter(({ call }) => / in workers\//.test(call))
				.map(({ call, chosen }) => [call.replace(/ in .*/, ''), chosen !== false]);
			expect(chosen).toEqual(
				expect.arrayContaining([
					['tileSum(256)', true],
					['tileSum(512)', true],
					['pathCount("walk")', true],
					['pathCount("bike")', true],
				]),
			);
		});

		test('each worker answers with the value computing gives', async () => {
			const context = await browser!.newContext();
			try {
				const tab = await context.newPage();
				await tab.goto(`${server!.origin}/tiles`, { waitUntil: 'load' });
				await tab.click('#open');
				await expect.poll(() => tab.locator('output').textContent()).toBe(String(tileSum(512).total));
				await tab.goto(`${server!.origin}/paths?mode=bike`, { waitUntil: 'load' });
				await tab.click('#open');
				await expect.poll(() => tab.locator('output').textContent()).toBe(String(pathCount('bike')));
			} finally {
				await context.close();
			}
		});
	});

	describe("a worker's result the page may fetch or compute, picked by the page's link", () => {
		let expectedRow = '';
		beforeAll(async () => {
			vi.stubGlobal('fetch', async () => new Response(JSON.stringify(ROADS)));
			try {
				expectedRow = Array.from((await travelTimes('minutes')).times.subarray(480, 488)).join(',');
			} finally {
				vi.unstubAllGlobals();
			}
		});

		const openOn = async (bytesPerSecond: number) => {
			const context = await browser!.newContext();
			try {
				const tab = await context.newPage();
				const results: string[] = [];
				context.on('request', (request) => {
					const path = new URL(request.url()).pathname;
					if (path.endsWith('.bin') && path !== '/warm.bin') results.push(path);
				});
				const cdp = await context.newCDPSession(tab);
				await cdp.send('Network.enable');
				await cdp.send('Network.emulateNetworkConditions', {
					offline: false,
					latency: 2,
					downloadThroughput: bytesPerSecond,
					uploadThroughput: -1,
				});
				await tab.goto(`${server!.origin}/worker-roads`, { waitUntil: 'load' });
				await tab.locator('#open').click({ force: true });
				await expect.poll(() => tab.locator('output').textContent(), { timeout: 30_000 }).toBe(expectedRow);
				return results;
			} finally {
				await context.close();
			}
		};

		test('on a fast link the worker fetches the stored result; on a slow one it computes; both show one value', async () => {
			expect(await openOn(25_000_000)).toHaveLength(1);
			expect(await openOn(500_000)).toEqual([]);
		});

		test('only the page that starts that worker carries the code that answers it', async () => {
			const scripts = async (path: string) => {
				const html = await (await fetch(`${server!.origin}${path}`)).text();
				return Promise.all(
					[...html.matchAll(/(?:src|href)="([^"]+\.js)"/g)].map(async ([, src]) => (await fetch(`${server!.origin}${src}`)).text()),
				);
			};
			expect((await scripts('/worker-roads')).some((code) => code.includes('marklessLink'))).toBe(true);
			expect((await scripts('/')).some((code) => code.includes('marklessLink'))).toBe(false);
		});
	});

	describe('a call whose arguments come from fixed sets of values', () => {
		test('each combination of values gets its own stored result', () => {
			expect(chosenIn(report, 'lib/values/', 'pages/values.tsrx')).toEqual({
				'terrain("forest", "a", true)': 'file',
				'terrain("forest", "a", false)': 'file',
				'terrain("forest", "b", true)': 'file',
				'terrain("forest", "b", false)': 'file',
				'palette(true)': 'inline',
				'palette(false)': 'inline',
			});
		});

		const visits: ReadonlyArray<readonly [string, string, boolean, boolean]> = [
			['?look=b&detail=0&mode=night', 'b', false, true],
			['?look=nope', 'a', true, false],
		];
		for (const [search, look, detail, night] of visits)
			test(`the page at ${search} reads the result for its own values and computes nothing`, async () => {
				const context = await browser!.newContext();
				try {
					const tab = await context.newPage();
					const requests: string[] = [];
					tab.on('request', (request) => requests.push(new URL(request.url()).pathname));
					await tab.goto(`${server!.origin}/values${search}`, { waitUntil: 'load' });
					await tab.click('#open');
					await expect
						.poll(() => tab.locator('#values').textContent(), { timeout: 60_000 })
						.toBe(await valuesExpected(look, detail, night));
					expect(requests.filter((path) => path.endsWith('.bin'))).toHaveLength(1);
					expect(requests).not.toContain('/values/seed.txt');
				} finally {
					await context.close();
				}
			});
	});

	describe('a stored result left computable', () => {
		let thresholds: Record<string, number> = {};
		beforeAll(() => {
			thresholds = Object.fromEntries(
				callsIn(report, 'lib/link/', 'pages/world.tsrx').flatMap(({ call, reasons }) => {
					const above = reasons.map(({ text }) => /at least (\d+) bytes per ms/.exec(text)?.[1]).find(Boolean);
					return above ? [[label(call), Number(above)]] : [];
				}),
			);
		});

		test('each call is stored with its own link threshold; in a .tsrx page the call stays as written', () => {
			expect(chosenIn(report, 'lib/link/', 'pages/world.tsrx')).toMatchObject({
				'noiseField(384)': 'file',
				'travelTimes("minutes")': 'file',
				'openWorld()': false,
			});
			expect(thresholds['travelTimes("minutes")']).toBeLessThan(thresholds['noiseField(384)']!);
		});

		test('each result file is sent as built, with no compressed copy beside it, so the report prices its own bytes', async () => {
			const all = await outputFiles(join(root!, '.output/public'));
			const sizes: number[] = [];
			for (const file of all.filter((path) => path.endsWith('.bin') && !path.endsWith('/warm.bin'))) {
				expect(all).not.toContain(`${file}.gz`);
				expect(all).not.toContain(`${file}.br`);
				const bytes = await readFile(file);
				expect([...bytes.subarray(0, 2)]).toEqual([0x1f, 0x8b]);
				sizes.push(bytes.length);
			}
			const priced = callsIn(report, 'lib/link/', 'pages/world.tsrx')
				.filter(({ chosen }) => chosen === 'file')
				.flatMap(({ reasons }) => reasons.flatMap(({ text }) => /is (\d+) B as a packed file/.exec(text)?.[1] ?? []).map(Number));
			expect(priced).toHaveLength(2);
			for (const bytes of priced) expect(sizes).toContain(bytes);
		});

		// Each case: the link's bytes per ms, or none for the unthrottled local link, and which results the page fetches.
		const links: ReadonlyArray<readonly [string, number | undefined, readonly string[]]> = [
			['an unthrottled link fetches both results', undefined, ['field', 'roads']],
			['a link between the thresholds fetches only the cheaper result and computes the other', 3_000, ['roads']],
			['a slow link computes both', 500, []],
		];
		for (const [name, bytesPerMs, fetchedResults] of links)
			test(name, async () => {
				if (bytesPerMs !== undefined) {
					expect(bytesPerMs).toBeLessThan(thresholds['noiseField(384)']!);
					expect(bytesPerMs >= thresholds['travelTimes("minutes")']!).toBe(fetchedResults.includes('roads'));
				}
				const context = await browser!.newContext();
				try {
					const tab = await context.newPage();
					if (bytesPerMs !== undefined) {
						const cdp = await context.newCDPSession(tab);
						await cdp.send('Network.enable');
						await cdp.send('Network.emulateNetworkConditions', {
							offline: false,
							latency: 5,
							downloadThroughput: bytesPerMs * 1000,
							uploadThroughput: bytesPerMs * 1000,
						});
					}
					const requests: string[] = [];
					tab.on('request', (request) => requests.push(new URL(request.url()).pathname));
					await tab.goto(`${server!.origin}/world`, { waitUntil: 'load' });
					await tab.waitForFunction(() => document.querySelector('img')?.complete === true);
					await tab.click('#open');
					await expect.poll(() => tab.locator('#world').textContent(), { timeout: 60_000 }).toBe(await linkExpected());
					const results = requests.filter((path) => path.endsWith('.bin'));
					const inputs = requests.filter((path) => path === '/seeds.json' || path === '/roads.json');
					expect(results).toHaveLength(fetchedResults.length);
					expect(inputs.sort()).toEqual(
						['field', 'roads']
							.filter((kind) => !fetchedResults.includes(kind))
							.map((kind) => (kind === 'field' ? '/seeds.json' : '/roads.json'))
							.sort(),
					);
				} finally {
					await context.close();
				}
			});
	});

	describe('a costly call taking a cheap call’s result, both over fixed sets of values', () => {
		test('the small result is stored once per pairing and the big one is left to the page', () => {
			expect(chosenIn(report, 'lib/paired/', 'pages/paired.tsrx')).toEqual({
				'field(true)': false,
				'field(false)': false,
				'shade(the result of field for detail = true, "a")': 'inline',
				'shade(the result of field for detail = false, "a")': 'inline',
				'shade(the result of field for detail = true, "b")': 'inline',
				'shade(the result of field for detail = false, "b")': 'inline',
				'sky(true)': false,
				'sky(false)': false,
				'brightest(the result of sky for night = true)': 'inline',
				'brightest(the result of sky for night = false)': 'inline',
			});
		});

		const visits: ReadonlyArray<readonly [string, string, boolean, boolean]> = [
			['?look=b&detail=0&mode=night', 'b', false, true],
			['?look=nope', 'a', true, false],
		];
		for (const [search, look, detail, night] of visits)
			test(`the page at ${search} shows what computing everything shows`, async () => {
				const context = await browser!.newContext();
				try {
					const tab = await context.newPage();
					const requests: string[] = [];
					tab.on('request', (request) => requests.push(new URL(request.url()).pathname));
					await tab.goto(`${server!.origin}/paired${search}`, { waitUntil: 'load' });
					await tab.click('#open');
					await expect
						.poll(() => tab.locator('#paired').textContent(), { timeout: 60_000 })
						.toBe(await pairedExpected(look, detail, night));
					expect(requests).toContain('/paired/seed.txt');
					expect(requests.filter((path) => path.endsWith('.bin'))).toEqual([]);
				} finally {
					await context.close();
				}
			});
	});

	describe('a sync result too large to carry inline, read when ready', () => {
		test("each combination is a file the earlier call's pick starts fetching, and a call inside a call is stored on its own", () => {
			const ready = callsIn(report, 'lib/ready/');
			expect(Object.fromEntries(ready.map(({ call, chosen }) => [label(call), chosen]))).toEqual({
				'heights("a")': false,
				'heights("b")': false,
				'dress(the result of heights for look = "a", "a")': 'file',
				'dress(the result of heights for look = "b", "b")': 'file',
				'grid("a")': 'file',
				'grid("b")': 'file',
				'paint(…) within grid("a")': 'file',
				'paint(…) within grid("b")': 'file',
			});
			for (const { reasons } of ready.filter(({ call }) => /^(dress|paint)/.test(call)))
				expect(reasons.some(({ text }) => text.includes('read when ready:'))).toBe(true);
		});

		// The link's bytes per ms, and whether the page fetches the dressing (and uses it, so the fetch is never dropped).
		const links: ReadonlyArray<readonly [string, number, boolean]> = [
			['on a link where the file beats the work and arrives while the land waits, the page uses it', 5_000, true],
			['on a link too slow for the file to beat the work, the page computes and fetches nothing', 500, false],
		];
		for (const [name, bytesPerMs, fetches] of links)
			test(name, async () => {
				const context = await browser!.newContext();
				try {
					const tab = await context.newPage();
					const cdp = await context.newCDPSession(tab);
					await cdp.send('Network.enable');
					await cdp.send('Network.emulateNetworkConditions', {
						offline: false,
						latency: 5,
						downloadThroughput: bytesPerMs * 1000,
						uploadThroughput: bytesPerMs * 1000,
					});
					const finished: string[] = [];
					const failed: string[] = [];
					tab.on('requestfinished', (request) => finished.push(new URL(request.url()).pathname));
					tab.on('requestfailed', (request) => failed.push(new URL(request.url()).pathname));
					await tab.goto(`${server!.origin}/ready?look=b`, { waitUntil: 'load' });
					await tab.waitForFunction(() => document.querySelector('img')?.complete === true);
					await tab.click('#open');
					await expect.poll(() => tab.locator('#ready').textContent(), { timeout: 60_000 }).toBe(await readyExpected('b'));
					expect(finished).toContain('/warm.bin');
					// The dressing and the cover painted inside the grid; the grid itself computes on both links.
					expect(finished.filter((path) => path.endsWith('.bin') && path !== '/warm.bin')).toHaveLength(fetches ? 2 : 0);
					expect(failed).toEqual([]);
				} finally {
					await context.close();
				}
			});
	});

	describe("a call that takes another call's result", () => {
		test('the small costly result is stored and the big cheap one is left to the page, in each chain', () => {
			expect(chosenIn(report, 'lib/chain/', 'pages/chain.tsrx')).toEqual({
				'heights(512)': false,
				'shade(the result of heights, 60)': 'inline',
				'links(30000)': false,
				'reach(the result of links, 300)': 'inline',
			});
		});

		test('the page shows what computing everything shows, and still fetches the big result’s input', async () => {
			const context = await browser!.newContext();
			try {
				const tab = await context.newPage();
				const requests: string[] = [];
				tab.on('request', (request) => requests.push(new URL(request.url()).pathname));
				await tab.goto(`${server!.origin}/chain`, { waitUntil: 'load' });
				await tab.click('#open');
				await expect.poll(() => tab.locator('#chain').textContent(), { timeout: 60_000 }).toBe(await chainExpected());
				expect(requests).toContain('/chain/seed.txt');
				expect(requests.filter((path) => path.endsWith('.bin'))).toEqual([]);
			} finally {
				await context.close();
			}
		});
	});

	describe('a call whose arguments are constants another module exports', () => {
		test('the build reads the imported constants and stores each result', () => {
			expect(
				Object.fromEntries(
					callsIn(report, 'lib/imported/', 'pages/imported.tsrx')
						.filter(({ call }) => !/^(ridge|receipt|boosted|shaded|cragged|widths|planned)\(/.test(call))
						.map(({ call, chosen }) => [label(call), chosen]),
				),
			).toEqual({
				'heights("valley", 48)': 'inline',
				'glyphs(["upper","lower"], "upper")': 'inline',
				'glyphs(["upper","lower"], "lower")': 'inline',
			});
		});

		test('a call reading a literal no module writes into after it loads is stored; one another module writes into is refused, naming it', () => {
			const byCall = Object.fromEntries(callsIn(report, 'lib/imported/', 'pages/imported.tsrx').map((call) => [label(call.call), call]));
			expect(byCall['ridge("north")']?.chosen).toBeTruthy();
			expect(byCall['receipt("tea")']?.chosen).toBeTruthy();
			expect(byCall['shaded("dusk")']?.chosen).toBeTruthy();
			expect(byCall['cragged(["north","east"])']?.chosen).toBeTruthy();
			expect(byCall['widths(["cliff","ledge"])']?.chosen).toBeTruthy();
			expect(byCall['planned(3)']?.chosen).toBeTruthy();
			expect(byCall['boosted("x")']?.chosen).toBe(false);
			expect(byCall['boosted("x")']?.reasons.map(({ text }) => text).join('\n')).toContain('(lib/imported/tuner.ts@');
		});

		for (const [search, row] of [
			['?row=lower', 'lower'],
			['?row=nope', 'upper'],
		] as const)
			test(`the page at ${search} shows what computing gives`, async () => {
				const context = await browser!.newContext();
				try {
					const tab = await context.newPage();
					await tab.goto(`${server!.origin}/imported${search}`, { waitUntil: 'load' });
					await tab.click('#open');
					await expect
						.poll(() => tab.locator('#values').textContent(), { timeout: 60_000 })
						.toBe(importedExpected(row));
				} finally {
					await context.close();
				}
			});
	});

	test('a page with no such call loads nothing of these features: no result, no worker, no link timing, no stored data', async () => {
		const context = await browser!.newContext();
		try {
			const tab = await context.newPage();
			const requests: string[] = [];
			tab.on('request', (request) => requests.push(new URL(request.url()).pathname));
			await tab.goto(server!.origin, { waitUntil: 'networkidle' });
			await tab.click('button');
			await expect.poll(() => tab.locator('button').textContent()).toBe('Count 1');
			expect(requests.filter((path) => path.endsWith('.bin'))).toEqual([]);
			expect(requests.filter((path) => /tiles|paths/.test(path))).toEqual([]);
			const loaded = await Promise.all(
				requests
					.filter((path) => path.endsWith('.js'))
					.map(async (path) => (await fetch(`${server!.origin}${path}`)).text()),
			);
			for (const code of loaded) {
				expect(code).not.toMatch(/\.\$t\b/);
				expect(code).not.toContain('responseStart');
				expect(code).not.toContain('valley');
			}
		} finally {
			await context.close();
		}
	});
});

test('a second module starting the worker with other values fails the build instead of storing by module order', async () => {
	const other = await writeFiles('markless-build-results-workers-', {
		...WORKER_FILES,
		'lib/again.ts': [
			"const worker = new Worker(new URL('../workers/tiles.ts', import.meta.url), { type: 'module' });",
			'export const again = () => worker.postMessage({ size: 1024 });',
		].join('\n'),
		'pages/again.tsrx': [
			'import { again } from "../lib/again.ts";',
			'export default function Again() @{',
			'\t<main><button type="button" onClick={() => again()}>Again</button></main>',
			'}',
		].join('\n'),
	});
	try {
		await expect(buildFixture({ root: other })).rejects.toThrow(/workers\/tiles\.ts took its calls' values from the messages posted to it, but lib\/again\.ts, lib\/start-tiles\.ts start it/);
	} finally {
		await rm(other, { recursive: true, force: true });
	}
});
