import {
	cp,
	mkdir,
	mkdtemp,
	readFile,
	readdir,
	realpath,
	rm,
	symlink,
	writeFile,
} from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, describe, expect, test, vi } from 'vitest';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { marklessBuildManifestPath } from '../../../bundler/src/build/build-manifests.ts';
import {
	MARKLESS_BYTE_ATTRIBUTION,
	type ByteAttribution,
} from '../../../bundler/src/build/byte-attribution.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev } from '../support/fixture-dev.ts';

// server/ holds server-only code; pages/index.tsrx reaches it only through lib/quotes.ts's import.meta.env.SSR half.
// Each cases/ page reaches server-only code or a server env value at top level, as an author might by mistake.

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });

const SERVER_IN_BROWSER_ERROR = 'MARKLESS_SERVER_IN_BROWSER';
const BUILD_KEY = 'build-machine-vendor-key-41c2';
const RUN_KEY = 'run-time-vendor-key-88e0';
const DOTENV_KEY = 'dotenv-vendor-key-7d3f';

const packagesRoot = resolve(import.meta.dirname, '../../..');
const caseInsensitiveFiles = existsSync(
	resolve(import.meta.dirname, '../FIXTURES/server-boundary-app'),
);
const roots: string[] = [];

async function app(extraPage?: string): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-server-boundary-')));
	roots.push(root);
	const fixture = resolve(import.meta.dirname, '../fixtures/server-boundary-app');
	await cp(fixture, root, {
		recursive: true,
		filter: (source) => !source.startsWith(join(fixture, 'cases')),
	});
	if (extraPage)
		await cp(
			join(fixture, 'cases', `${extraPage}.tsrx`),
			join(root, 'pages', `${extraPage}.tsrx`),
		);
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	await writeFile(
		join(root, 'vendor/fake-pool/package.json'),
		JSON.stringify({ name: 'fake-pool', type: 'module', exports: './index.js' }),
	);
	await symlink(join(root, 'vendor/fake-pool'), join(root, 'node_modules/fake-pool'), 'dir');
	return root;
}

// Vite applies tsconfig paths only to files the tsconfig includes, and a folder entry covers no .tsrx file.
async function withAliasSetup(root: string): Promise<void> {
	await writeFile(
		join(root, 'package.json'),
		JSON.stringify({
			name: 'server-boundary-app',
			private: true,
			imports: { '#server/*': './server/*' },
		}),
	);
	await writeFile(
		join(root, 'tsconfig.json'),
		JSON.stringify({
			compilerOptions: { paths: { '@/*': ['./*'] } },
			include: ['**/*.ts', '**/*.tsrx'],
			exclude: ['node_modules', '.output'],
		}),
	);
}

async function buildError(root: string, resolveOptions?: Record<string, unknown>): Promise<string> {
	vi.stubEnv('VENDOR_API_KEY', BUILD_KEY);
	try {
		await buildFixture({ root, ...(resolveOptions && { resolve: resolveOptions }) });
	} catch (error) {
		return (error as Error).message;
	} finally {
		vi.unstubAllEnvs();
	}
	throw new Error(`the build of ${root} finished; it should have stopped`);
}

// Each named module appears in the error on its own line, in the order the import chain reaches it.
function expectChain(message: string, modules: readonly string[]): void {
	const lines = message
		.split('\n')
		.map((line) => line.replace(/^\s*(?:→ (?:import\(\) )?)?/, ''));
	const at = modules.map((module) => lines.findIndex((line) => line === module));
	expect(at, message).not.toContain(-1);
	expect(at, message).toEqual(at.toSorted((a, b) => a - b));
}

async function filesUnder(dir: string): Promise<string[]> {
	const entries = await readdir(dir, { recursive: true, withFileTypes: true });
	return entries
		.filter((entry) => entry.isFile())
		.map((entry) => join(entry.parentPath, entry.name));
}

afterAll(async () => {
	await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
});

