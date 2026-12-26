import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { build as viteBuild, createLogger, createServer, type Plugin } from 'vite';
import { markless } from '../src/vite/index.ts';
import { marklessSourceAliases } from './helpers.ts';

// The dev server and a build compile a page from the same facts, so they reach the same verdict on it.

vi.setConfig({ testTimeout: 60_000 });

const repo = resolve(import.meta.dirname, '../../..');
let root = '';
let page = '';

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-dev-build-route-verdict-')));
	await mkdir(join(root, 'pages'), { recursive: true });
	await mkdir(join(root, 'components'), { recursive: true });
	await writeFile(join(root, 'index.html'), '<html><head></head><body></body></html>');
	await writeFile(
		join(root, 'components/notice.tsui'),
		"export default function Notice({ message }: { readonly message: string }) @{\n\t<p hidden={message === ''}>{message}</p>\n}\n",
	);
	page = join(root, 'pages/index.tsui');
	await writeFile(
		page,
		"import Notice from '../components/notice.tsui';\n\n" +
			"export default function Home({ http }: { readonly http: { readonly request: Request } }) @{\n\tconst message = http.request.headers.get('x-refused') ?? '';\n\n\t<main>\n\t\t<Notice message={message} />\n\t</main>\n}\n",
	);
});

afterAll(async () => {
	if (root) await rm(root, { recursive: true, force: true });
});

// As the router does: every file under pages/ is a page the router renders.
const routes = (): Plugin => ({
	name: 'test:route-modules',
	configResolved(config) {
		type Api = {
			declareRouteModules?: (isRoute: (id: string) => boolean) => void;
			declareServerOnlyProps?: (
				resolve: (
					id: string,
				) =>
					| ReadonlyArray<{ exportName: string; propName: string; description: string }>
					| undefined,
			) => void;
		};
		const api = config.plugins
			.map((plugin) => (plugin as { api?: Api }).api)
			.find((candidate) => typeof candidate?.declareRouteModules === 'function');
		const isPage = (moduleId: string) => moduleId.includes('pages/');
		api!.declareRouteModules!(isPage);
		api!.declareServerOnlyProps!((moduleId) =>
			isPage(moduleId)
				? [{ exportName: 'default', propName: 'http', description: 'the request' }]
				: undefined,
		);
	},
});

const note = (into: Set<string>, text: string) => {
	for (const [code] of text.matchAll(/MARKLESS_[A-Z_]+/g))
		if (code !== 'MARKLESS_COMPILE_BLOCKED') into.add(code);
};
const logger = (into: Set<string>) => {
	const base = createLogger('silent');
	return {
		...base,
		warn: (text: string) => note(into, text),
		warnOnce: (text: string) => note(into, text),
	};
};

const codeOf = (error: unknown) => {
	const text = String((error as Error)?.message ?? error);
	return (
		[...text.matchAll(/MARKLESS_[A-Z_]+/g)]
			.map((m) => m[0])
			.filter((c) => c !== 'MARKLESS_COMPILE_BLOCKED')[0] ?? text.slice(0, 300)
	);
};

async function devVerdict(file = '/pages/index.tsui', also: string[] = []): Promise<string> {
	const warned = new Set<string>();
	const server = await createServer({
		configFile: false,
		root,
		customLogger: logger(warned),
		plugins: [...markless(), routes()],
		resolve: { alias: marklessSourceAliases(repo) },
		server: { middlewareMode: true, ws: false, watch: null },
	});
	try {
		await server.environments.client.pluginContainer.buildStart({});
		for (const environment of ['client', 'ssr'] as const)
			for (const each of [file, ...also])
				await server.environments[environment]
					.transformRequest(each)
					.catch((error: Error) => {
						throw new Error(`${environment} ${each}: ${error.message}`);
					});
		return warned.size ? [...warned].sort().join(',') : 'accepted';
	} catch (error) {
		return codeOf(error);
	} finally {
		await server.close();
	}
}

async function buildVerdict(input = page): Promise<string> {
	const warned = new Set<string>();
	try {
		await viteBuild({
			configFile: false,
			root,
			customLogger: logger(warned),
			plugins: [...markless(), routes()],
			resolve: { alias: marklessSourceAliases(repo) },
			build: {
				write: false,
				rolldownOptions: {
					input,
					preserveEntrySignatures: 'exports-only',
					onwarn: (warning) => note(warned, warning.message),
				},
			},
		});
		return warned.size ? [...warned].sort().join(',') : 'accepted';
	} catch (error) {
		return codeOf(error);
	}
}

test('a page passing a value it reads from the request to a child gets the same verdict in dev and in a build', async () => {
	const build = await buildVerdict();
	const dev = await devVerdict();
	expect(build).toBe('accepted');
	expect(dev).toBe(build);
});
