import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer, request, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import {
	brotliCompressSync,
	brotliDecompressSync,
	constants,
	createBrotliDecompress,
	createGunzip,
	gunzipSync,
} from 'node:zlib';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { MARKLESS_BUILD_PREFIX } from '@markless/bundler/rolldown';
import {
	compressedAssetsModule,
	PUBLIC_BROTLI_QUALITY,
} from '../../src/vite/nitro-compressed-assets.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let otherHosts = '';
let origin = '';
let close: (() => void) | undefined;

// The held page's data waits on this server, which answers at once unless a test holds it, so a build never waits on it.
const heldAnswers: ServerResponse[] = [];
let holding = false;
const gate = createServer((_request, response) => {
	if (holding) heldAnswers.push(response);
	else response.end();
});
const releaseGate = () => {
	holding = false;
	for (const response of heldAnswers.splice(0)) response.end();
};

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-compressed-assets-'));
	await cp(resolve(import.meta.dirname, '../fixtures/fragment-app'), root, { recursive: true });
	await new Promise<void>((listening) => gate.listen(0, '127.0.0.1', listening));
	const gateUrl = `http://127.0.0.1:${(gate.address() as AddressInfo).port}/`;
	await writeFile(
		join(root, 'pages/held.tsui'),
		[
			"import { computed } from '@markless/core';",
			'',
			'export default function Held() @{',
			'\tconst report = computed(async () => {',
			`\t\tawait fetch(${JSON.stringify(gateUrl)});`,
			"\t\treturn { text: 'report ready' };",
			'\t});',
			'',
			'\t<main data-page="held">',
			'\t\t@try {',
			'\t\t\t<p data-settled>{report.text}</p>',
			'\t\t} @pending {',
			'\t\t\t<p data-pending>loading report</p>',
			'\t\t} @catch {',
			'\t\t\t<p data-failed>report failed</p>',
			'\t\t}',
			'\t</main>',
			'}',
		].join('\n'),
	);
	await cp(join(root, 'pages/large.tsui'), join(root, 'pages/cached.tsui'));
	otherHosts = `${root}-other-hosts`;
	await cp(root, otherHosts, { recursive: true });
	for (const app of [root, otherHosts]) {
		await mkdir(join(app, 'node_modules/@markless'), { recursive: true });
		for (const pkg of ['core', 'router'])
			await symlink(join(packagesRoot, pkg), join(app, 'node_modules/@markless', pkg), 'dir');
		await symlink(
			resolve(packagesRoot, 'router/node_modules/nitro'),
			join(app, 'node_modules/nitro'),
			'dir',
		);
	}
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		await buildFixture({
			root,
			nitro: { routeRules: { '/cached': { swr: 7200 } } },
		});
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	origin = server.origin;
	close = () => server.close();
}, 240_000);

afterAll(async () => {
	close?.();
	releaseGate();
	gate.close();
	for (const app of [root, otherHosts]) if (app) await rm(app, { recursive: true, force: true });
});

function get(path: string, acceptEncoding?: string) {
	return new Promise<{ headers: Record<string, string | string[] | undefined>; body: Buffer }>(
		(done, fail) => {
			const req = request(
				origin + path,
				{
					headers:
						acceptEncoding === undefined ? {} : { 'accept-encoding': acceptEncoding },
				},
				(res) => {
					const chunks: Buffer[] = [];
					res.on('data', (chunk: Buffer) => chunks.push(chunk));
					res.on('end', () =>
						done({ headers: res.headers, body: Buffer.concat(chunks) }),
					);
				},
			);
			req.on('error', fail);
			req.end();
		},
	);
}

async function largestScript(): Promise<string> {
	const dir = join(root, '.output/public', MARKLESS_BUILD_PREFIX);
	const files = (await readdir(dir, { recursive: true })).filter((file) => file.endsWith('.js'));
	const sized = await Promise.all(
		files.map(async (file) => ({ file, size: (await readFile(join(dir, file))).length })),
	);
	return `/${MARKLESS_BUILD_PREFIX}${sized.sort((a, b) => b.size - a.size)[0]!.file}`;
}

