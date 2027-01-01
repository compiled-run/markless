import { basename, dirname, extname, join, relative } from 'pathe';
import type { Plugin } from 'vite';
import { listFiles, readTextFiles, writeFiles } from '@markless/bundler/rolldown';
import { withLeadingSlash } from 'ufo';
import { refuseOldEnding } from '@markless/compiler/source-files';
import {
	assertNoEndpointConflicts,
	buildRouteManifestFromFileIds,
	PAGE_EXTENSIONS,
} from '../route-manifest.ts';
import { API_DIR, REQUEST_FILE_EXTENSION } from '../request-files.ts';
import { createRouteTypesDeclaration, routeTypesOutputPath } from '../route-types.ts';

export { routeTypesOutputPath };

export type RouteTypegenFileSystem = {
	mkdir(path: string, options?: { recursive?: boolean }): Promise<unknown>;
	readdir(path: string, options?: { withFileTypes?: true }): Promise<RouteTypegenDirent[]>;
	readFile(path: string, options: { encoding: 'utf8' }): Promise<string>;
	writeFile(path: string, data: string, options?: { encoding?: 'utf8'; flag?: 'r+' }): Promise<void>;
};

export type RouteTypegenDirent = {
	name: string;
	isDirectory(): boolean;
	isFile(): boolean;
};

const ENDPOINT_EXTENSIONS = new Set([REQUEST_FILE_EXTENSION]);

export function routeTypegenPlugin(): Plugin {
	let root = '';
	// One write at a time, so an older list of the pages never lands last.
	let written: Promise<void> = Promise.resolve();

	return {
		name: 'markless-router:typegen',
		configResolved(config) {
			root = config.root;
		},
		async buildStart() {
			await writeTypes(bundlerFiles, root);
		},
		// Vite serves a deleted page until this hook is done, so it never waits for types only an editor reads.
		watchChange(_file, { event }) {
			if (event === 'update') return;
			const { logger } = this.environment;
			const { fs } = this;
			written = written
				.then(() => updateTypes(fs, root))
				.catch((error) => {
					logger.error(error instanceof Error ? error.message : String(error), {
						timestamp: true,
					});
				});
		},
	};
}

/** Writes the route types with the file functions its caller runs on, for a script outside a build. */
export function writeRouteTypes(fs: RouteTypegenFileSystem, root: string): Promise<void> {
	return writeTypes(
		{
			list: (dir) => filesBelow(fs, dir),
			read: (file) =>
				unlessMissing(fs.readFile(file, { encoding: 'utf8' }), undefined),
			write: async (file, text) => {
				await fs.mkdir(dirname(file), { recursive: true });
				await fs.writeFile(file, text, { encoding: 'utf8' });
			},
		},
		root,
	);
}

interface RouteFiles {
	/** Every file below a folder, by its full path; none when there is no such folder. */
	list(dir: string): Promise<readonly string[]>;
	read(file: string): Promise<string | undefined>;
	write(file: string, text: string): Promise<void>;
}

const bundlerFiles: RouteFiles = {
	list: async (dir) => (await listFiles(dir)).map((file) => join(dir, file)),
	read: async (file) => (await readTextFiles([file])).get(file),
	write: (file, text) => writeFiles(dirname(file), new Map([[basename(file), text]])),
};

async function writeTypes(files: RouteFiles, root: string): Promise<void> {
	const text = await routeTypesOf(files, root);
	const path = join(root, routeTypesOutputPath);
	if ((await files.read(path)) !== text) await files.write(path, text);
}

// Only a file that is there: a build may be emptying the output folder, and it writes the types itself afterwards.
async function updateTypes(fs: Pick<RouteTypegenFileSystem, 'writeFile'>, root: string): Promise<void> {
	const text = await routeTypesOf(bundlerFiles, root);
	const path = join(root, routeTypesOutputPath);
	try {
		const current = await bundlerFiles.read(path);
		if (current === undefined || current.trimEnd() === text.trimEnd()) return;
		// 'r+' never creates the file, which the bundler's writer always does, but keeps what is past the new end: line breaks cover it.
		const uncovered = Math.max(0, byteLength(current) - byteLength(text));
		await fs.writeFile(path, text + '\n'.repeat(uncovered), { encoding: 'utf8', flag: 'r+' });
	} catch (error) {
		// The build took the file away in between.
		if ((await bundlerFiles.read(path)) !== undefined) throw error;
	}
}

function byteLength(text: string): number {
	return new TextEncoder().encode(text).length;
}

async function routeTypesOf(files: RouteFiles, root: string): Promise<string> {
	if ((await files.read(join(root, 'document.tsrx'))) !== undefined)
		refuseOldEnding('document.tsrx');
	const manifest = buildRouteManifestFromFileIds(
		await pageFilesOf(files, root),
	);
	const endpoints = await discoverFiles(files, root, API_DIR, ENDPOINT_EXTENSIONS);
	assertNoEndpointConflicts(manifest, endpoints);
	return createRouteTypesDeclaration(manifest, { hasApi: endpoints.length > 0 });
}

export function discoverPageFiles(root: string): Promise<string[]> {
	return pageFilesOf(bundlerFiles, root);
}

async function pageFilesOf(files: RouteFiles, root: string): Promise<string[]> {
	return discoverFiles(files, root, 'pages', PAGE_EXTENSIONS, refuseReadme);
}

function refuseReadme(file: string): void {
	if (!/^readme\.md$/i.test(basename(file))) return;
	const address = file.slice('pages'.length, -extname(file).length);
	throw new Error(
		`MARKLESS_README_IN_PAGES: ${file} would be a page of your site at ${address}, because every .md file in pages/ is a page. Move the file out of pages/, or rename it if visitors should read it.`,
	);
}

async function discoverFiles(
	files: RouteFiles,
	root: string,
	dir: string,
	extensions: ReadonlySet<string>,
	refuse: (file: string) => void = () => {},
): Promise<string[]> {
	const found = await files.list(join(root, dir));
	for (const file of found) {
		refuseOldEnding(relative(root, file));
		refuse(relative(root, file));
	}
	return found
		.filter((file) => extensions.has(extname(file)))
		.map((file) => withLeadingSlash(relative(root, file)))
		.sort((left, right) => left.localeCompare(right));
}

async function filesBelow(fs: RouteTypegenFileSystem, dir: string): Promise<string[]> {
	const entries = await unlessMissing(fs.readdir(dir, { withFileTypes: true }), []);
	const files = await Promise.all(
		entries.map(async (entry) => {
			const path = join(dir, entry.name);
			if (entry.isDirectory()) return filesBelow(fs, path);
			return entry.isFile() ? [path] : [];
		}),
	);
	return files.flat();
}

async function unlessMissing<Found, Missing>(
	found: Promise<Found>,
	missing: Missing,
): Promise<Found | Missing> {
	try {
		return await found;
	} catch (error) {
		if (isNotFoundError(error)) return missing;
		throw error;
	}
}

function isNotFoundError(error: unknown): boolean {
	return typeof error === 'object' && error !== null && 'code' in error
		? (error as { code?: unknown }).code === 'ENOENT'
		: false;
}
