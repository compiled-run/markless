import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createServer, type ViteDevServer } from 'vite';
import { fileModulesPlugins } from '../src/vite/tracked-files-plugin.ts';

const bytes = (size: number) => new Uint8Array(size).map((_, index) => (index * 31 + size) % 251);

let root: string;
let server: ViteDevServer | undefined;
beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-file-modules-')));
	for (const folder of ['media', 'public/maps']) await mkdir(join(root, folder), { recursive: true });
	await writeFile(join(root, 'media/level.glb'), bytes(900));
	await writeFile(join(root, 'media/table.zzz'), bytes(800));
	await writeFile(join(root, 'public/maps/north.zzz'), bytes(700));
	await writeFile(join(root, 'words.es6'), "export const said = 'a \\0 in source';\n");
});
afterAll(async () => {
	await server?.close();
	await rm(root, { recursive: true, force: true });
});

test('a dev server serves the same files where they are, and a root path no file answers stays unresolved', async () => {
	server = await createServer({
		root,
		configFile: false,
		logLevel: 'silent',
		server: { middlewareMode: true, ws: false, watch: null },
		plugins: [fileModulesPlugins()],
	});
	const { client } = server.environments;
	expect(await client.pluginContainer.resolveId('/maps/south.zzz')).toBeNull();
	expect((await client.pluginContainer.resolveId('/maps/north.zzz'))?.id).toBe(join(root, 'public/maps/north.zzz'));
	for (const file of ['/media/level.glb', '/media/table.zzz']) {
		expect((await client.transformRequest(file))?.code).toContain(`export { default } from "${file}?`);
		expect((await client.transformRequest(`${file}?url`))?.code).toContain(`export default "${file}"`);
	}
	expect((await client.transformRequest('/words.es6'))?.code).toContain('in source');
}, 30_000);
