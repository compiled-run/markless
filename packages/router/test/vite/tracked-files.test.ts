import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { brotliDecompressSync } from 'node:zlib';
import { join, resolve } from 'pathe';
import { chromium } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { marklessBuildManifestPath } from '../../../bundler/src/build/build-manifests.ts';
import { MARKLESS_BYTE_ATTRIBUTION } from '../../../bundler/src/build/chunking.ts';
import {
	FILE_FETCHED,
	MARKLESS_ASSETS,
	type TrackedFilesRecord,
} from '../../../bundler/src/build/tracked-files.ts';
import { buildFixture } from '../support/fixture-build.ts';

const packagesRoot = resolve(import.meta.dirname, '../../..');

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
	'pages/files.tsrx': [
		'import { state } from "@markless/core";',
		'import photo from "../media/photo.png";',
		'import { loadLevel } from "../lib/level.ts";',
		'import { ring } from "../lib/chime.ts";',
		'export default function Files() @{',
		'\tlet rung = state("");',
		'\t<main>',
		'\t\t<img src={photo} alt="" />',
		'\t\t<canvas attach={(canvas) => loadLevel(canvas)} onVisible={() => {}} />',
		'\t\t<button type="button" onClick={() => (rung = ring())}>Ring {rung}</button>',
		'\t</main>',
		'}',
	].join('\n'),
	'lib/level.ts': [
		'import level from "../media/level.glb";',
		'export function loadLevel(canvas: HTMLCanvasElement) {',
		'\tvoid fetch(level).then((r) => r.arrayBuffer()).then((b) => { canvas.dataset.bytes = String(b.byteLength); });',
		'}',
	].join('\n'),
	'lib/chime.ts': [
		'import chime from "../media/chime.mp3";',
		'export function ring(): string {',
		'\tvoid fetch(chime);',
		'\treturn chime;',
		'}',
	].join('\n'),
};

// Bytes that are not text: a model with no ?url is still a file. Above Vite's 4 KB inline limit for its own types.
const MEDIA: Record<string, number> = {
	'media/photo.png': 6000,
	'media/level.glb': 9000,
	'media/chime.mp3': 7000,
};

type App = { readonly root: string; readonly server: BuiltServer };

async function buildApp(): Promise<App> {
	const root = await mkdtemp(join(tmpdir(), 'markless-tracked-files-'));
	for (const dir of ['pages', 'lib', 'media', 'node_modules/@markless'])
		await mkdir(join(root, dir), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	for (const [file, source] of Object.entries(FILES)) await writeFile(join(root, file), source);
	for (const [file, size] of Object.entries(MEDIA))
		await writeFile(
			join(root, file),
			new Uint8Array(size).map((_, index) => (index * 31 + size) % 251),
		);
	await buildFixture({ root });
	return {
		root,
		server: await startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root }),
	};
}

async function buildRecords(app: App) {
	const publicDir = join(app.root, '.output/public');
	const read = async (file: string) =>
		JSON.parse(await readFile(marklessBuildManifestPath(publicDir, file), 'utf8')) as unknown;
	const record = (await read(MARKLESS_ASSETS)) as TrackedFilesRecord;
	const attribution = (await read(MARKLESS_BYTE_ATTRIBUTION)) as {
		readonly chunks: Record<
			string,
			{ readonly modules: ReadonlyArray<[string, string, number]> }
		>;
	};
	return {
		file: (source: string) => record.files.find((file) => file.file === source)!,
		hrefs: new Set(record.files.map((file) => `/${file.emitted}`)),
		chunksWith: (key: string) =>
			Object.entries(attribution.chunks)
				.filter(([, chunk]) => chunk.modules.some(([, module]) => module === key))
				.map(([name]) => name),
	};
}

