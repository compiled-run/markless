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

// A call whose arguments the page reads from its address, each from a set of values the build can list: the build
// stores one result per combination and the page reads the one for its own values. Two unrelated calls (a terrain
// table over a look and a detail flag; a palette over a night flag) and a page that uses neither.

vi.setConfig({ testTimeout: 120_000, hookTimeout: 300_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');

async function terrain(name: string, look: string, detail: boolean) {
	let state = Number(await (await fetch('/seed.txt')).text()) + name.length + look.charCodeAt(0) * (detail ? 3 : 1);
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

function digest(values: ArrayLike<number>) {
	let sum = 0;
	for (let index = 0; index < values.length; index++) sum = (sum * 31 + values[index]!) % 1_000_000_007;
	return sum;
}

const FILES: Record<string, string> = {
	'public/seed.txt': '20261212',
	'lib/terrain.ts': `export ${terrain.toString()}\n`,
	'lib/palette.ts': `export ${palette.toString()}\n`,
	'lib/open.ts': [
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
	'pages/index.tsrx': [
		'import { state } from "@markless/core";',
		'export default function Home() @{',
		'\tlet count = state(0);',
		'\t<main><button type="button" onClick={() => (count = count + 1)}>Count {count}</button></main>',
		'}',
	].join('\n'),
	'pages/values.tsrx': [
		'import { state } from "@markless/core";',
		'import { digest, openLand, openPalette } from "../lib/open.ts";',
		'export default function Values() @{',
		'\tlet shown = state("");',
		'\t<main>',
		'\t\t<button id="open" type="button" onClick={async () => { const land = await openLand(location.search); shown = `${land.look} ${land.detail} ${digest(land.table)} ${digest(openPalette(location.search).colors)}`; }}>Open</button>',
		'\t\t<output id="values">{shown}</output>',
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
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-build-results-values-')));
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
		const land = await terrain('forest', look, detail);
		return `${look} ${detail} ${digest(land.table)} ${digest(palette(night).colors)}`;
	} finally {
		vi.unstubAllGlobals();
	}
}

const label = (call: string) => call.replace(/ in .*/, '');

describe('a call whose arguments come from fixed sets of values', () => {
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

	test('each combination of values gets its own stored result', async () => {
		const report = JSON.parse(
			await readFile(
				marklessBuildManifestPath(join(root!, '.output/public'), MARKLESS_BUILD_TIME_SETUP_REPORT),
				'utf8',
			),
		) as Report;
		expect(Object.fromEntries(report.calls.map(({ call, chosen }) => [label(call), chosen]))).toEqual({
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
					.toBe(await expected(look, detail, night));
				expect(requests.filter((path) => path.endsWith('.bin'))).toHaveLength(1);
				expect(requests).not.toContain('/seed.txt');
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
