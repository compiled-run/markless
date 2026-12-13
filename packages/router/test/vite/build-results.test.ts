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
import { join, resolve } from 'pathe';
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

const ROAD_FILES: Record<string, string> = {
	'public/roads.json': JSON.stringify(ROADS),
	'lib/roads.ts': `export ${travelTimes.toString()}\n`,
	'lib/open.ts': [
		'import { travelTimes } from "./roads.ts";',
		'export async function openRoads(from: number) {',
		'\tconst { times } = await travelTimes("minutes");',
		'\treturn times[from]!;',
		'}',
	].join('\n'),
	'pages/index.tsrx': FILES['pages/index.tsrx']!,
	'pages/roads.tsrx': [
		'import { state } from "@markless/core";',
		'import { openRoads } from "../lib/open.ts";',
		'export default function Roads() @{',
		'\tlet shown = state(0);',
		'\t<main><button id="open" type="button" onClick={async () => (shown = await openRoads(shown + 1))}>Open</button><output>{shown}</output></main>',
		'}',
	].join('\n'),
};

describe("a route's first-load bytes, for a stored result it may fetch or compute", () => {
	let root: string | undefined;
	let server: BuiltServer | undefined;
	beforeAll(async () => {
		root = await realpath(await mkdtemp(join(tmpdir(), 'markless-build-results-first-load-')));
		for (const dir of ['pages', 'lib', 'public', 'node_modules/@markless'])
			await mkdir(join(root, dir), { recursive: true });
		for (const name of ['core', 'router'])
			await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
		for (const [file, source] of Object.entries(ROAD_FILES)) await writeFile(join(root, file), source);
		await buildFixture({ root });
		server = await startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root });
	});
	afterAll(async () => {
		await server?.close();
		if (root) await rm(root, { recursive: true, force: true });
	});

	test('the page that reads one carries the bytes its route loads before its first input; the other page nothing', async () => {
		const meta = new RegExp(`<meta name="${FIRST_LOAD_BYTES_META}" content="(\\d+)"`);
		const roads = await (await fetch(`${server!.origin}/roads`)).text();
		expect(Number(roads.match(meta)?.[1])).toBeGreaterThan(1000);
		expect(await (await fetch(server!.origin)).text()).not.toContain(FIRST_LOAD_BYTES_META);
	});
});
