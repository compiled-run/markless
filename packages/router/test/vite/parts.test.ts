import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { marklessBuildManifestPath } from '../../../bundler/src/build/build-manifests.ts';
import { MARKLESS_ASSETS, MARKLESS_PARTS } from '../../../bundler/src/build/chunking.ts';
import { HIDDEN_WAIT_CODE, type PartsReport } from '../../../bundler/src/build/parts.ts';
import { FILE_FETCHED, type TrackedFilesRecord } from '../../../bundler/src/build/tracked-files.ts';
import { buildFixture } from '../support/fixture-build.ts';

const packagesRoot = resolve(import.meta.dirname, '../../..');

// A dashboard, a page with tabs, a scene with two areas, and a camp whose start waits on another part.
const FILES: Record<string, string> = {
	'pages/index.tsrx': [
		'import { state } from "@markless/core";',
		'export default function Home() @{',
		'\tlet count = state(0);',
		'\t<main>',
		'\t\t<button type="button" onClick={() => (count = count + 1)}>Count {count}</button>',
		'\t</main>',
		'}',
	].join('\n'),
	'pages/dashboard.tsrx': [
		'import { state } from "@markless/core";',
		'import { openTraffic } from "../panels/open.ts";',
		'export default function Dashboard() @{',
		'\tlet shown = state("");',
		'\t<main>',
		'\t\t<button type="button" id="sales" onClick={async () => { const { summary } = await import("../panels/sales.ts"); shown = await summary(); }}>Sales</button>',
		'\t\t<button type="button" id="traffic" onClick={async () => { shown = await openTraffic(); }}>Traffic</button>',
		'\t\t<output>{shown}</output>',
		'\t</main>',
		'}',
	].join('\n'),
	'panels/open.ts': [
		'export async function openTraffic(): Promise<string> {',
		'\tconst panel = await import("./traffic.ts");',
		'\treturn panel.summary();',
		'}',
	].join('\n'),
	'panels/sales.ts': [
		'import sales from "../data/sales.bin";',
		'export async function summary(): Promise<string> {',
		'\treturn `sales ${(await (await fetch(sales)).arrayBuffer()).byteLength}`;',
		'}',
	].join('\n'),
	'panels/traffic.ts': [
		'import traffic from "../data/traffic.bin";',
		'export async function summary(): Promise<string> {',
		'\treturn `traffic ${(await (await fetch(traffic)).arrayBuffer()).byteLength}`;',
		'}',
	].join('\n'),
	'pages/tabs.tsrx': [
		'import { state } from "@markless/core";',
		'export default function Tabs() @{',
		'\tlet label = state("overview");',
		'\t<main>',
		'\t\t<button type="button" onClick={() => import("../tabs/specs.ts").then((tab) => (label = tab.label))}>Specs</button>',
		'\t\t<button type="button" onClick={async () => { const reviews = await import("../tabs/reviews.ts"); label = await reviews.count(); }}>Reviews</button>',
		'\t\t<p>{label}</p>',
		'\t</main>',
		'}',
	].join('\n'),
	'tabs/specs.ts': ['import sheet from "../data/specs.bin";', 'export const label = `specs ${sheet}`;'].join('\n'),
	'tabs/reviews.ts': [
		'import first from "../data/reviews.bin";',
		'export async function count(): Promise<string> {',
		'\tconst { rows } = await import("./reviews-more.ts");',
		'\treturn `reviews ${first} ${rows}`;',
		'}',
	].join('\n'),
	'tabs/reviews-more.ts': ['import more from "../data/reviews-more.bin";', 'export const rows = more;'].join('\n'),
	'pages/scene.tsrx': [
		'import { startScene } from "../scene/start.ts";',
		'export default function Scene() @{',
		'\t<main>',
		'\t\t<canvas attach={(canvas) => startScene(canvas)} />',
		'\t</main>',
		'}',
	].join('\n'),
	'scene/start.ts': [
		'export async function startScene(canvas: HTMLCanvasElement) {',
		'\tconst { enter } = await import("./areas/meadow.ts");',
		'\tawait enter(canvas);',
		'\tcanvas.addEventListener("pointerdown", async () => (await import("./areas/cave.ts")).enter(canvas));',
		'}',
	].join('\n'),
	'scene/areas/meadow.ts': [
		'import grass from "../../data/meadow.bin";',
		'export async function enter(canvas: HTMLCanvasElement) {',
		'\tcanvas.dataset.area = `meadow ${(await (await fetch(grass)).arrayBuffer()).byteLength}`;',
		'}',
	].join('\n'),
	'scene/areas/cave.ts': [
		'import rock from "../../data/cave.bin";',
		'export async function enter(canvas: HTMLCanvasElement) {',
		'\tcanvas.dataset.area = `cave ${(await (await fetch(rock)).arrayBuffer()).byteLength}`;',
		'}',
	].join('\n'),
	'pages/camp.tsrx': [
		'import { startDay } from "../camp/day.ts";',
		'export default function Camp() @{',
		'\t<main>',
		'\t\t<canvas attach={(canvas) => startDay(canvas)} />',
		'\t</main>',
		'}',
	].join('\n'),
	'camp/day.ts': [
		'export async function startDay(canvas: HTMLCanvasElement) {',
		'\tconst { pitch } = await import("./camp.ts");',
		'\tawait pitch(canvas);',
		'}',
	].join('\n'),
	'camp/camp.ts': [
		'import tent from "../data/tent.bin";',
		'export async function pitch(canvas: HTMLCanvasElement) {',
		'\tconst line = await import("./washline.ts");',
		'\tawait line.settled;',
		'\tcanvas.dataset.camp = tent;',
		'}',
	].join('\n'),
	'pages/report.tsrx': [
		'import { state } from "@markless/core";',
		'import { loadReport } from "../report/load.ts";',
		'export default function Report() @{',
		'\tlet text = state("");',
		'\t<button type="button" onClick={async () => (text = await loadReport())}>Report {text}</button>',
		'}',
	].join('\n'),
	'report/load.ts': [
		'export async function loadReport(): Promise<string> {',
		'\tif (import.meta.env.SSR) return (await import("./on-server.ts")).readReport();',
		'\treturn "in the browser";',
		'}',
	].join('\n'),
	'report/on-server.ts': [
		'import { readFileSync } from "node:fs";',
		'export const readReport = () => readFileSync("report.txt", "utf8");',
	].join('\n'),
	'camp/washline.ts': [
		'import cloth from "../data/cloth.bin";',
		'export const settled = fetch(cloth).then((response) => response.arrayBuffer());',
	].join('\n'),
	// One table of areas every area page shares, each page starting one area by name, and one shared component that
	// starts whichever area its page names.
	'world/areas.ts': [
		'export const areas = {',
		'\tharbour: () => import("./harbour.ts"),',
		'\tquarry: () => import("./quarry.ts"),',
		'\torchard: () => import("./orchard.ts"),',
		'};',
	].join('\n'),
	'world/harbour.ts': [
		'type Tide = { readonly level: number };',
		'import boats from "../data/boats.bin";',
		'export async function enter(canvas: HTMLCanvasElement): Promise<Tide> {',
		'\tconst { tide } = await import("./tide.ts");',
		'\tcanvas.dataset.area = `harbour ${boats} ${await tide}`;',
		'\treturn { level: 1 };',
		'}',
	].join('\n'),
	'world/tide.ts': ['import table from "../data/tide.bin";', 'export const tide = Promise.resolve(table);'].join('\n'),
	'world/quarry.ts': [
		'import stone from "../data/stone.bin";',
		'export async function enter(canvas: HTMLCanvasElement) {',
		'\tcanvas.dataset.area = `quarry ${stone}`;',
		'\tconst heard = new Promise((done) => canvas.addEventListener("pointerdown", done, { once: true }));',
		'\tvoid heard.then(async () => (await import("./echo.ts")).ring(canvas));',
		'}',
	].join('\n'),
	'world/echo.ts': [
		'import echo from "../data/echo.bin";',
		'export async function ring(canvas: HTMLCanvasElement) {',
		'\tcanvas.dataset.echo = `${(await (await fetch(echo)).arrayBuffer()).byteLength}`;',
		'}',
	].join('\n'),
	'world/orchard.ts': [
		'import trees from "../data/trees.bin";',
		'export async function enter(canvas: HTMLCanvasElement) {',
		'\tcanvas.dataset.area = `orchard ${trees}`;',
		'}',
	].join('\n'),
	'pages/harbour.tsrx': [
		'import { areas } from "../world/areas.ts";',
		'export default function Harbour() @{',
		'\t<canvas attach={(canvas) => { void areas.harbour().then((area) => area.enter(canvas)); }} />',
		'}',
	].join('\n'),
	'pages/quarry.tsrx': [
		'import { areas } from "../world/areas.ts";',
		'export default function Quarry() @{',
		'\t<canvas id="quarry" attach={(canvas) => { void areas.quarry().then((area) => area.enter(canvas)); }} />',
		'}',
	].join('\n'),
	'pages/orchard.tsrx': [
		'import { areas } from "../world/areas.ts";',
		'export default function Orchard() @{',
		'\t<canvas attach={(canvas) => { void areas.orchard().then((area) => area.enter(canvas)); }} />',
		'}',
	].join('\n'),
	'components/view.tsrx': [
		'import { areas } from "../world/areas.ts";',
		'type Name = keyof typeof areas;',
		'function show(canvas: HTMLCanvasElement, name: Name) {',
		'\tvoid areas[name]().then((area) => area.enter(canvas));',
		'}',
		'export function View(props: { name: Name }) @{',
		'\t<canvas attach={(canvas) => show(canvas, props.name)} onVisible={() => {}} />',
		'}',
	].join('\n'),
	'pages/view.tsrx': [
		'import { View } from "../components/view.tsrx";',
		'export default function ViewPage() @{',
		'\t<View name="orchard" />',
		'}',
	].join('\n'),
};

