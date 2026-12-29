import { EventEmitter } from 'node:events';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { afterEach, expect, test } from 'vitest';
import { devAddedEndpointsPlugin } from '../../src/vite/nitro-dev-added-endpoints.ts';

let root = '';
afterEach(() => rm(root, { recursive: true, force: true }));

type Handler = { readonly handler: string; readonly route?: string };

/** The plugin on a stand-in for the server: `routes` are the addresses Nitro answers after a request. */
async function devServer({ base = '/', ...options }: { base?: string; baseURL?: string; ignore?: string[] } = {}) {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-endpoints-')));
	await mkdir(join(root, 'api'));
	await mkdir(join(root, 'middleware'));
	const nitro = { options, scannedHandlers: [] as Handler[], routing: { sync() {} } };
	const watcher = new EventEmitter();
	let middleware: Function = () => {};
	const { configureServer } = devAddedEndpointsPlugin({ nitro } as never);
	await (configureServer as Function)({
		config: { root, base, logger: console },
		watcher,
		middlewares: { use: (used: Function) => (middleware = used) },
		environments: { nitro: { moduleGraph: { invalidateAll() {} }, hot: { send() {} } } },
	});
	return {
		nitro,
		async add(file: string) {
			await writeFile(join(root, file), 'export default () => 1;\n');
			return join(root, file);
		},
		report: (file: string) => watcher.emit('add', join(root, file)),
		async routes(url: string) {
			await new Promise((next) => middleware({ url }, {}, next));
			return nitro.scannedHandlers.map(({ route }) => route);
		},
	};
}

test('an endpoint whose report comes before the request is routed at that request', async () => {
	const server = await devServer();
	await server.add('api/new.ts');
	server.report('api/new.ts');
	expect(await server.routes('/api/new')).toEqual(['/api/new']);
	expect(await server.routes('/api/new')).toEqual(['/api/new']);
});

test('a reported file outside api keeps its place in the routing', async () => {
	const server = await devServer();
	server.nitro.scannedHandlers = [{ handler: await server.add('middleware/log.ts'), route: '/**' }];
	server.report('middleware/log.ts');
	expect(await server.routes('/api/new')).toEqual(['/**']);
});

test('api/index.ts is routed at the first request for /api', async () => {
	const server = await devServer();
	await server.add('api/index.ts');
	expect(await server.routes('/api?full')).toEqual(['/api']);
});

test('an endpoint of an app served from a folder is routed at the first request', async () => {
	const server = await devServer({ baseURL: '/shop/' });
	await server.add('api/new.ts');
	expect(await server.routes('/shop/api/new')).toEqual(['/api/new']);
});

test('an endpoint is routed at the first request when Vite serves browser files from /api/', async () => {
	const server = await devServer({ base: '/api/' });
	await server.add('api/new.ts');
	expect(await server.routes('/api/new')).toEqual(['/api/new']);
});

test('an app that leaves files out of the scan waits for the scan', async () => {
	const server = await devServer({ ignore: ['api/private/**'] });
	await server.add('api/new.ts');
	expect(await server.routes('/api/new')).toEqual([]);
});
