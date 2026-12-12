import {
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	rm,
	symlink,
	utimes,
	writeFile,
} from 'node:fs/promises';
import { createServer, request as forward, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type BrowserContext } from '@playwright/test';
import { preview } from 'vite';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { markless } from '@markless/bundler/vite';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import {
	IMMUTABLE,
	IMMUTABLE_NAME_REUSED,
	PUBLIC_FILE_IN_BUILD_FOLDER,
	REVALIDATE,
} from '../../src/vite/cache-headers.ts';
import { router } from '../../src/vite/index.ts';
import { DOCUMENT_REVALIDATE } from '../../src/vite/runtime/document-validator.ts';
import { buildFixture } from '../support/fixture-build.ts';

const packagesRoot = resolve(import.meta.dirname, '../../..');

const label = (version: string) => `export const label = "Release ${version}";`;

const FILES: Record<string, string> = {
	'pages/index.tsrx': [
		'import { state } from "@markless/core";',
		'import "../styles/site.css";',
		'import photo from "../media/photo.png";',
		'import { loadLevel } from "../lib/level.ts";',
		'import { label } from "../lib/label.ts";',
		'export default function Home() @{',
		'\tlet shown = state("");',
		'\t<main>',
		'\t\t<h1>{label}</h1>',
		'\t\t<img src={photo} alt="" />',
		'\t\t<img src="/hero.jpg" alt="" />',
		'\t\t<img src="/twin-a.jpg" alt="" />',
		'\t\t<img src="/twin/twin-b.jpg" alt="" />',
		'\t\t<a href="/about">About</a>',
		'\t\t<button type="button" onClick={() => (shown = `${label} ${loadLevel()}`)}>Load {shown}</button>',
		'\t</main>',
		'}',
	].join('\n'),
	'pages/about.tsrx': 'export default function About() @{\n\t<main><h1>About</h1></main>\n}',
	'lib/level.ts': [
		'import level from "../media/level.glb";',
		'export function loadLevel(): string {',
		'\tvoid fetch(level);',
		'\treturn level;',
		'}',
	].join('\n'),
	'lib/label.ts': label('one'),
	'styles/site.css': 'main { background: url(../media/paper.png); }',
};

// Above Vite's 4 KB inline limit, so each file is a file of its own.
const MEDIA: Record<string, number> = {
	'media/photo.png': 6000,
	'media/paper.png': 7000,
	'media/level.glb': 9000,
	'public/hero.jpg': 20000,
	// Two public files with the same bytes.
	'public/twin-a.jpg': 12000,
	'public/twin/twin-b.jpg': 12000,
};

const mediaBytes = (size: number, seed = size) =>
	new Uint8Array(size).map((_, index) => (index * 31 + seed) % 251);