// Bytes that are not text, so each is a file module; sizes differ so each file is told apart by its bytes.
const MEDIA: Record<string, number> = {
	'data/sales.bin': 9000,
	'data/traffic.bin': 12000,
	'data/specs.bin': 5000,
	'data/reviews.bin': 6000,
	'data/reviews-more.bin': 7000,
	'data/meadow.bin': 8000,
	'data/cave.bin': 9500,
	'data/tent.bin': 10000,
	'data/cloth.bin': 11000,
	'data/boats.bin': 4000,
	'data/tide.bin': 4500,
	'data/stone.bin': 3000,
	'data/echo.bin': 13000,
	'data/trees.bin': 3500,
};

type App = { readonly root: string; readonly server: BuiltServer };

async function buildApp(): Promise<App> {
	const root = await mkdtemp(join(tmpdir(), 'markless-parts-'));
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	for (const [file, source] of Object.entries(FILES)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	await mkdir(join(root, 'data'), { recursive: true });
	for (const [file, size] of Object.entries(MEDIA))
		await writeFile(join(root, file), new Uint8Array(size).map((_, index) => (index * 31 + size) % 251));
	await buildFixture({ root });
	return { root, server: await startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root }) };
}

async function records(app: App) {
	const read = async (name: string) =>
		JSON.parse(await readFile(marklessBuildManifestPath(join(app.root, '.output/public'), name), 'utf8')) as unknown;
	const files = (await read(MARKLESS_ASSETS)) as TrackedFilesRecord;
	const parts = (await read(MARKLESS_PARTS)) as PartsReport;
	const file = (source: string) => files.files.find((entry) => entry.file === source)!;
	return {
		file,
		href: (source: string) => `/${file(source).emitted}`,
		hrefs: new Set(files.files.map((entry) => `/${entry.emitted}`)),
		part: (source: string) => parts.parts.find((entry) => entry.part === source)!,
		parts,
	};
}

