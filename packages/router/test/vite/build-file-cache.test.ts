import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { afterAll, describe, expect, test } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { filesImportingZlib } from '../support/zlib-imports.ts';

// Pages and public files below /build share the folder with the build's own hashed files, which alone never change.

const page = (title: string) => `export default function Page() @{ <h1>${title}</h1> }\n`;

const APP_FILES: Record<string, string | Buffer> = {
	'pages/index.tsui':
		'import level from "../media/level.glb";\nexport default function Home() @{ <a href={level}>Level</a> }\n',
	'pages/build/plans.tsui': page('Plans'),
	'pages/build/live.tsui': page('Live'),
	'media/level.glb': Buffer.alloc(6000),
	'public/build/notes.txt': 'notes',
	'public/terms.html': '<!doctype html><title>Terms</title>',
	'public/build/app.js': 'globalThis.app = 1;\n',
	'public/build/chunk-loader.js': 'globalThis.loader = 1;\n',
	// Ten letters after the dash, as long as the hash of a file the build names.
	'public/build/assets/hero-background.png': Buffer.alloc(100),
};

const APP_ADDRESSES = [
	'/build/plans',
	'/build/live',
	'/build/notes.txt',
	'/build/app.js',
	'/build/chunk-loader.js',
	'/build/assets/hero-background.png',
];

const roots: string[] = [];
const servers: BuiltServer[] = [];

afterAll(async () => {
	for (const server of servers) await server.close();
	await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
});

