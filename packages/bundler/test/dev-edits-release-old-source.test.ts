import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { createServer } from 'vite';
import { clearCompileCache, compileCacheSize } from '../../compiler/src/compile-cache.ts';
import { parseCacheStats, resetParseCache } from '../../compiler/src/js-ast.ts';
import { markless } from '../src/vite/index.ts';

// A title a function works out stays in the component's own module, where the test can read which version is served.
const component = (revision: number) =>
	`const titled = (revision: number) => \`saved \${revision}\`;\nexport function Word() @{\n\t<p title={titled(${revision})}>revision ${revision}</p>\n}\n`;

test('a dev server remembers one version of a component, however often it is saved', async () => {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-old-source-')));
	onTestFinished(() => rm(root, { force: true, recursive: true }));
	const file = join(root, 'word.tsui');
	await writeFile(file, component(0));
	clearCompileCache();
	resetParseCache();
	let handled = () => {};
	const server = await createServer({
		configFile: false,
		logLevel: 'silent',
		root,
		plugins: [
			markless(),
			{
				name: 'change-handled',
				hotUpdate: {
					order: 'post',
					handler() {
						if (this.environment.name === 'ssr') handled();
					},
				},
			},
		],
		server: { middlewareMode: true, ws: false, watch: null },
	});
	onTestFinished(() => server.close());
	const { client } = server.environments;
	const served = async (revision: number) => {
		const module = await client.transformRequest('/word.tsui');
		expect(module?.code).toContain(`titled(${revision})`);
		return { revision, compiles: compileCacheSize(), trees: parseCacheStats().size };
	};
	const save = async (revision: number) => {
		await writeFile(file, component(revision));
		const change = new Promise<void>((resolve) => (handled = resolve));
		server.watcher.emit('change', file);
		await change;
		return served(revision);
	};

	await served(0);
	const first = await save(1);
	for (let revision = 2; revision < 6; revision++) await save(revision);
	const last = await save(6);

	expect(first.compiles).toBeGreaterThan(0);
	expect(last).toEqual({ ...first, revision: 6 });
});
