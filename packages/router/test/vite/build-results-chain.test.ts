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

// A call whose argument is another call's result: the small result that costs much work is stored, and the big one
// that costs little is still made by the page. Two unrelated chains (heights then a shade table; a link list then
// reach counts) and a page that uses neither.

vi.setConfig({ testTimeout: 120_000, hookTimeout: 300_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');

async function heights(size: number) {
	let state = Number(await (await fetch('/seed.txt')).text());
	const cells = new Float64Array(size * size);
	for (let index = 0; index < cells.length; index++) {
		state = (Math.imul(state ^ (state >>> 15), 2246822507) + index) >>> 0;
		cells[index] = state / 4294967296;
	}
	return { size, cells };
}

function shade(field: { size: number; cells: Float64Array }, passes: number) {
	const table = new Uint32Array(64);
	for (let pass = 0; pass < passes; pass++)
		for (let index = 1; index < field.cells.length; index++)
			table[Math.floor(((field.cells[index]! + field.cells[index - 1]! * pass) % 1) * 64)] += 1;
	return { table };
}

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

function digest(values: ArrayLike<number>) {
	let sum = 0;
	for (let index = 0; index < values.length; index++) sum = (sum * 31 + values[index]!) % 1_000_000_007;
	return sum;
}

const FILES: Record<string, string> = {
	'public/seed.txt': '20261212',
	'lib/land.ts': `export ${heights.toString()}\nexport ${shade.toString()}\n`,
	'lib/graph.ts': `export ${links.toString()}\nexport ${reach.toString()}\n`,
	'lib/open.ts': [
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
	'pages/index.tsrx': [
		'import { state } from "@markless/core";',
		'export default function Home() @{',
		'\tlet count = state(0);',
		'\t<main><button type="button" onClick={() => (count = count + 1)}>Count {count}</button></main>',
		'}',
	].join('\n'),
	'pages/chain.tsrx': [
		'import { state } from "@markless/core";',
		'import { digest, openGraph, openLand } from "../lib/open.ts";',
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

type Report = {
	readonly calls: ReadonlyArray<{
		readonly call: string;
		readonly chosen: false | 'file' | 'inline';
		readonly reasons: ReadonlyArray<{ readonly text: string }>;
	}>;
};

async function writeApp(): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-build-results-chain-')));
	for (const dir of ['pages', 'lib', 'public', 'node_modules/@markless'])
		await mkdir(join(root, dir), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	for (const [file, source] of Object.entries(FILES)) await writeFile(join(root, file), source);
	return root;
}

async function expected() {
	vi.stubGlobal('fetch', async () => new Response(FILES['public/seed.txt']));
	try {
		return `${digest(shade(await heights(512), 60).table)} ${digest(reach(links(30000), 300).counts)}`;
	} finally {
		vi.unstubAllGlobals();
	}
}

const label = (call: string) => call.replace(/ in .*/, '').replace(/@\d+/g, '');

describe("a call that takes another call's result", () => {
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

	test('the small costly result is stored and the big cheap one is left to the page, in each chain', async () => {
		const report = JSON.parse(
			await readFile(
				marklessBuildManifestPath(join(root!, '.output/public'), MARKLESS_BUILD_TIME_SETUP_REPORT),
				'utf8',
			),
		) as Report;
		expect(Object.fromEntries(report.calls.map(({ call, chosen }) => [label(call), chosen]))).toEqual({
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
			await expect.poll(() => tab.locator('#chain').textContent(), { timeout: 60_000 }).toBe(await expected());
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