async function builtApp(nitro: Record<string, unknown>): Promise<string> {
	const root = await mkdtemp(join(tmpdir(), 'markless-build-file-cache-'));
	roots.push(root);
	await cp(
		resolve(import.meta.dirname, '../fixtures/prerender-app/document.tsui'),
		join(root, 'document.tsui'),
	);
	for (const [file, source] of Object.entries(APP_FILES)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(
			resolve(import.meta.dirname, '../../..', pkg),
			join(root, 'node_modules/@markless', pkg),
			'dir',
		);
	await buildFixture({
		root,
		nitro: {
			compatibilityDate: '2026-10-01',
			...nitro,
			routeRules: { '/build/plans': { prerender: true }, ...(nitro.routeRules as object) },
		},
	});
	return root;
}

/** Addresses of the build's own chunks and of the model it named by its content. */
async function ownAddresses(publicDir: string): Promise<string[]> {
	const folder = join(publicDir, 'build');
	const chunks = (await readdir(folder)).filter((file) => /^chunk-.{8}\.js$/.test(file));
	const models = (await readdir(join(folder, 'assets'))).filter((file) =>
		/^level-.{10}\.glb$/.test(file),
	);
	expect(chunks.length).toBeGreaterThan(0);
	expect(models).toHaveLength(1);
	return [...chunks, `assets/${models[0]}`].map((file) => `/build/${file}`);
}

async function expectOnlyOwnFilesImmutable(
	publicDir: string,
	cacheOf: (address: string) => string | null | Promise<string | null>,
): Promise<void> {
	for (const address of await ownAddresses(publicDir))
		expect(await cacheOf(address), address).toBe('public, max-age=31536000, immutable');
	for (const address of APP_ADDRESSES)
		expect((await cacheOf(address)) ?? '', address).not.toContain('immutable');
}

/** What a `_headers` file sets: a `*` takes any characters, and values of rules that both match are joined. */
function headersFileCache(text: string) {
	const rules: { pattern: RegExp; lines: string[] }[] = [];
	for (const line of text.split('\n').filter(Boolean)) {
		if (/^\s/.test(line)) rules.at(-1)!.lines.push(line.trim());
		else
			rules.push({
				pattern: new RegExp(
					`^${line.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace('*', '.*')}$`,
				),
				lines: [],
			});
	}
	return (address: string): string | null => {
		let values: string[] = [];
		for (const { lines } of rules.filter(({ pattern }) => pattern.test(address))) {
			if (lines.includes('! cache-control')) values = [];
			for (const line of lines)
				if (line.startsWith('cache-control: ')) values.push(line.slice(15));
		}
		return values.length > 0 ? values.join(', ') : null;
	};
}

interface VercelRoute {
	readonly src?: string;
	readonly handle?: string;
	readonly continue?: boolean;
	readonly has?: unknown;
	readonly dest?: string;
	readonly headers?: Readonly<Record<string, string>>;
}

/**
 * What Vercel's routes set and serve before it looks for a file, for a browser that takes brotli or one that does not.
 * Vercel matches a pattern against the whole address.
 */
function vercelAnswer(routes: readonly VercelRoute[], address: string, brotli: boolean) {
	let cache: string | null = null;
	for (const route of routes) {
		if (route.handle) break;
		if (!new RegExp(`^(?:${route.src})$`).test(address) || (route.has && !brotli)) continue;
		cache = route.headers?.['cache-control'] ?? cache;
		if (!route.continue) return { cache, endedBy: route.dest ? 'rewrite' : 'rule' };
	}
	return { cache, endedBy: 'files' };
}

describe("only the build's own files are kept for a year, and HTML files are asked for again", () => {
	test('on a Node server', async () => {
		const root = await builtApp({});
		const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
			env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
		});
		servers.push(server);
		await expectOnlyOwnFilesImmutable(join(root, '.output/public'), async (address) => {
			const response = await fetch(server.origin + address);
			expect(response.status, address).toBe(200);
			return response.headers.get('cache-control');
		});
		const [chunk] = await ownAddresses(join(root, '.output/public'));
		const etag = (await fetch(server.origin + chunk!)).headers.get('etag')!;
		const again = await fetch(server.origin + chunk!, { headers: { 'if-none-match': etag } });
		expect(again.status).toBe(304);
		expect(again.headers.get('cache-control')).toContain('immutable');
		for (const address of [
			'/build/plans',
			'/build/plans/',
			'/_markless/fragment/build/plans',
			'/terms.html',
		]) {
			const first = await fetch(server.origin + address);
			expect(first.status, address).toBe(200);
			expect(first.headers.get('cache-control'), address).toBe('no-cache');
			const unchanged = await fetch(server.origin + address, {
				headers: { 'if-none-match': first.headers.get('etag')! },
			});
			expect(unchanged.status, address).toBe(304);
			expect(unchanged.headers.get('cache-control'), address).toBe('no-cache');
		}
		for (const address of ['/build/live', '/build/notes.txt'])
			expect((await fetch(server.origin + address)).headers.get('cache-control')).toBeNull();
		const gone = await fetch(`${server.origin}/build/chunk-GONE1234.js`);
		expect(gone.status).toBe(404);
		expect(gone.headers.get('cache-control') ?? '').not.toContain('immutable');
	}, 120_000);

	test('on a Node server whose app sets its own rule for the folder', async () => {
		const own = 'public, max-age=60';
		const root = await builtApp({
			routeRules: { '/build/**': { headers: { 'cache-control': own } } },
		});
		const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
			env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
		});
		servers.push(server);
		const [chunk] = await ownAddresses(join(root, '.output/public'));
		for (const address of [chunk!, '/build/plans'])
			expect((await fetch(server.origin + address)).headers.get('cache-control')).toBe(own);
	}, 120_000);

	test('on Vercel', async () => {
		const root = await builtApp({ preset: 'vercel' });
		const { routes } = JSON.parse(
			await readFile(join(root, '.vercel/output/config.json'), 'utf8'),
		) as { routes: VercelRoute[] };
		for (const brotli of [true, false])
			await expectOnlyOwnFilesImmutable(
				join(root, '.vercel/output/static'),
				(address) => vercelAnswer(routes, address, brotli).cache,
			);
		for (const address of APP_ADDRESSES)
			expect(vercelAnswer(routes, address, false).endedBy, address).toBe('files');
		expect(await filesImportingZlib(join(root, '.vercel/output/functions'))).toEqual([]);
	}, 120_000);

	test.each([
		['cloudflare-module', '.output/public', '.output/public/_headers', '.output/server'],
		['cloudflare-pages', 'dist', 'dist/_headers', undefined],
		['netlify', 'dist', 'dist/_headers', '.netlify/v1/functions'],
	])(
		'on %s',
		async (preset, publicDir, headersFile, serverDir) => {
			const root = await builtApp({ preset });
			const text = await readFile(join(root, headersFile), 'utf8');
			await expectOnlyOwnFilesImmutable(join(root, publicDir), headersFileCache(text));
			if (serverDir) expect(await filesImportingZlib(join(root, serverDir))).toEqual([]);
		},
		120_000,
	);
});
