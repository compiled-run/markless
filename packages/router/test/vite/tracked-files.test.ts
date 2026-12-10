import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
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
		'import level from "../media/level.bin?url";',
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

// Above Vite's 4 KB inline limit, so each is emitted as its own file.
const MEDIA: Record<string, number> = {
	'media/photo.png': 6000,
	'media/level.bin': 9000,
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
		chunksWith: (key: string) =>
			Object.entries(attribution.chunks)
				.filter(([, chunk]) => chunk.modules.some(([, module]) => module === key))
				.map(([name]) => name),
	};
}

describe('files an app imports as URLs', () => {
	let app: App | undefined;
	beforeAll(async () => {
		app = await buildApp();
	}, 240_000);
	afterAll(async () => {
		await app?.server.close();
		if (app) await rm(app.root, { recursive: true, force: true });
	});

	test('the build records each file, its hashed name, and when each page fetches it', async () => {
		const records = await buildRecords(app!);
		const level = records.file('media/level.bin');
		const chime = records.file('media/chime.mp3');
		const photo = records.file('media/photo.png');
		for (const file of [level, chime, photo]) {
			expect(file.inlined).toBe(false);
			expect(file.emitted).toMatch(/-[\w-]{8}\.\w+$/);
			expect(file.bytes).toBe(MEDIA[file.file]);
			expect(Object.keys(file.fetched)).toEqual(['pages/files.tsrx']);
		}
		expect(level.fetched['pages/files.tsrx']).toEqual([FILE_FETCHED.headPreload]);
		expect(level.firstLoadBytes['pages/files.tsrx']).toBe(MEDIA['media/level.bin']);
		const control = chime.usedBy.find(({ kind }) => kind === 'action')!;
		expect(control.consumer).toMatch(/:click$/);
		expect(chime.fetched['pages/files.tsrx']).toContain(
			`${FILE_FETCHED.intent}${control.consumer}`,
		);
		expect(chime.fetched['pages/files.tsrx']).not.toContain(FILE_FETCHED.headPreload);
		expect(photo).toMatchObject({ as: 'image', mediaType: 'image/png' });
	});

	test('the head preloads only the file the first render runs code for, after the code', async () => {
		const records = await buildRecords(app!);
		const files = await (await fetch(`${app!.server.origin}/files`)).text();
		const preloads = files.match(/<link rel="preload"[^>]*>/g) ?? [];
		expect(preloads).toEqual([
			`<link rel="preload" as="fetch" href="/${records.file('media/level.bin').emitted}" crossorigin="anonymous" fetchpriority="low">`,
		]);
		const head = files.slice(0, files.indexOf('</head>'));
		expect(head.lastIndexOf('rel="modulepreload"')).toBeLessThan(head.indexOf('rel="preload"'));
		const home = await (await fetch(app!.server.origin)).text();
		expect(home).not.toContain('rel="preload"');
	});

	test("a control's file is fetched at intent, after its code, and the click fetches nothing", async () => {
		const records = await buildRecords(app!);
		const chime = `/${records.file('media/chime.mp3').emitted}`;
		const level = `/${records.file('media/level.bin').emitted}`;
		const browser = await launchBrowser(chromium);
		try {
			const tab = await browser.newPage();
			const requests: string[] = [];
			tab.on('request', (request) => requests.push(new URL(request.url()).pathname));
			await tab.goto(`${app!.server.origin}/files`, { waitUntil: 'networkidle' });
			await expect.poll(() => tab.locator('canvas').getAttribute('data-bytes')).toBe('9000');
			expect(requests.filter((path) => path === level)).toHaveLength(1);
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
			expect(requests.filter((path) => path === chime)).toHaveLength(1);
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
			expect(requests.filter((path) => path.startsWith('/assets/'))).toEqual([]);
			for (const chunk of fetchAheadChunks) expect(requests).not.toContain(`/build/${chunk}`);
		} finally {
			await browser.close();
		}
	});
});