describe('server-only code and server env values stay out of the browser', () => {
	test('a page that imports a server/ module at top level stops the build with the import chain', async () => {
		const message = await buildError(await app('server-import'));
		expect(message).toContain(SERVER_IN_BROWSER_ERROR);
		expectChain(message, ['pages/server-import.tsrx', 'server/vendors.ts']);
	});

	test('a package reached through a server/ module stops the build at the server/ module', async () => {
		const message = await buildError(await app('server-pool-import'));
		expect(message).toContain(SERVER_IN_BROWSER_ERROR);
		expectChain(message, ['pages/server-pool-import.tsrx', 'server/pool.ts']);
	});

	test.skipIf(!caseInsensitiveFiles)(
		'a server/ module spelled with other letter case stops the build',
		async () => {
			const message = await buildError(await app('server-case'));
			expect(message).toContain(SERVER_IN_BROWSER_ERROR);
			expectChain(message, ['pages/server-case.tsrx', 'Server/rates.ts']);
			expect(message).toContain('is server-only');
		},
	);

	test.each([
		[
			'a Vite resolve.alias',
			'aliased-server-import',
			(root: string) => ({ alias: { '@': root } }),
		],
		[
			'tsconfig paths read by resolve.tsconfigPaths',
			'aliased-server-import',
			() => ({ tsconfigPaths: true }),
		],
		['a package.json imports entry', 'subpath-server-import', () => ({})],
	])(
		'a page that imports a server/ module through %s stops the build',
		async (_, page, options) => {
			const root = await app(page);
			await withAliasSetup(root);
			const message = await buildError(root, options(root));
			expect(message).toContain(SERVER_IN_BROWSER_ERROR);
			expectChain(message, [`pages/${page}.tsrx`, 'server/vendors.ts']);
		},
	);

	test('page code that reads a server env value stops the build and names the value', async () => {
		const message = await buildError(await app('env-read'));
		expect(message).toContain(SERVER_IN_BROWSER_ERROR);
		expect(message).toContain('VENDOR_API_KEY');
		expectChain(message, ['pages/env-read.tsrx']);
		expect(message).not.toContain(BUILD_KEY);
	});

	test('the import.meta.env.SSR split keeps server/ and the key out of the browser and reads the key at run time', async () => {
		const root = await app();
		vi.stubEnv('VENDOR_API_KEY', BUILD_KEY);
		try {
			await buildFixture({ root });
		} finally {
			vi.unstubAllEnvs();
		}
		const publicDir = join(root, '.output/public');
		const attribution = JSON.parse(
			await readFile(marklessBuildManifestPath(publicDir, MARKLESS_BYTE_ATTRIBUTION), 'utf8'),
		) as ByteAttribution;
		const shipped = Object.values(attribution.chunks).flatMap((chunk) =>
			chunk.modules.map(([, key]) => key),
		);
		expect(shipped).toContain('lib/quotes.ts');
		expect(shipped.filter((key) => key.startsWith('server/'))).toEqual([]);
		for (const file of await filesUnder(publicDir)) {
			const bytes = await readFile(file, 'utf8');
			expect(bytes.includes(BUILD_KEY), file).toBe(false);
			expect(bytes.includes(DOTENV_KEY), file).toBe(false);
		}
		const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
			env: { PATH: process.env.PATH, HOST: '127.0.0.1', VENDOR_API_KEY: RUN_KEY },
		});
		try {
			const html = await (await fetch(`${server.origin}/`)).text();
			expect(html).toContain(`<p data-total="">${100 + RUN_KEY.length}</p>`);
			expect(html).not.toContain(RUN_KEY);
			expect(await (await fetch(`${server.origin}/api/quote?jobs=2`)).json()).toEqual({
				total: 200 + RUN_KEY.length,
			});
		} finally {
			await server.close();
		}
	});

	test('the dev server serves pages and endpoints but no server-only source, however it is spelled', async () => {
		const root = await app();
		await symlink(join(root, 'server'), join(root, 'vendor-code'), 'dir');
		const server = await startFixtureDev(root);
		try {
			expect((await fetch(`${server.origin}/`)).status).toBe(200);
			expect(await (await fetch(`${server.origin}/api/quote?jobs=2`)).json()).toMatchObject({
				total: expect.any(Number),
			});
			const spellings = [
				'/server/vendors.ts',
				'/server/vendors.ts?raw',
				'/server/vendors.ts?import',
				'/api/quote.ts',
				'/vendor-code/vendors.ts',
				...(caseInsensitiveFiles ? ['/Server/vendors.ts'] : []),
			];
			for (const path of spellings) {
				const response = await fetch(`${server.origin}${path}`);
				const body = await response.text();
				expect(response.ok, path).toBe(false);
				expect(body, path).toContain(SERVER_IN_BROWSER_ERROR);
				expect(body, path).not.toContain('VENDOR_API_KEY');
				expect(body, path).not.toContain('Response.json');
			}
		} finally {
			await server.close();
		}
	});

	test('a page and its lib module reached through tsconfig paths and package.json imports build, and server/ stays out of the browser', async () => {
		const root = await app('aliased-quotes');
		await withAliasSetup(root);
		vi.stubEnv('VENDOR_API_KEY', BUILD_KEY);
		try {
			await buildFixture({ root, resolve: { tsconfigPaths: true } });
		} finally {
			vi.unstubAllEnvs();
		}
		const attribution = JSON.parse(
			await readFile(
				marklessBuildManifestPath(join(root, '.output/public'), MARKLESS_BYTE_ATTRIBUTION),
				'utf8',
			),
		) as ByteAttribution;
		const shipped = Object.values(attribution.chunks).flatMap((chunk) =>
			chunk.modules.map(([, key]) => key),
		);
		expect(shipped).toContain('lib/aliased-quotes.ts');
		expect(shipped.filter((key) => key.startsWith('server/'))).toEqual([]);
		const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
			env: { PATH: process.env.PATH, HOST: '127.0.0.1', VENDOR_API_KEY: RUN_KEY },
		});
		try {
			const html = await (await fetch(`${server.origin}/aliased-quotes`)).text();
			expect(html).toContain(`<p data-total="">${100 + RUN_KEY.length}</p>`);
		} finally {
			await server.close();
		}
	});
});
