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
import { runtimeHost } from '../src/runtime-host.ts';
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
	return JSON.parse(stdout) as Record<'asked' | 'read' | 'modules', string[]> & {
		readonly code: string;
	};
}

test('a build takes every source it looks at from its plugins, and looking at one adds no module to it', async () => {
	const { asked, read, modules, code } = await build();
	expect(code).toContain('calm-tone');
	expect(code).toContain('from the package');
	expect(read).toEqual(['node_modules/@acme/kit/package.json']);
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

test('the runtime host answers for a disk, and a missing file or folder is an ordinary answer', async () => {
	const folder = await mkdtemp(join(tmpdir(), 'markless-host-'));
	folders.push(folder);
	await mkdir(join(folder, 'inner'));
	await writeFile(join(folder, 'b.ts'), 'text');
	await writeFile(join(folder, 'a.ts'), '');
	expect(runtimeHost.readText(join(folder, 'b.ts'))).toBe('text');
	expect(runtimeHost.readText(join(folder, 'a.ts'))).toBe('');
	expect(runtimeHost.list(folder)).toEqual(['a.ts', 'b.ts', 'inner']);
	// How a plugin names a module of its own.
	expect(runtimeHost.isFile('\0page.tsui')).toBe(false);
	expect(runtimeHost.isFile(join(folder, 'inner'))).toBe(false);
	for (const missing of [join(folder, 'none.ts'), join(folder, 'b.ts/under-a-file')]) {
		expect(runtimeHost.isFile(missing)).toBe(false);
		expect(runtimeHost.readText(missing)).toBeUndefined();
		expect(runtimeHost.list(missing)).toEqual([]);
	}
});
