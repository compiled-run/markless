import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { crc32, deflateSync } from 'node:zlib';
import { join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { marklessBuildManifestPath } from '../../../bundler/src/build/build-manifests.ts';
import { MARKLESS_BUILD_TIME_SETUP_REPORT } from '../../../bundler/src/build/chunking.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A result too big to pay at the slowest link but slow to compute is stored and left computable: each visitor's page
// fetches it when its own link beats the work and computes it otherwise. Two unrelated calls (a noise field and travel
// times over a road graph) get different thresholds, so one link speed can pick a different path for each.

vi.setConfig({ testTimeout: 120_000, hookTimeout: 300_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');

const SEEDS = Array.from({ length: 250 }, (_, k) => Math.imul(k, 2654435761) >>> 0);
const ROADS = (() => {
	const nodes = 480;
	const edges: [number, number, number][] = [];
	for (let i = 0; i < nodes; i++)
		for (let j = 1; j <= 4; j++) edges.push([i, (i * 7 + j * 31) % nodes, 1 + (Math.imul(i * 4 + j, 2654435761) >>> 22)]);
	return { nodes, edges };
})();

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

function digest(values: ArrayLike<number>) {
	let sum = 0;
	for (let index = 0; index < values.length; index++) sum = (sum * 31 + values[index]!) % 1_000_000_007;
	return sum;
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

const FILES: Record<string, string | Buffer> = {
	'public/seeds.json': JSON.stringify(SEEDS),
	'public/roads.json': JSON.stringify(ROADS),
	'public/cover.png': coverPng(300),
	'lib/field.ts': `export ${noiseField.toString()}\n`,
	'lib/roads.ts': `export ${travelTimes.toString()}\n`,
	'lib/world.ts': [
		'import { noiseField } from "./field.ts";',
		'import { travelTimes } from "./roads.ts";',
		`export ${digest.toString()}`,
		'export async function openWorld() {',
		'\tconst [field, roads] = await Promise.all([noiseField(384), travelTimes("minutes")]);',
		'\treturn { field, roads };',
		'}',
	].join('\n'),
	'pages/index.tsrx': [
		'import { state } from "@markless/core";',
		'export default function Home() @{',
		'\tlet count = state(0);',
		'\t<main><button type="button" onClick={() => (count = count + 1)}>Count {count}</button></main>',
		'}',
	].join('\n'),
	'pages/world.tsrx': [
		'import { state } from "@markless/core";',
		'import { digest, openWorld } from "../lib/world.ts";',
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

type Report = {
	readonly calls: ReadonlyArray<{
		readonly call: string;
		readonly chosen: false | 'file' | 'inline';
		readonly reasons: ReadonlyArray<{ readonly text: string }>;
	}>;
};

async function writeApp(): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-build-results-link-')));
	for (const dir of ['pages', 'lib', 'public', 'node_modules/@markless'])
		await mkdir(join(root, dir), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	for (const [file, source] of Object.entries(FILES)) await writeFile(join(root, file), source);
	return root;
}

async function expected() {
	const files: Record<string, unknown> = { '/seeds.json': SEEDS, '/roads.json': ROADS };
	vi.stubGlobal('fetch', async (url: string) => new Response(JSON.stringify(files[url])));
	try {
		const [field, roads] = await Promise.all([noiseField(384), travelTimes('minutes')]);
		return `${digest(field.heights)} ${digest(roads.times)}`;
	} finally {
		vi.unstubAllGlobals();
	}
}

const label = (call: string) => call.replace(/ in .*/, '');

describe('a stored result left computable', () => {
	let root: string | undefined;
	let server: BuiltServer | undefined;
	let browser: Browser | undefined;
	let thresholds: Record<string, number> = {};
	beforeAll(async () => {
		root = await writeApp();
		await buildFixture({ root });
		browser = await launchBrowser(chromium);
		server = await startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root });
		const report = JSON.parse(
			await readFile(
				marklessBuildManifestPath(join(root, '.output/public'), MARKLESS_BUILD_TIME_SETUP_REPORT),
				'utf8',
			),
		) as Report;
		thresholds = Object.fromEntries(
			report.calls.flatMap(({ call, reasons }) => {
				const above = reasons.map(({ text }) => /at least (\d+) bytes per ms/.exec(text)?.[1]).find(Boolean);
				return above ? [[label(call), Number(above)]] : [];
			}),
		);
	});
	afterAll(async () => {
		await browser?.close();
		await server?.close();
		if (root) await rm(root, { recursive: true, force: true });
	});

	test('each call is stored with its own link threshold; in a .tsrx page the call stays as written', async () => {
		const report = JSON.parse(
			await readFile(
				marklessBuildManifestPath(join(root!, '.output/public'), MARKLESS_BUILD_TIME_SETUP_REPORT),
				'utf8',
			),
		) as Report;
		const chosen = Object.fromEntries(report.calls.map(({ call, chosen }) => [label(call), chosen]));
		expect(chosen).toMatchObject({ 'noiseField(384)': 'file', 'travelTimes("minutes")': 'file', 'openWorld()': false });
		expect(thresholds['travelTimes("minutes")']).toBeLessThan(thresholds['noiseField(384)']!);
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
				await expect.poll(() => tab.locator('#world').textContent(), { timeout: 60_000 }).toBe(await expected());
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
			for (const code of loaded) expect(code).not.toContain('responseStart');
			expect(scripts.filter((path) => path.endsWith('.bin'))).toEqual([]);
		} finally {
			await context.close();
		}
	});
});
