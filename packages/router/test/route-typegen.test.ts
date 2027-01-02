import { promises as nodeFs, readFileSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'pathe';
import { createServer } from 'vite';
import { expect, onTestFinished, test, vi } from 'vitest';
import {
	discoverPageFiles,
	routeTypegenPlugin,
	routeTypesOutputPath,
	writeRouteTypes,
	type RouteTypegenFileSystem,
} from '../src/vite/route-typegen.ts';

const { mkdir, mkdtemp, readdir, readFile, rm, writeFile } = fs;

test('discovers TSUI, MDX and Markdown page files below pages/', async () => {
	const root = await mkdtemp(join(tmpdir(), 'markless-page-files-'));
	try {
		expect(await discoverPageFiles(root)).toEqual([]);
		await mkdir(join(root, 'pages/docs'), { recursive: true });
		for (const file of ['index.tsui', 'about.mdx', 'plain.md', 'ignored.tsx', 'ignored.txt', 'docs/[...slug].mdx'])
			await writeFile(join(root, 'pages', file), '');
		expect(await discoverPageFiles(root)).toEqual([
			'/pages/about.mdx',
			'/pages/docs/[...slug].mdx',
			'/pages/index.tsui',
			'/pages/plain.md',
		]);
		await writeFile(join(root, 'pages/docs/ReadMe.MD'), '');
		await expect(discoverPageFiles(root)).rejects.toThrow(
			'MARKLESS_README_IN_PAGES: pages/docs/ReadMe.MD would be a page of your site at /docs/ReadMe,',
		);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

// A project with one page and the plugin of a running dev server or build, on the real disk.
async function project() {
	const root = await mkdtemp(join(tmpdir(), 'markless-route-typegen-'));
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	const page = (name: string) => join(root, 'pages', name);
	await mkdir(page('.'));
	await writeFile(page('index.tsui'), '');
	// A folder whose types are refused: writes run in turn, so its report says that the write before it is done.
	const refused = await mkdtemp(join(tmpdir(), 'markless-route-typegen-refused-'));
	onTestFinished(() => rm(refused, { recursive: true, force: true }));
	await writeFile(join(refused, 'document.tsrx'), '');
	const run = (hostFs: RouteTypegenFileSystem = nodeFs) => {
		const errors: string[] = [];
		const plugin = routeTypegenPlugin();
		const at = (root: string) => (plugin.configResolved as Function)({ root });
		const hook = (name: 'buildStart' | 'watchChange') =>
			(plugin[name] as Function).call(
				{ fs: hostFs, environment: { logger: { error: (text: string) => void errors.push(text) } } },
				page('about.tsui'),
				{ event: 'create' },
			);
		at(root);
		return {
			start: () => hook('buildStart'),
			async change() {
				hook('watchChange');
				await new Promise(setImmediate);
				at(refused);
				hook('watchChange');
				await vi.waitFor(() => expect(errors).not.toEqual([]));
				at(root);
				expect(errors.splice(0)).toEqual([expect.stringContaining('document.tsrx')]);
			},
		};
	};
	return {
		page,
		run,
		output: join(root, '.output'),
		types: () => readFile(join(root, routeTypesOutputPath), 'utf8'),
	};
}

test('a dev server puts nothing into the output folder a build has emptied, and the build writes the types after it', async () => {
	const { page, run, output, types } = await project();
	const dev = run();
	await dev.start();
	const before = await types();
	await rm(output, { recursive: true });
	await mkdir(output);
	await dev.change();
	expect(await readdir(output)).toEqual([]);
	await writeFile(page('about.tsui'), '');
	await dev.change();
	expect(await readdir(output)).toEqual([]);
	await run().start();
	expect(await types()).toContain('/about');
	expect(before).not.toContain('/about');
});

test('a build that empties the output folder while a dev server writes a new page finds nothing new in it', async () => {
	const { page, run, output } = await project();
	await run().start();
	const emptying: RouteTypegenFileSystem = {
		mkdir: nodeFs.mkdir,
		readdir: nodeFs.readdir,
		readFile: nodeFs.readFile,
		async writeFile(path, data, options) {
			await rm(path);
			await nodeFs.writeFile(path, data, options);
		},
	};
	await writeFile(page('about.tsui'), '');
	await run(emptying).change();
	expect(await readdir(join(output, dirname(routeTypesOutputPath).replace('.output/', '')))).toEqual([]);
});

test('a dev server keeps the types up to date as pages come and go', async () => {
	const { page, run, types } = await project();
	const dev = run();
	await dev.start();
	const one = await types();
	await writeFile(page('about.tsui'), '');
	await dev.change();
	expect(await types()).toContain('/about');
	await rm(page('about.tsui'));
	await dev.change();
	expect((await types()).trimEnd()).toBe(one.trimEnd());
	await run().start();
	expect(await types()).toBe(one);
});

test.each(['pages/index.tsrx', 'document.tsrx'])(
	'stops at %s and names the command that renames it',
	async (file) => {
		const root = await mkdtemp(join(tmpdir(), 'markless-old-ending-'));
		onTestFinished(() => rm(root, { recursive: true, force: true }));
		await mkdir(join(root, 'pages'));
		await writeFile(join(root, file), '');
		await expect(writeRouteTypes(fs, root)).rejects.toThrow(
			`MARKLESS_TSRX_FILE_UNSUPPORTED: ${file} ends in .tsrx, which Markless does not read. Rename the project's files with: npx create-markless upgrade tsui`,
		);
	},
);

test('a deleted page is not held by the dev server while the route types are written', async () => {
	const root = await mkdtemp(join(tmpdir(), 'markless-typegen-watch-'));
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	await mkdir(join(root, 'pages'));
	for (const page of ['staying', 'leaving']) await writeFile(join(root, `pages/${page}.tsui`), '');
	const server = await createServer({
		root,
		configFile: false,
		logLevel: 'silent',
		server: { middlewareMode: true, watch: null, ws: false },
		plugins: [routeTypegenPlugin()],
	});
	onTestFinished(() => server.close());
	const container = server.environments.client.pluginContainer;
	await container.buildStart();
	// Read at once: an awaited read would give the write time to land first.
	const types = () => readFileSync(join(root, '.output/markless/types/routes.d.ts'), 'utf8');
	expect(types()).toContain('/leaving');

	await rm(join(root, 'pages/leaving.tsui'));
	await container.watchChange(join(root, 'pages/leaving.tsui'), { event: 'delete' });
	expect(types(), 'the server went on before the types were written').toContain('/leaving');
	await vi.waitFor(() => expect(types()).not.toContain('/leaving'));
	expect(types()).toContain('/staying');
});