async function writeApp(root: string): Promise<void> {
	for (const dir of ['pages', 'lib', 'media', 'styles', 'public/twin', 'node_modules/@markless'])
		await mkdir(join(root, dir), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	for (const [file, source] of Object.entries(FILES)) await writeFile(join(root, file), source);
	for (const [file, size] of Object.entries(MEDIA))
		await writeFile(join(root, file), mediaBytes(size));
}

/** Gives every file of the app one new modification time, as a checkout or a copy does. */
async function touchEveryFile(root: string, time: Date): Promise<void> {
	const entries = await readdir(root, { recursive: true, withFileTypes: true });
	for (const entry of entries) {
		const file = join(entry.parentPath, entry.name);
		if (entry.isFile() && !file.includes('/node_modules/')) await utimes(file, time, time);
	}
}

type Answered = { readonly url: string; readonly status: number; readonly bytes: number };

/** Counts what reaches the server: a file the browser took from its own cache never shows up here. */
async function countingProxy(
	target: () => string,
): Promise<{ server: Server; origin: string; answered: Answered[] }> {
	const answered: Answered[] = [];
	const server = createServer((incoming, outgoing) => {
		const upstream = new URL(target());
		const sent = forward(
			{
				host: upstream.hostname,
				port: upstream.port,
				path: incoming.url,
				method: incoming.method,
				headers: incoming.headers,
			},
			(response) => {
				let bytes = 0;
				response.on('data', (chunk: Buffer) => (bytes += chunk.length));
				response.on('end', () =>
					answered.push({ url: incoming.url!, status: response.statusCode!, bytes }),
				);
				outgoing.writeHead(response.statusCode!, response.headers);
				response.pipe(outgoing);
			},
		);
		incoming.pipe(sent);
	});
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	const { port } = server.address() as { port: number };
	return { server, origin: `http://127.0.0.1:${port}`, answered };
}

async function visit(context: BrowserContext, origin: string): Promise<void> {
	const tab = await context.newPage();
	await tab.goto(`${origin}/`, { waitUntil: 'load' });
	await tab.getByRole('button').click();
	await tab.waitForLoadState('networkidle');
	await tab.close();
}

const headerOf = async (origin: string, path: string) =>
	(await fetch(`${origin}${path}`)).headers.get('cache-control');

describe('a returning visitor', () => {
	let root = '';
	let server: BuiltServer | undefined;
	beforeAll(async () => {
		root = await mkdtemp(join(tmpdir(), 'markless-return-visits-'));
		await writeApp(root);
		await buildFixture({ root });
		server = await startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root });
	}, 240_000);
	afterAll(async () => {
		await server?.close();
		await rm(root, { recursive: true, force: true });
	});

	test('reuses every content-named file and revalidates everything else', async () => {
		const html = await (await fetch(`${server!.origin}/`)).text();
		const chunk = /\/build\/[^"]+\.js/.exec(html)![0];
		const stylesheet = /\/assets\/[^"]+\.css/.exec(html)?.[0];

		expect(await headerOf(server!.origin, chunk)).toBe(IMMUTABLE);
		if (stylesheet) expect(await headerOf(server!.origin, stylesheet)).toBe(IMMUTABLE);
		expect(await headerOf(server!.origin, '/hero.jpg')).toBe(REVALIDATE);
		expect(await headerOf(server!.origin, '/')).toBe(DOCUMENT_REVALIDATE);
	});

	test('after a rebuild that changes one module, fetches only the files that changed', async () => {
		const proxy = await countingProxy(() => server!.origin);
		const browser = await launchBrowser(chromium);
		try {
			const context = await browser.newContext();
			await visit(context, proxy.origin);
			const before = new Set(proxy.answered.map((entry) => entry.url));
			proxy.answered.length = 0;

			await server!.close();
			await writeFile(join(root, 'lib/label.ts'), label('two'));
			await buildFixture({ root });
			server = await startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root });
			await visit(context, proxy.origin);

			// The page and its fragment list the new chunk names, so they change too; every file they share is reused or revalidated.
			const pages = (url: string) => url === '/' || url.startsWith('/_markless/fragment/');
			const downloaded = proxy.answered
				.filter((entry) => entry.status === 200)
				.map((entry) => entry.url);
			const changedFiles = downloaded.filter((url) => !pages(url));
			expect(downloaded).toContain('/');
			expect(changedFiles.length).toBeGreaterThan(0);
			expect(changedFiles.every((url) => url.startsWith('/build/') && !before.has(url))).toBe(
				true,
			);
			expect(
				proxy.answered
					.filter((entry) => before.has(entry.url) && !pages(entry.url))
					.every((entry) => entry.status === 304),
			).toBe(true);
		} finally {
			await browser.close();
			proxy.server.close();
		}
	}, 240_000);

	test('vite preview sends the same headers', async () => {
		const server = await preview({
			root,
			configFile: false,
			logLevel: 'silent',
			plugins: [markless(), router()],
			preview: { port: 0, host: '127.0.0.1' },
		});
		try {
			const origin = server.resolvedUrls!.local[0]!.replace(/\/$/, '');
			const html = await (await fetch(`${origin}/`)).text();
			const chunk = /\/build\/[^"]+\.js/.exec(html)![0];

			expect(await headerOf(origin, chunk)).toBe(IMMUTABLE);
			expect(await headerOf(origin, '/hero.jpg')).toBe(REVALIDATE);
			expect(await headerOf(origin, '/')).toBe(DOCUMENT_REVALIDATE);
		} finally {
			await server.close();
		}
	}, 60_000);

	test('a build that would reuse a content name for new bytes fails', async () => {
		const ledgerFile = join(root, 'node_modules/.cache/markless/immutable-names.json');
		const ledger = JSON.parse(await readFile(ledgerFile, 'utf8')) as Record<string, string>;
		const [name] = Object.keys(ledger).filter((file) => file.startsWith('build/'));
		await writeFile(ledgerFile, JSON.stringify({ ...ledger, [name!]: 'other bytes' }));

		await expect(buildFixture({ root })).rejects.toThrow(IMMUTABLE_NAME_REUSED);
	}, 240_000);

	test('a public/ file in a folder the build names by content fails the build', async () => {
		await mkdir(join(root, 'public/build'), { recursive: true });
		await writeFile(join(root, 'public/build/notes.txt'), 'not named by its bytes');

		await expect(buildFixture({ root })).rejects.toThrow(PUBLIC_FILE_IN_BUILD_FOLDER);
		await rm(join(root, 'public/build'), { recursive: true });
	}, 240_000);
});

type Host = { readonly origin: string; close(): Promise<void> };

const HOSTS: Record<string, (root: string) => Promise<Host>> = {
	node: async (root) => startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root }),
	'vite preview': async (root) => {
		const server = await preview({
			root,
			configFile: false,
			logLevel: 'silent',
			plugins: [markless(), router()],
			preview: { port: 0, host: '127.0.0.1' },
		});
		return {
			origin: server.resolvedUrls!.local[0]!.replace(/\/$/, ''),
			close: () => server.close(),
		};
	},
};

