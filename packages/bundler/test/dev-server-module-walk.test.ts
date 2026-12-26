import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { createServer, type ViteDevServer } from 'vite';
import { afterEach, expect, test, vi } from 'vitest';
import { markless } from '../src/vite/index.ts';
import { normalizeVirtualId } from '../src/virtual-ids.ts';
import { marklessSourceAliases } from './helpers.ts';

// In dev, which of a page's imports are server code: judged by the package's own files, and again after an edit.

// A dev server start takes several seconds on a loaded machine.
vi.setConfig({ testTimeout: 30_000 });

const roots: string[] = [];
const servers: ViteDevServer[] = [];
afterEach(async () => {
	await Promise.all(servers.splice(0).map((server) => server.close()));
	await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const page = `import { computed, state } from '@markless/core';
import { total } from '../lib/total.ts';

export default function Root() @{
	const sum = computed(async () => total());
	let presses = state(0);
	<main>
		@try { <p>{sum}</p> } @pending { <p>Loading</p> }
		<button type="button" onClick={() => presses++}>{presses}</button>
	</main>
}
`;

async function dev(files: Record<string, string>) {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-dev-server-walk-')));
	roots.push(root);
	for (const [file, source] of Object.entries({ ...files, 'src/root.tsui': page })) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	const server = await createServer({
		root,
		configFile: false,
		logLevel: 'silent',
		appType: 'custom',
		plugins: [markless({ executionLog: 'never' })],
		resolve: { alias: marklessSourceAliases(resolve(import.meta.dirname, '../../..')) },
		// Vite would otherwise fetch what the page's module imports by itself, which queues packages too.
		server: { middlewareMode: true, ws: false, watch: null, preTransformRequests: false },
	});
	servers.push(server);
	const client = server.environments.client;
	// What the browser is given to work the page's values out with.
	const symbolCode = async () => {
		await client.transformRequest('/src/root.tsui');
		const symbols = [...client.moduleGraph.idToModuleMap.values()].filter(({ id }) =>
			normalizeVirtualId(id!).startsWith('virtual:markless:symbol:'),
		);
		const codes = await Promise.all(symbols.map(({ url }) => client.transformRequest(url)));
		return codes.map((result) => result!.code).join('\n');
	};
	return { root, server, client, symbolCode };
}

test('a package only a server module imports is judged by its own files and never queued for the browser', async () => {
	const { client, symbolCode } = await dev({
		'node_modules/host/package.json': '{"name":"host","type":"module","exports":"./index.js"}',
		'node_modules/host/index.js': "export { ask } from './inner.js';\n",
		'node_modules/host/inner.js':
			"import { AsyncLocalStorage } from 'node:async_hooks';\nexport const ask = () => new AsyncLocalStorage();\n",
		'lib/total.ts': "import { ask } from 'host';\nexport const total = async () => String(ask());\n",
	});
	expect(await symbolCode()).not.toContain('/lib/total.ts');
	const { discovered, optimized } = client.depsOptimizer!.metadata;
	expect(Object.keys({ ...discovered, ...optimized })).not.toContain('host');
});

test('an edit two imports below a page that adds a server read takes the module out of its browser code', async () => {
	const { root, server, symbolCode } = await dev({
		'lib/rate.ts': "export const rate = () => '3';\n",
		'lib/total.ts': "import { rate } from './rate.ts';\nexport const total = async () => rate();\n",
	});
	expect(await symbolCode()).toContain('/lib/total.ts');
	const rate = join(root, 'lib/rate.ts');
	await writeFile(rate, 'export const rate = () => process.env.RATE_KEY;\n');
	server.watcher.emit('change', rate);
	await expect.poll(symbolCode).not.toContain('/lib/total.ts');
});
