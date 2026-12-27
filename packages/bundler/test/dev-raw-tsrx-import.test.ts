import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createServer, type ViteDevServer } from 'vite';
import { markless } from '../src/vite/index.ts';
import { marklessSourceAliases } from './helpers.ts';

const root = resolve(import.meta.dirname, '../../..');
let fixtureRoot = '';
let server: ViteDevServer | undefined;

const SOURCE =
	"import { state } from '@markless/core';\n\n" +
	'export default function Counter() @{\n' +
	'\tlet count = state(0);\n' +
	'\t<button onClick={() => count++}>{count}</button>\n}\n';

beforeAll(async () => {
	fixtureRoot = await realpath(await mkdtemp(join(tmpdir(), 'markless-dev-raw-')));
	await mkdir(join(fixtureRoot, 'src'), { recursive: true });
	await writeFile(join(fixtureRoot, 'index.html'), '<html><head></head><body></body></html>');
	await writeFile(join(fixtureRoot, 'src', 'counter.tsui'), SOURCE);
	server = await createServer({
		configFile: false,
		root: fixtureRoot,
		logLevel: 'silent',
		plugins: [markless({ executionLog: 'never' })],
		resolve: { alias: marklessSourceAliases(root) },
		server: { middlewareMode: true, ws: false, watch: null },
	});
}, 60_000);

afterAll(async () => {
	await server?.close();
	if (fixtureRoot) await rm(fixtureRoot, { force: true, recursive: true });
});

test('the dev server hands a ?raw import of a .tsui file its text, not the compiled component', async () => {
	for (const id of ['/src/counter.tsui?raw', '/src/counter.tsui?import&raw']) {
		const result = await server!.environments.client.transformRequest(id);
		expect(result?.code, id).toBe(`export default ${JSON.stringify(SOURCE)}`);
	}
});