async function filesImportingZlib(serverDir: string): Promise<string[]> {
	const files = (await readdir(serverDir, { recursive: true })).filter((file) =>
		/\.m?js$/.test(file),
	);
	expect(files.length).toBeGreaterThan(0);
	const importing: string[] = [];
	for (const file of files)
		if (/['"](?:node:)?zlib['"]/.test(await readFile(join(serverDir, file), 'utf8')))
			importing.push(file);
	return importing;
}

test('the node server compresses its pages with node:zlib', async () => {
	expect(await filesImportingZlib(join(root, '.output/server'))).not.toEqual([]);
});

test.each([
	['bun', '.output/server'],
	['deno-server', '.output/server'],
	['cloudflare-module', '.output/server'],
	['vercel', '.vercel/output/functions'],
	['netlify', '.netlify/v1/functions'],
])(
	'a server built for %s never imports node:zlib',
	async (preset, serverDir) => {
		await buildFixture({ root: otherHosts, nitro: { preset, compatibilityDate: '2026-10-01' } });
		expect(await filesImportingZlib(join(otherHosts, serverDir))).toEqual([]);
	},
	120_000,
);

test('the node server answers a script with its precompressed brotli or gzip copy, and the file itself otherwise', async () => {
	const path = await largestScript();
	const original = await readFile(join(root, '.output/public', path));
	expect(original.length).toBeGreaterThan(1024);

	const br = await get(path, 'gzip, deflate, br, zstd');
	expect(br.headers['content-encoding']).toBe('br');
	expect(String(br.headers.vary)).toMatch(/accept-encoding/i);
	expect(br.headers['content-type']).toMatch(/javascript/);
	expect(br.headers['cache-control']).toContain('immutable');
	expect(Number(br.headers['content-length'])).toBe(br.body.length);
	expect(br.body.length).toBeLessThan(original.length);
	expect(brotliDecompressSync(br.body).equals(original)).toBe(true);

	const gzip = await get(path, 'gzip');
	expect(gzip.headers['content-encoding']).toBe('gzip');
	expect(gunzipSync(gzip.body).equals(original)).toBe(true);

	const plain = await get(path);
	expect(plain.headers['content-encoding']).toBeUndefined();
	expect(plain.body.equals(original)).toBe(true);
});

test('the node server compresses a rendered page for a client that accepts it, and sends it plain otherwise', async () => {
	const plain = await get('/large');
	expect(plain.headers['content-encoding']).toBeUndefined();
	const html = plain.body.toString();
	expect(html).toContain('data-page="large"');

	const br = await get('/large', 'gzip, deflate, br, zstd');
	expect(br.headers['content-encoding']).toBe('br');
	expect(String(br.headers.vary)).toMatch(/accept-encoding/i);
	expect(br.headers['content-type']).toMatch(/text\/html/);
	expect(br.body.length).toBeLessThan(html.length / 5);
	expect(brotliDecompressSync(br.body).toString()).toBe(html);

	const gzip = await get('/large', 'gzip');
	expect(gzip.headers['content-encoding']).toBe('gzip');
	expect(gunzipSync(gzip.body).toString()).toBe(html);

	const fragment = await get('/_markless/fragment/large', 'gzip, br');
	expect(fragment.headers['content-encoding']).toBe('br');
	expect(brotliDecompressSync(fragment.body).toString()).toContain('data-page="large"');
});

test('a page under a cache rule is compressed for each client, stored or fresh, and a check of it stays empty', async () => {
	const fresh = await get('/cached', 'gzip, br');
	expect(fresh.headers['content-encoding']).toBe('br');
	const html = brotliDecompressSync(fresh.body).toString();
	expect(html).toContain('data-page="large"');

	const stored = await get('/cached', 'gzip, br');
	expect(stored.headers['content-encoding']).toBe('br');
	expect(String(stored.headers.vary)).toMatch(/accept-encoding/i);
	expect(brotliDecompressSync(stored.body).toString()).toBe(html);
	const gzip = await get('/cached', 'gzip');
	expect(gzip.headers['content-encoding']).toBe('gzip');
	expect(gunzipSync(gzip.body).toString()).toBe(html);
	const plain = await get('/cached');
	expect(plain.headers['content-encoding']).toBeUndefined();
	expect(plain.body.toString()).toBe(html);

	const same = await fetch(`${origin}/cached`, {
		headers: { 'accept-encoding': 'br', 'if-none-match': String(stored.headers.etag) },
	});
	expect(same.status).toBe(304);
	expect(same.headers.get('content-encoding')).toBeNull();
});

for (const encoding of ['br', 'gzip'] as const)
	test(`a compressed (${encoding}) streaming page still shows its @pending arm before its data is ready`, async () => {
		// The data stays unready until this client has decoded the @pending arm: a compressor that held the arm back would never let it arrive.
		holding = true;
		const seen = await new Promise<{ firstText: string; all: string }>((done, fail) => {
			const req = request(
				origin + '/held',
				{ headers: { 'accept-encoding': encoding } },
				(res) => {
					expect(res.headers['content-encoding']).toBe(encoding);
					const decoder = encoding === 'br' ? createBrotliDecompress() : createGunzip();
					let all = '';
					let firstText = '';
					decoder.on('data', (chunk: Buffer) => {
						all += chunk.toString();
						if (!firstText && all.includes('loading report')) {
							firstText = all;
							releaseGate();
						}
					});
					decoder.on('end', () => done({ firstText, all }));
					decoder.on('error', fail);
					res.pipe(decoder);
				},
			);
			req.on('error', fail);
			req.end();
		});
		expect(seen.firstText).not.toContain('report ready');
		expect(seen.all).toContain('report ready');
	});

test('every file with a gzip copy has a brotli copy written at the public brotli quality', async () => {
	const publicDir = join(root, '.output/public');
	const gzipped = (await readdir(publicDir, { recursive: true })).filter((file) =>
		file.endsWith('.gz'),
	);
	expect(gzipped.length).toBeGreaterThan(0);
	for (const gz of gzipped) {
		const original = await readFile(join(publicDir, gz.slice(0, -3)));
		const br = await readFile(join(publicDir, `${gz.slice(0, -3)}.br`));
		expect(brotliDecompressSync(br).equals(original)).toBe(true);
		const expected = brotliCompressSync(original, {
			params: { [constants.BROTLI_PARAM_QUALITY]: PUBLIC_BROTLI_QUALITY },
		});
		expect(br.equals(expected), gz).toBe(true);
	}
});

test('precompression stays off where the host compresses at its edge, inlines assets, or the app chose', () => {
	const options = (serveStatic: boolean | string) => ({
		options: {
			serveStatic,
			output: { publicDir: '/out/public' },
			plugins: [],
			virtual: {},
		} as {
			plugins: string[];
			virtual: Record<string, string>;
			serveStatic: boolean | string;
			output: { publicDir: string };
			compressPublicAssets?: unknown;
		},
		hooks: { hook: vi.fn() },
	});
	const node = options(true);
	compressedAssetsModule(false).setup(node);
	expect(node.options.compressPublicAssets).toBe(false);
	expect(node.hooks.hook).toHaveBeenCalledOnce();
	for (const nitro of [options(false), options('inline')]) {
		compressedAssetsModule(false).setup(nitro);
		expect(nitro.options.compressPublicAssets).toBeUndefined();
		expect(nitro.hooks.hook).not.toHaveBeenCalled();
	}
	const chosen = options(true);
	compressedAssetsModule(true).setup(chosen);
	expect(chosen.options.compressPublicAssets).toBeUndefined();
	expect(chosen.hooks.hook).not.toHaveBeenCalled();
});

test('the prerenderer a build starts leaves the deployed output to the host preset', () => {
	const module = compressedAssetsModule(false);
	const deployed = {
		options: {
			preset: 'vercel',
			output: { publicDir: '/app/.vercel/output/static' },
			plugins: [],
			virtual: {},
		},
		hooks: { hook: vi.fn() },
	};
	const prerender = {
		options: {
			preset: 'nitro-prerender',
			serveStatic: true,
			output: { publicDir: '/app/.output/public' },
			plugins: [],
			virtual: {},
		} as {
			plugins: string[];
			virtual: Record<string, string>;
			preset: string;
			serveStatic: boolean;
			output: { publicDir: string };
			compressPublicAssets?: unknown;
		},
		hooks: { hook: vi.fn() },
	};
	module.setup(deployed);
	module.setup(prerender);
	expect(prerender.options.compressPublicAssets).toBeUndefined();
});