const PUBLIC_FILES = ['/hero.jpg', '/twin-a.jpg', '/twin/twin-b.jpg'];

describe.each(Object.keys(HOSTS))('a public file on %s', (kind) => {
	const start = HOSTS[kind]!;
	let root = '';
	let rebuilt = '';
	let host: Host | undefined;
	let proxy: Awaited<ReturnType<typeof countingProxy>> | undefined;
	let browser: Awaited<ReturnType<typeof launchBrowser>> | undefined;
	let context: BrowserContext | undefined;
	const firstTags = new Map<string, string | null>();
	const firstVisit = new Set<string>();

	const validatorOf = async (path: string) => {
		const response = await fetch(`${host!.origin}${path}`);
		await response.arrayBuffer();
		return {
			etag: response.headers.get('etag'),
			modified: response.headers.get('last-modified'),
		};
	};

	beforeAll(async () => {
		root = await mkdtemp(join(tmpdir(), 'markless-public-validators-'));
		await writeApp(root);
		await buildFixture({ root });
		host = await start(root);
		proxy = await countingProxy(() => host!.origin);
		browser = await launchBrowser(chromium);
		context = await browser.newContext();
	}, 240_000);
	afterAll(async () => {
		await browser?.close();
		proxy?.server.close();
		await host?.close();
		for (const dir of [root, rebuilt].filter(Boolean))
			await rm(dir, { recursive: true, force: true });
	});

	test('carries a validator made of its bytes alone', async () => {
		for (const path of PUBLIC_FILES) {
			const { etag, modified } = await validatorOf(path);
			expect(etag, path).toBeTruthy();
			expect(modified, path).toBeNull();
			firstTags.set(path, etag);
		}
		expect(firstTags.get('/twin-a.jpg')).toBe(firstTags.get('/twin/twin-b.jpg'));
	});

	test('a revisit without a rebuild gets a 304 for everything it asks about', async () => {
		await visit(context!, proxy!.origin);
		for (const entry of proxy!.answered) firstVisit.add(entry.url);
		proxy!.answered.length = 0;

		await visit(context!, proxy!.origin);

		expect(proxy!.answered.map((entry) => entry.url)).toEqual(
			expect.arrayContaining(PUBLIC_FILES),
		);
		expect(proxy!.answered.filter((entry) => entry.status !== 304)).toEqual([]);
		expect(proxy!.answered.reduce((sum, entry) => sum + entry.bytes, 0)).toBe(0);
	}, 60_000);

	test('after a rebuild with new modification times, downloads only the files that changed', async () => {
		proxy!.answered.length = 0;
		await host!.close();
		// A fresh checkout on the deploy machine: the same app, one module and one public file changed.
		rebuilt = await mkdtemp(join(tmpdir(), 'markless-public-validators-'));
		await writeApp(rebuilt);
		await writeFile(join(rebuilt, 'lib/label.ts'), label('two'));
		await writeFile(join(rebuilt, 'public/twin/twin-b.jpg'), mediaBytes(12000, 7));
		await touchEveryFile(rebuilt, new Date(Date.now() + 60_000));
		await buildFixture({ root: rebuilt });
		host = await start(rebuilt);

		await visit(context!, proxy!.origin);

		const pages = (url: string) => url === '/' || url.startsWith('/_markless/fragment/');
		const downloaded = proxy!.answered.filter(
			(entry) => entry.status === 200 && !pages(entry.url),
		);
		const changedPublic = downloaded.filter((entry) => !entry.url.startsWith('/build/'));
		expect(changedPublic).toEqual([{ url: '/twin/twin-b.jpg', status: 200, bytes: 12000 }]);
		expect(
			downloaded
				.filter((entry) => entry.url.startsWith('/build/'))
				.every((entry) => !firstVisit.has(entry.url)),
		).toBe(true);
		const revalidated = proxy!.answered.filter(
			(entry) =>
				firstVisit.has(entry.url) && !pages(entry.url) && entry.url !== '/twin/twin-b.jpg',
		);
		expect(revalidated.map((entry) => entry.url)).toEqual(
			expect.arrayContaining(['/hero.jpg', '/twin-a.jpg']),
		);
		expect(revalidated.filter((entry) => entry.status !== 304)).toEqual([]);
		expect(revalidated.reduce((sum, entry) => sum + entry.bytes, 0)).toBe(0);

		expect((await validatorOf('/hero.jpg')).etag).toBe(firstTags.get('/hero.jpg'));
		expect((await validatorOf('/twin-a.jpg')).etag).toBe(firstTags.get('/twin-a.jpg'));
		expect((await validatorOf('/twin/twin-b.jpg')).etag).not.toBe(
			firstTags.get('/twin/twin-b.jpg'),
		);
	}, 240_000);
});
