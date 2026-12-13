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

// A small costly call that takes a big cheap call's result, where both come from sets of values the page reads from
// its address: the build stores the small result once per pairing and the page computes the big one. Two unrelated
// chains (a field by detail, shaded by look; a sky by night, its brightest stars) and a page that uses neither.

vi.setConfig({ testTimeout: 120_000, hookTimeout: 300_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');

async function field(detail: boolean) {
	let state = Number(await (await fetch('/seed.txt')).text());
	const size = detail ? 400 : 300;
	const cells = new Float64Array(size * size);
	for (let index = 0; index < cells.length; index++) {
		state = (Math.imul(state ^ (state >>> 15), 2246822507) + index) >>> 0;
		cells[index] = state / 4294967296;
	}
	return { size, cells };
}

function shade(land: { cells: Float64Array }, look: string) {
	const bins = new Float64Array(16);
	const passes = look === 'b' ? 50 : 40;
	for (let pass = 0; pass < passes; pass++)
		for (let index = 0; index < land.cells.length; index++) bins[Math.floor(land.cells[index]! * 16)] += 1 / passes;
	return { look, bins };
}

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

function digest(values: ArrayLike<number>) {
	let sum = 0;
	for (let index = 0; index < values.length; index++) sum = (sum * 31 + Math.round(values[index]! * 1000)) % 1_000_000_007;
	return sum;
}

const FILES: Record<string, string> = {
	'public/seed.txt': '20261213',
	'lib/land.ts': `export ${field.toString()}\nexport ${shade.toString()}\n`,
	'lib/sky.ts': `export ${sky.toString()}\nexport ${brightest.toString()}\n`,
	'lib/open.ts': [
		'import { field, shade } from "./land.ts";',
		'import { sky, brightest } from "./sky.ts";',
		'const LOOKS = ["a", "b"];',
		`export ${digest.toString()}`,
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
	'pages/index.tsrx': [
		'import { state } from "@markless/core";',
		'export default function Home() @{',
		'\tlet count = state(0);',
		'\t<main><button type="button" onClick={() => (count = count + 1)}>Count {count}</button></main>',
		'}',
	].join('\n'),
	'pages/paired.tsrx': [
		'import { state } from "@markless/core";',
		'import { digest, openLand, openSky } from "../lib/open.ts";',
		'export default function Paired() @{',
		'\tlet shown = state("");',
		'\t<main>',
		'\t\t<button id="open" type="button" onClick={async () => { const land = await openLand(location.search); shown = `${land.look} ${digest(land.bins)} ${digest(openSky(location.search))}`; }}>Open</button>',
		'\t\t<output id="paired">{shown}</output>',
		'\t</main>',
		'}',
	].join('\n'),
};

type Report = {
	readonly calls: ReadonlyArray<{
		readonly call: string;
		readonly chosen: false | 'file' | 'inline';
	}>;
};

async function writeApp(): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-build-results-paired-')));
	for (const dir of ['pages', 'lib', 'public', 'node_modules/@markless'])
		await mkdir(join(root, dir), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	for (const [file, source] of Object.entries(FILES)) await writeFile(join(root, file), source);
	return root;
}

async function expected(look: string, detail: boolean, night: boolean) {
	vi.stubGlobal('fetch', async () => new Response(FILES['public/seed.txt']));
	try {
		const land = await field(detail);
		const shaded = shade(land, look);
		return `${look} ${digest(shaded.bins)} ${digest(brightest(sky(night)))}`;
	} finally {
		vi.unstubAllGlobals();
	}
}

const label = (call: string) => call.replace(/ in .*/, '').replace(/@\d+/g, '');

describe('a costly call taking a cheap call’s result, both over fixed sets of values', () => {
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

	test('the small result is stored once per pairing and the big one is left to the page', async () => {
		const report = JSON.parse(
			await readFile(
				marklessBuildManifestPath(join(root!, '.output/public'), MARKLESS_BUILD_TIME_SETUP_REPORT),
				'utf8',
			),
		) as Report;
		expect(Object.fromEntries(report.calls.map(({ call, chosen }) => [label(call), chosen]))).toEqual({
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
					.toBe(await expected(look, detail, night));
				expect(requests).toContain('/seed.txt');
				expect(requests.filter((path) => path.endsWith('.bin'))).toEqual([]);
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
			for (const code of loaded) expect(code).not.toMatch(/\.\$t\b/);
		} finally {
			await context.close();
		}
	});
});
