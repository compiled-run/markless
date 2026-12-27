import { promises as nodeFs } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'pathe';
import { expect, onTestFinished, test } from 'vitest';
import {
	discoverPageFiles,
	routeTypegenPlugin,
	routeTypesOutputPath,
	writeRouteTypes,
	type RouteTypegenDirent,
	type RouteTypegenFileSystem,
} from '../src/vite/route-typegen.ts';

test('discovers TSUI and MDX page files through the Vite host filesystem', async () => {
	const fs = mockRouteTypegenFs({
		'/project/pages': [
			dirent('index.tsui', 'file'),
			dirent('about.mdx', 'file'),
			dirent('ignored.tsx', 'file'),
			dirent('docs', 'directory'),
		],
		'/project/pages/docs': [dirent('[...slug].mdx', 'file')],
	});

	await expect(discoverPageFiles(fs, '/project')).resolves.toEqual([
		'/pages/about.mdx',
		'/pages/docs/[...slug].mdx',
		'/pages/index.tsui',
	]);
});

// A project with one page and the plugin of a running dev server or build, on the real disk.
async function project() {
	const root = await mkdtemp(join(tmpdir(), 'markless-route-typegen-'));
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	const page = (name: string) => join(root, 'pages', name);
	await mkdir(page('.'));
	await writeFile(page('index.tsui'), '');
	const run = (fs: RouteTypegenFileSystem = nodeFs) => {
		const plugin = routeTypegenPlugin() as unknown as Record<
			'configResolved' | 'buildStart' | 'watchChange',
			(this: { fs: RouteTypegenFileSystem }, config?: { root: string }) => Promise<void>
		>;
		void plugin.configResolved.call({ fs }, { root });
		return {
			start: () => plugin.buildStart.call({ fs }),
			change: () => plugin.watchChange.call({ fs }),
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

test.each([
	['pages/index.tsrx', { '/project/pages': [dirent('index.tsrx', 'file')] }],
	['document.tsrx', { '/project': [dirent('document.tsrx', 'file')], '/project/pages': [] }],
] as const)('stops at %s and names the command that renames it', async (file, directories) => {
	await expect(writeRouteTypes(mockRouteTypegenFs(directories), '/project')).rejects.toThrow(
		`MARKLESS_TSRX_FILE_UNSUPPORTED: ${file} ends in .tsrx, which Markless does not read. Rename the project's files with: npx create-markless upgrade tsui`,
	);
});

function mockRouteTypegenFs(
	directories: Record<string, readonly RouteTypegenDirent[]>,
): RouteTypegenFileSystem {
	return {
		async mkdir() {},
		async readFile() {
			throw Object.assign(new Error('Not found'), { code: 'ENOENT' });
		},
		async readdir(path) {
			const entries = directories[path];
			if (!entries) throw Object.assign(new Error(`Not found: ${path}`), { code: 'ENOENT' });
			return [...entries];
		},
		async writeFile() {},
	};
}

function dirent(name: string, kind: 'directory' | 'file'): RouteTypegenDirent {
	return {
		isDirectory: () => kind === 'directory',
		isFile: () => kind === 'file',
		name,
	};
}
