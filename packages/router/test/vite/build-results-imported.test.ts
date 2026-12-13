import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { marklessBuildManifestPath } from '../../../bundler/src/build/build-manifests.ts';
import { MARKLESS_BUILD_TIME_SETUP_REPORT } from '../../../bundler/src/build/chunking.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A call whose arguments are constants another module exports: the build reads them from that module and stores the
// result. Two unrelated calls (a height table over an imported map name and size; a glyph mask over an imported list
// of rows narrowed by the address) and a page that uses neither.

vi.setConfig({ testTimeout: 120_000, hookTimeout: 300_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');

function heights(name: string, size: number) {
	const table = new Uint32Array(size);
	let state = name.length * 977;
	for (let index = 0; index < 3_000_000; index++) {
		state = (Math.imul(state ^ (state >>> 15), 2246822507) + index) >>> 0;
		table[state % size] += 1;
	}
	return { name, table };
}

function glyphs(rows: readonly string[], row: string) {
	const mask = new Uint32Array(16);
	let state = rows.indexOf(row) + 3;
	for (let index = 0; index < 3_000_000; index++) {
		state = (Math.imul(state ^ (state >>> 13), 1597334677) + index) >>> 0;
		mask[state & 15] += 1;
	}
	return { row, mask };
}

function digest(values: ArrayLike<number>) {
	let sum = 0;
	for (let index = 0; index < values.length; index++) sum = (sum * 31 + values[index]!) % 1_000_000_007;
	return sum;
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

declare const BANDS: { low: number; shape: (x: number) => number };
declare const PRICES: readonly { id: string; cents: number }[];
declare const CODE: RegExp;
declare const TUNING: { gain: number };

const FILES: Record<string, string> = {
	'lib/terrain.ts': 'export const BANDS = { low: 0.2, high: 0.8, shape: (x: number) => x * x };\n',
	'lib/ridge.ts': `import { BANDS } from "./terrain.ts";\n${tally.toString()}\nexport ${ridge.toString()}\n`,
	'lib/menu.ts': `export const PRICES = [{ id: "tea", cents: 350 }, { id: "cake", cents: 500 }];\nconst CODE = /^[a-z]+$/;\nexport ${receipt.toString()}\n`,
	'lib/tuning.ts': 'export const TUNING = { gain: 2 };\n',
	'lib/tuner.ts': 'import { TUNING } from "./tuning.ts";\nexport function louder() { TUNING.gain += 1; }\n',
	'lib/boost.ts': `import { TUNING } from "./tuning.ts";\nexport ${boosted.toString()}\n`,
	'lib/heights.ts': `export ${heights.toString()}\n`,
	'lib/glyphs.ts': `export ${glyphs.toString()}\n`,
	'lib/layout.ts': 'export const MAP = "valley";\nexport const SIZE = 48;\n',
	'lib/rows.ts': 'const ROWS = ["upper", "lower"];\nexport default ROWS;\n',
	'lib/open.ts': [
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
		'export function openLiterals() { return [ridge("north"), receipt("tea"), boosted("x")]; }',
		'export function openGlyphs(search: string) {',
		'\tconst asked = new URLSearchParams(search).get("row");',
		'\tconst row = ROWS.includes(asked as never) ? asked : "upper";',
		'\treturn glyphs(ROWS, row);',
		'}',
	].join('\n'),
	'pages/index.tsrx': [
		'import { state } from "@markless/core";',
		'export default function Home() @{',
		'\tlet count = state(0);',
		'\t<main><button type="button" onClick={() => (count = count + 1)}>Count {count}</button></main>',
		'}',
	].join('\n'),
	'pages/imported.tsrx': [
		'import { state } from "@markless/core";',
		'import { digest, openGlyphs, openHeights } from "../lib/open.ts";',
		'export default function Imported() @{',
		'\tlet shown = state("");',
		'\t<main>',
		'\t\t<button id="open" type="button" onClick={async () => { const land = await openHeights(location.search); const marks = openGlyphs(location.search); shown = `${land.name} ${digest(land.table)} ${marks.row} ${digest(marks.mask)}`; }}>Open</button>',
		'\t\t<output id="values">{shown}</output>',
		'\t</main>',
		'}',
	].join('\n'),
};

type Report = {
	readonly calls: ReadonlyArray<{
		readonly call: string;
		readonly chosen: false | 'file' | 'inline';
		readonly reasons: ReadonlyArray<{ readonly text: string }>;
	}>;
};

async function writeApp(): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-build-results-imported-')));
	for (const dir of ['pages', 'lib', 'public', 'node_modules/@markless'])
		await mkdir(join(root, dir), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	for (const [file, source] of Object.entries(FILES)) await writeFile(join(root, file), source);
	return root;
}

const ROWS = ['upper', 'lower'];
const expected = (row: string) =>
	`valley ${digest(heights('valley', 48).table)} ${row} ${digest(glyphs(ROWS, row).mask)}`;

const label = (call: string) => call.replace(/ in .*/, '');

describe('a call whose arguments are constants another module exports', () => {
	let root: string | undefined;
	let server: BuiltServer | undefined;
	let browser: Browser | undefined;
	beforeAll(async () => {
		root = await writeApp();
		await buildFixture({ root });
		browser = await launchBrowser(chromium);
		server = await startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root });
	});
	afterAll(async () => {
		await browser?.close();
		await server?.close();
		if (root) await rm(root, { recursive: true, force: true });
	});

	test('the build reads the imported constants and stores each result', async () => {
		const report = JSON.parse(
			await readFile(
				marklessBuildManifestPath(join(root!, '.output/public'), MARKLESS_BUILD_TIME_SETUP_REPORT),
				'utf8',
			),
		) as Report;
		expect(
			Object.fromEntries(
				report.calls.filter(({ call }) => !/^(ridge|receipt|boosted)\(/.test(call)).map(({ call, chosen }) => [label(call), chosen]),
			),
		).toEqual({
			'heights("valley", 48)': 'inline',
			'glyphs(["upper","lower"], "upper")': 'inline',
			'glyphs(["upper","lower"], "lower")': 'inline',
		});
	});

	test('a call reading a literal no module writes into is stored; one another module writes into is refused, naming it', async () => {
		const report = JSON.parse(
			await readFile(
				marklessBuildManifestPath(join(root!, '.output/public'), MARKLESS_BUILD_TIME_SETUP_REPORT),
				'utf8',
			),
		) as Report;
		const byCall = Object.fromEntries(report.calls.map((call) => [label(call.call), call]));
		expect(byCall['ridge("north")']?.chosen).toBeTruthy();
		expect(byCall['receipt("tea")']?.chosen).toBeTruthy();
		expect(byCall['boosted("x")']?.chosen).toBe(false);
		expect(byCall['boosted("x")']?.reasons.map(({ text }) => text).join('\n')).toContain('(lib/tuner.ts@');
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
					.toBe(expected(row));
			} finally {
				await context.close();
			}
		});

	test('a page with no such call loads nothing of this feature', async () => {
		const context = await browser!.newContext();
		try {
			const tab = await context.newPage();
			const scripts: string[] = [];
			tab.on('request', (request) => scripts.push(new URL(request.url()).pathname));
			await tab.goto(server!.origin, { waitUntil: 'networkidle' });
			await tab.click('button');
			await expect.poll(() => tab.locator('button').textContent()).toBe('Count 1');
			const loaded = await Promise.all(
				scripts
					.filter((path) => path.endsWith('.js'))
					.map(async (path) => (await fetch(`${server!.origin}${path}`)).text()),
			);
			for (const code of loaded) expect(code).not.toContain('valley');
		} finally {
			await context.close();
		}
	});
});
