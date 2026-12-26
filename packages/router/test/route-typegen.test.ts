import { expect, test } from 'vitest';
import {
	discoverPageFiles,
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