describe('files an app imports', () => {
	let app: App | undefined;
	beforeAll(async () => {
		app = await buildApp();
	}, 240_000);
	afterAll(async () => {
		await app?.server.close();
		if (app) await rm(app.root, { recursive: true, force: true });
	});

	test('the build records each file under a content name, and when each page fetches it', async () => {
		// A type Vite knows keeps Vite's name (the one CSS url() gets too); a binary type it does not know is named by Markless under build/.
		const records = await buildRecords(app!);
		const level = records.file('media/level.glb');
		const chime = records.file('media/chime.mp3');
		const photo = records.file('media/photo.png');
		for (const file of [level, chime, photo]) {
			expect(file.emitted).toMatch(/^(build\/)?assets\/[a-z]+-[\w-]{8,10}\.[a-z0-9]+$/);
			expect(file.bytes).toBe(MEDIA[file.file]);
			expect(Object.keys(file.fetched)).toEqual(['pages/files.tsrx']);
			expect(await readFile(join(app!.root, '.output/public', file.emitted))).toEqual(
				await readFile(join(app!.root, file.file)),
			);
		}
		expect(level.emitted).toMatch(/^build\/assets\/level-/);
		expect(chime.emitted).toMatch(/^assets\/chime-/);
		expect(level.fetched['pages/files.tsrx']).toEqual([FILE_FETCHED.headPreload]);
		expect(level.firstLoadBytes['pages/files.tsrx']).toBe(MEDIA['media/level.glb']);
		const control = chime.usedBy.find(({ kind }) => kind === 'action')!;
		expect(control.consumer).toMatch(/:click$/);
		expect(chime.fetched['pages/files.tsrx']).toEqual(
			expect.arrayContaining([
				`${FILE_FETCHED.intent}${control.consumer}`,
				FILE_FETCHED.idle,
			]),
		);
		expect(photo).toMatchObject({
			as: 'image',
			fetched: { 'pages/files.tsrx': [FILE_FETCHED.byBrowser] },
		});
	});

	test('the page preloads only the file the first render reads, after the code; only that page carries an idle list', async () => {
		const records = await buildRecords(app!);
		const files = await (await fetch(`${app!.server.origin}/files`)).text();
		expect(files.match(/<link rel="preload"[^>]*>/g) ?? []).toEqual([
			`<link rel="preload" as="fetch" href="/${records.file('media/level.glb').emitted}" crossorigin="anonymous" fetchpriority="low">`,
		]);
		expect(files.lastIndexOf('rel="modulepreload"', files.indexOf('</head>'))).toBeLessThan(files.indexOf('rel="preload"'));
		expect(files).toContain(`["/${records.file('media/chime.mp3').emitted}",7000]`);
		const home = await (await fetch(app!.server.origin)).text();
		expect(home).not.toContain('rel="preload"');
		for (const href of records.hrefs) expect(home).not.toContain(href);
	});

	test("at idle the page fetches its control's file once, and the click fetches nothing", async () => {
		const records = await buildRecords(app!);
		const chime = `/${records.file('media/chime.mp3').emitted}`;
		const level = `/${records.file('media/level.glb').emitted}`;
		const browser = await launchBrowser(chromium);
		try {
			const tab = await browser.newPage();
			const requests: string[] = [];
			tab.on('request', (request) => requests.push(new URL(request.url()).pathname));
			await tab.goto(`${app!.server.origin}/files`, { waitUntil: 'load' });
			await expect.poll(() => tab.locator('canvas').getAttribute('data-bytes')).toBe('9000');
			await expect.poll(() => requests.includes(chime)).toBe(true);
			expect(requests.filter((path) => path === level)).toHaveLength(1);
			const beforePress = requests.length;
			await tab.hover('button');
			await tab.click('button');
			await expect.poll(() => tab.locator('button').textContent()).toBe(`Ring ${chime}`);
			expect(
				requests.slice(beforePress).filter((path) => records.hrefs.has(path)),
			).toEqual([]);
			expect(requests.filter((path) => path === chime)).toHaveLength(1);
		} finally {
			await browser.close();
		}
	});

	test("with Save-Data the page fetches nothing at idle; the control's file comes at intent, after its code", async () => {
		const records = await buildRecords(app!);
		const chime = `/${records.file('media/chime.mp3').emitted}`;
		const browser = await launchBrowser(chromium);
		try {
			const tab = await browser.newPage();
			await tab.addInitScript(() =>
				Object.defineProperty(navigator, 'connection', {
					value: { saveData: true, effectiveType: '4g' },
				}),
			);
			const requests: string[] = [];
			tab.on('request', (request) => requests.push(new URL(request.url()).pathname));
			await tab.goto(`${app!.server.origin}/files`, { waitUntil: 'networkidle' });
			expect(requests).not.toContain(chime);
			await tab.hover('button');
			await expect.poll(() => requests.includes(chime)).toBe(true);
			const code = records.chunksWith('media/chime.mp3').map((chunk) => `/build/${chunk}`);
			expect(code).toHaveLength(1);
			expect(requests.indexOf(code[0]!)).toBeLessThan(requests.indexOf(chime));
			const beforeClick = requests.length;
			await tab.click('button');
			await expect.poll(() => tab.locator('button').textContent()).toBe(`Ring ${chime}`);
			expect(requests.slice(beforeClick)).toEqual([]);
		} finally {
			await browser.close();
		}
	});

	test("a model goes out as its brotli twin, kept because it decompresses to the model's exact bytes", async () => {
		const records = await buildRecords(app!);
		const level = records.file('media/level.glb');
		const original = new Uint8Array(await readFile(join(app!.root, level.file)));
		const twin = await readFile(join(app!.root, '.output/public', `${level.emitted}.br`));
		expect(level.encodedBy).toEqual([
			{ encoder: 'brotli', contentEncoding: 'br', emitted: `${level.emitted}.br`, bytes: twin.byteLength },
		]);
		expect(twin.byteLength).toBeLessThan(original.byteLength);
		expect(new Uint8Array(brotliDecompressSync(twin))).toEqual(original);
		// Images and compressed audio are left to the encoders of their own types; none is registered for them here.
		for (const source of ['media/photo.png', 'media/chime.mp3'])
			expect(records.file(source).encodedBy).toBeUndefined();
		const sent = await fetch(`${app!.server.origin}/${level.emitted}`, {
			headers: { 'accept-encoding': 'br' },
		});
		expect(sent.headers.get('content-encoding')).toBe('br');
		expect(new Uint8Array(await sent.arrayBuffer())).toEqual(original);
		const plain = await fetch(`${app!.server.origin}/${level.emitted}`, {
			headers: { 'accept-encoding': 'identity' },
		});
		expect(plain.headers.get('content-encoding')).toBeNull();
		expect(new Uint8Array(await plain.arrayBuffer())).toEqual(original);
		const browser = await launchBrowser(chromium);
		try {
			const tab = await browser.newPage();
			const encodings = new Map<string, string | undefined>();
			tab.on('response', (response) =>
				encodings.set(new URL(response.url()).pathname, response.headers()['content-encoding']),
			);
			await tab.goto(`${app!.server.origin}/files`, { waitUntil: 'load' });
			const read = await tab.evaluate(
				async (href) => [...new Uint8Array(await (await fetch(href)).arrayBuffer())],
				`/${level.emitted}`,
			);
			expect(encodings.get(`/${level.emitted}`)).toBe('br');
			expect(new Uint8Array(read)).toEqual(original);
		} finally {
			await browser.close();
		}
	});

	test('a page that imports no file loads nothing of this feature', async () => {
		const records = await buildRecords(app!);
		const fetchAheadChunks = records.chunksWith('web/fns/fetch-ahead');
		expect(fetchAheadChunks.length).toBeGreaterThan(0);
		const browser = await launchBrowser(chromium);
		try {
			const tab = await browser.newPage();
			const requests: string[] = [];
			tab.on('request', (request) => requests.push(new URL(request.url()).pathname));
			await tab.goto(app!.server.origin, { waitUntil: 'networkidle' });
			await tab.hover('button');
			await tab.click('button');
			await expect.poll(() => tab.locator('button').textContent()).toBe('Count 1');
			expect(requests.filter((path) => records.hrefs.has(path))).toEqual([]);
			for (const chunk of fetchAheadChunks) expect(requests).not.toContain(`/build/${chunk}`);
		} finally {
			await browser.close();
		}
	});
});