async function watchRequests(tab: Page) {
	const requests: string[] = [];
	tab.on('request', (request) => requests.push(new URL(request.url()).pathname));
	return requests;
}

describe('parts: modules an app loads with import()', () => {
	let app: App | undefined;
	beforeAll(async () => {
		app = await buildApp();
	}, 240_000);
	afterAll(async () => {
		await app?.server.close();
		if (app) await rm(app.root, { recursive: true, force: true });
	});

	test('a control that loads a part gets its files at intent and at idle; an attach that loads one gets them at idle, never in the head', async () => {
		const { file, part } = await records(app!);
		const sales = part('panels/sales.ts').loadedBy;
		const traffic = part('panels/traffic.ts').loadedBy;
		expect(sales).toEqual([{ route: 'pages/dashboard.tsrx', step: expect.stringMatching(/:click$/), kind: 'action' }]);
		expect(traffic).toEqual([{ route: 'pages/dashboard.tsrx', step: expect.stringMatching(/:click$/), kind: 'action' }]);
		expect(traffic[0]!.step).not.toBe(sales[0]!.step);
		for (const [source, step] of [
			['data/sales.bin', sales[0]!.step],
			['data/traffic.bin', traffic[0]!.step],
		] as const)
			expect(file(source).fetched['pages/dashboard.tsrx']).toEqual(
				expect.arrayContaining([`${FILE_FETCHED.intent}${step}`, FILE_FETCHED.idle]),
			);
		expect(file('data/sales.bin').fetched['pages/dashboard.tsrx']).not.toContain(`${FILE_FETCHED.intent}${traffic[0]!.step}`);
		expect(file('data/meadow.bin').fetched).toEqual({ 'pages/scene.tsrx': [FILE_FETCHED.idle] });
		expect(file('data/meadow.bin').firstLoadBytes).toEqual({ 'pages/scene.tsrx': 0 });
		// The cave is loaded from a listener the start hands to the canvas: its file comes when that code runs.
		expect(part('scene/areas/cave.ts').loadedBy).toEqual([{ route: 'pages/scene.tsrx', step: 'boot', kind: 'boot' }]);
		expect(file('data/cave.bin').fetched).toEqual({ '*': [FILE_FETCHED.importerRuns] });
		expect(part('tabs/reviews-more.ts').loadedBy.every((loader) => loader.through?.[0] === 'tabs/reviews.ts')).toBe(true);
	});

	test('a part awaiting another part a first step does not ask for is a warning; other waits are report lines; parts with no wait list none', async () => {
		const { part, parts } = await records(app!);
		expect(part('camp/camp.ts').waitsOn).toEqual([
			{
				part: 'camp/washline.ts',
				values: ['settled'],
				at: 'camp/camp.ts:3',
				diagnostic: {
					code: HIDDEN_WAIT_CODE,
					severity: 'warning',
					message: expect.stringContaining(
						'The part loaded by `./camp.ts` waits on `settled` from `./washline.ts`, which no step before it needs',
					),
				},
			},
		]);
		expect(part('tabs/reviews.ts').waitsOn).toEqual([{ part: 'tabs/reviews-more.ts', values: [], at: 'tabs/reviews.ts:3' }]);
		for (const source of ['panels/sales.ts', 'panels/traffic.ts', 'scene/areas/meadow.ts', 'tabs/specs.ts', 'camp/washline.ts'])
			expect(part(source).waitsOn).toEqual([]);
		expect(parts.unattributed).toEqual([]);
		expect(parts.parts.map((entry) => entry.part)).not.toContain('report/on-server.ts');
		expect(JSON.stringify(parts)).not.toMatch(/\d+\s*ms|"time|"duration/i);
	});

	test('each area of a shared table belongs to the page that starts it, never to a page that picks one by a computed name', async () => {
		const { file, part, parts } = await records(app!);
		for (const area of ['harbour', 'quarry', 'orchard'])
			expect(part(`world/${area}.ts`).loadedBy).toEqual([{ route: `pages/${area}.tsrx`, step: 'boot', kind: 'boot' }]);
		expect(part('world/echo.ts').loadedBy).toEqual([
			{ route: 'pages/quarry.tsrx', step: 'boot', kind: 'boot', through: ['world/quarry.ts'] },
		]);
		for (const [source, page] of [
			['data/boats.bin', 'pages/harbour.tsrx'],
			['data/stone.bin', 'pages/quarry.tsrx'],
			['data/trees.bin', 'pages/orchard.tsrx'],
		] as const)
			expect(file(source).fetched).toEqual({ [page]: [FILE_FETCHED.idle] });
		expect(file('data/echo.bin').fetched).toEqual({ '*': [FILE_FETCHED.importerRuns] });
		expect(JSON.stringify(parts.parts.flatMap((entry) => entry.loadedBy))).not.toContain('pages/view.tsrx');
		const warned = parts.parts.flatMap((entry) =>
			entry.waitsOn.filter((wait) => wait.diagnostic).map((wait) => `${entry.part} -> ${wait.part}`),
		);
		expect(warned.sort()).toEqual(['camp/camp.ts -> camp/washline.ts', 'world/harbour.ts -> world/tide.ts']);
		const harbour = part('world/harbour.ts').waitsOn[0]!;
		expect(harbour).toMatchObject({ part: 'world/tide.ts', values: ['tide'], at: 'world/harbour.ts:4' });
		expect(harbour.diagnostic!.message).toContain('pages/harbour.tsrx loads that part as it starts');
		expect(part('world/quarry.ts').waitsOn).toEqual([{ part: 'world/echo.ts', values: [], at: 'world/quarry.ts:5' }]);
	});

	test("a part loaded only after a moment the start hands on is fetched at that moment, not at page load", async () => {
		const { href } = await records(app!);
		const browser = await launchBrowser(chromium);
		try {
			const tab = await browser.newPage();
			const requests = await watchRequests(tab);
			await tab.goto(`${app!.server.origin}/quarry`, { waitUntil: 'networkidle' });
			await expect.poll(() => requests.includes(href('data/stone.bin'))).toBe(true);
			await tab.evaluate(() => new Promise((done) => requestIdleCallback(() => setTimeout(done, 500))));
			expect(requests).not.toContain(href('data/echo.bin'));
			await tab.dispatchEvent('#quarry', 'pointerdown');
			await expect.poll(() => tab.locator('#quarry').getAttribute('data-echo')).toBe('13000');
			expect(requests.filter((path) => path === href('data/echo.bin'))).toHaveLength(1);
		} finally {
			await browser.close();
		}
	});

	test('at idle the dashboard fetches each panel\'s file once, before any input; the click fetches no file', async () => {
		const { href, hrefs } = await records(app!);
		const browser = await launchBrowser(chromium);
		try {
			const tab = await browser.newPage();
			const requests = await watchRequests(tab);
			await tab.goto(`${app!.server.origin}/dashboard`, { waitUntil: 'load' });
			await expect.poll(() => [href('data/sales.bin'), href('data/traffic.bin')].every((path) => requests.includes(path))).toBe(true);
			const beforePress = requests.length;
			await tab.hover('#traffic');
			await tab.click('#traffic');
			await expect.poll(() => tab.locator('output').textContent()).toBe('traffic 12000');
			expect(requests.slice(beforePress).filter((path) => hrefs.has(path))).toEqual([]);
			for (const source of ['data/sales.bin', 'data/traffic.bin'])
				expect(requests.filter((path) => path === href(source))).toHaveLength(1);
		} finally {
			await browser.close();
		}
	});

	test("with Save-Data nothing comes at idle; hovering a control fetches its part's file, not another control's, before the click", async () => {
		const { href } = await records(app!);
		const browser = await launchBrowser(chromium);
		try {
			const tab = await browser.newPage();
			await tab.addInitScript(() =>
				Object.defineProperty(navigator, 'connection', { value: { saveData: true, effectiveType: '4g' } }),
			);
			const requests = await watchRequests(tab);
			await tab.goto(`${app!.server.origin}/dashboard`, { waitUntil: 'networkidle' });
			expect(requests).not.toContain(href('data/sales.bin'));
			await tab.hover('#sales');
			await expect.poll(() => requests.includes(href('data/sales.bin'))).toBe(true);
			expect(requests).not.toContain(href('data/traffic.bin'));
			const beforeClick = requests.length;
			await tab.click('#sales');
			await expect.poll(() => tab.locator('output').textContent()).toBe('sales 9000');
			expect(requests.slice(beforeClick)).not.toContain(href('data/sales.bin'));
		} finally {
			await browser.close();
		}
	});

	test('a page that loads no part fetches none of their files', async () => {
		const { hrefs } = await records(app!);
		const browser = await launchBrowser(chromium);
		try {
			const tab = await browser.newPage();
			const requests = await watchRequests(tab);
			await tab.goto(app!.server.origin, { waitUntil: 'networkidle' });
			await tab.hover('button');
			await tab.click('button');
			await expect.poll(() => tab.locator('button').textContent()).toBe('Count 1');
			expect(requests.filter((path) => hrefs.has(path))).toEqual([]);
		} finally {
			await browser.close();
		}
	});
});
