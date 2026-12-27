import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { createServer } from 'vite';
import { markless } from '../src/vite/index.ts';

test('a restarted dev server lets go of the modules it served and serves them again', async () => {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-restart-')));
	onTestFinished(() => rm(root, { force: true, recursive: true }));
	await writeFile(join(root, 'word.ts'), "import { deep } from './deep.ts';\nexport const word = deep;\n");
	await writeFile(join(root, 'deep.ts'), "export const deep = 'hello';\n");
	const server = await createServer({
		configFile: false,
		logLevel: 'silent',
		root,
		plugins: markless(),
		server: { middlewareMode: true, ws: false, watch: null },
	});
	onTestFinished(() => server.close());

	const closed = [server.environments.client, server.environments.ssr];
	const served = [];
	for (const environment of closed) {
		await environment.transformRequest('/word.ts');
		await environment.transformRequest('/deep.ts');
		served.push(...environment.moduleGraph.idToModuleMap.values());
	}
	const held = () => served.filter((module) => module.transformResult).length;
	expect(held()).toBeGreaterThanOrEqual(4);

	await server.restart();

	expect(server.environments.client === closed[0]).toBe(false);
	expect(held()).toBe(0);
	for (const { moduleGraph } of closed) {
		expect(moduleGraph.idToModuleMap.size).toBe(0);
		expect(moduleGraph.urlToModuleMap.size).toBe(0);
	}
	for (const environment of [server.environments.client, server.environments.ssr])
		expect((await environment.transformRequest('/deep.ts'))?.code).toContain('hello');
});
