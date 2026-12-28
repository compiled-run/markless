import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import { join, resolve } from 'pathe';
import { createServer, type ViteDevServer } from 'vite';
import { afterEach, expect, test, vi } from 'vitest';
import {
	waitForBuildSlotBeforeEachTest,
	withBuildSlot,
} from '../../router/test/support/fixture-build.ts';
import { bundledFile } from '../src/bundled-file.ts';
import { createModuleSources } from '../src/module-sources.ts';
import { normalizeVirtualId } from '../src/virtual-ids.ts';
import { appInMemory, root } from './helpers/in-memory-app.ts';

vi.setConfig({ testTimeout: 60_000 });
waitForBuildSlotBeforeEachTest();

const buildScript = resolve(import.meta.dirname, 'helpers/build-in-memory-app.ts');
const servers: ViteDevServer[] = [];
const folders: string[] = [];
afterEach(async () => {
	await Promise.all(servers.splice(0).map((server) => server.close()));
	await Promise.all(
		folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })),
	);
});

async function build() {
	const { stdout } = await withBuildSlot(() =>
		promisify(execFile)(process.execPath, [buildScript], { maxBuffer: 32 * 1024 * 1024 }),
	);
	return JSON.parse(stdout) as Record<'asked' | 'modules', string[]> & {
		readonly code: string;
	};
}

test('a build of an app on no disk takes every source it looks at from its plugins, and looking at one adds no module to it', async () => {
	const { asked, modules, code } = await build();
	expect(code).toContain('calm-tone');
	expect(code).toContain('from the package');
	expect(modules).toEqual([
		'node_modules/@acme/kit/frame.tsui?markless-symbols',
		'src/app.tsui',
		'src/badge.tsui?markless-symbols',
		'src/main.ts',
		'src/rate.ts',
		'src/shelf.ts',
		'src/total.ts',
	]);
	expect(asked).toEqual(
		expect.arrayContaining([
			'node_modules/@acme/kit/index.ts',
			'node_modules/@acme/kit/package.json',
			'src/shelf.ts',
			'src/tones.ts',
			'src/ui.ts',
		]),
	);
});

test('a dev server works the page out from the same files, and again after one of them is edited', async () => {
	const { files, asked, config } = appInMemory();
	const server = await createServer({
		...config,
		appType: 'custom',
		optimizeDeps: { noDiscovery: true },
		server: { middlewareMode: true, ws: false, watch: null, preTransformRequests: false },
	});
	servers.push(server);
	const { client } = server.environments;
	const symbolCode = async () => {
		await client.transformRequest('/src/app.tsui');
		const symbols = [...client.moduleGraph.idToModuleMap.values()].filter(({ id }) =>
			normalizeVirtualId(id!).startsWith('virtual:markless:symbol:'),
		);
		const codes = await Promise.all(symbols.map(({ url }) => client.transformRequest(url)));
		return codes.map((result) => result!.code).join('\n');
	};
	expect(await symbolCode()).toContain('/src/total.ts');
	expect([...asked]).toEqual(
		expect.arrayContaining(['src/shelf.ts', 'src/tones.ts', 'src/ui.ts']),
	);

	const rate = join(root, 'src/rate.ts');
	files.set(rate, "export const rate = () => process.env.RATE_KEY ?? '';\n");
	server.watcher.emit('change', rate);
	await expect.poll(async () => symbolCode().catch(String)).not.toContain('/src/total.ts');
});

test('outside a Vite build the bundler reads a file by path, and a missing one is an ordinary answer', async () => {
	const folder = await mkdtemp(join(tmpdir(), 'markless-sources-'));
	folders.push(folder);
	await mkdir(join(folder, 'inner'));
	const text = 'export const a: string = `é ${1} \\ "quoted"`;\r\n';
	await writeFile(join(folder, 'a.ts'), text);
	await writeFile(join(folder, 'empty.ts'), '');
	await writeFile(join(folder, 'package.json'), '{ "name": "x" }\n');
	const bytes = Buffer.from([0, 255, 128, 10]);
	await writeFile(join(folder, 'dot.png'), bytes);
	const sources = createModuleSources();
	expect(await sources.textOf({}, join(folder, 'a.ts'))).toBe(text);
	expect(await sources.textOf({}, join(folder, 'empty.ts'))).toBe('');
	expect(await sources.textOf({}, join(folder, 'package.json'))).toBe('{ "name": "x" }\n');
	expect(await sources.has({}, join(folder, 'dot.png'))).toBe(true);
	expect(await bundledFile(join(folder, 'dot.png'), 'base64')).toBe(bytes.toString('base64'));
	// How a plugin names a module of its own.
	expect(await sources.has({}, '\0page.tsui')).toBe(false);
	for (const missing of ['none.ts', 'a.ts/under-a-file.ts', 'inner.ts']) {
		expect(await sources.has({}, join(folder, missing))).toBe(false);
		expect(await sources.textOf({}, join(folder, missing))).toBeUndefined();
	}
});
