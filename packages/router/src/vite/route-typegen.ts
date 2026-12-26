import { constants } from 'node:fs';
import { dirname, extname, join, relative } from 'pathe';
import type { Plugin } from 'vite';
import { withLeadingSlash } from 'ufo';
import { assertNoEndpointConflicts, buildRouteManifestFromFileIds } from '../route-manifest.ts';
import { API_DIR, REQUEST_FILE_EXTENSION } from '../request-files.ts';
import { createRouteTypesDeclaration, routeTypesOutputPath } from '../route-types.ts';

export { routeTypesOutputPath };

export type RouteTypegenFileSystem = {
	mkdir(path: string, options?: { recursive?: boolean }): Promise<unknown>;
	readdir(path: string, options?: { withFileTypes?: true }): Promise<RouteTypegenDirent[]>;
	readFile(path: string, options: { encoding: 'utf8' }): Promise<string>;
	writeFile(path: string, data: string, options?: { encoding?: 'utf8'; flag?: number }): Promise<void>;
};

export type RouteTypegenDirent = {
	name: string;
	isDirectory(): boolean;
	isFile(): boolean;
};

const PAGE_EXTENSIONS = new Set(['.tsrx', '.mdx']);
const ENDPOINT_EXTENSIONS = new Set([REQUEST_FILE_EXTENSION]);

export function routeTypegenPlugin(): Plugin {
	let root = '';

	return {
		name: 'markless-router:typegen',
		configResolved(config) {
			root = config.root;
		},
		async buildStart() {
			await writeRouteTypes(this.fs, root);
		},
		async watchChange() {
			await updateRouteTypes(this.fs, root);
		},
	};
}

export async function writeRouteTypes(fs: RouteTypegenFileSystem, root: string): Promise<void> {
	const path = join(root, routeTypesOutputPath);
	const contents = await routeTypesOf(fs, root);
	if ((await readExistingText(fs, path)) === contents) return;
	await fs.mkdir(dirname(path), { recursive: true });
	await fs.writeFile(path, contents, { encoding: 'utf8' });
}

// Only a file that is there: a build may be emptying the output folder, and it writes the types itself afterwards.
async function updateRouteTypes(fs: RouteTypegenFileSystem, root: string): Promise<void> {
	const path = join(root, routeTypesOutputPath);
	const contents = await routeTypesOf(fs, root);
	const current = await readExistingText(fs, path);
	if (current === undefined || current === contents) return;
	try {
		await fs.writeFile(path, contents, {
			encoding: 'utf8',
			flag: constants.O_WRONLY | constants.O_TRUNC,
		});
	} catch (error) {
		if (!isNotFoundError(error)) throw error;
	}
}

async function routeTypesOf(fs: RouteTypegenFileSystem, root: string): Promise<string> {
	const manifest = buildRouteManifestFromFileIds(await discoverPageFiles(fs, root));
	assertNoEndpointConflicts(
		manifest,
		await discoverFiles(fs, root, API_DIR, ENDPOINT_EXTENSIONS),
	);
	return createRouteTypesDeclaration(manifest);
}

export function discoverPageFiles(fs: RouteTypegenFileSystem, root: string): Promise<string[]> {
	return discoverFiles(fs, root, 'pages', PAGE_EXTENSIONS);
}

async function discoverFiles(
	fs: RouteTypegenFileSystem,
	root: string,
	dir: string,
	extensions: ReadonlySet<string>,
): Promise<string[]> {
	const files: string[] = [];

	await collectFiles(fs, root, join(root, dir), extensions, files);

	return files.toSorted((left, right) => left.localeCompare(right));
}

async function collectFiles(
	fs: RouteTypegenFileSystem,
	root: string,
	dir: string,
	extensions: ReadonlySet<string>,
	files: string[],
): Promise<void> {
	const entries = await readdirIfExists(fs, dir);

	await Promise.all(
		entries.map(async (entry) => {
			const path = join(dir, entry.name);
			if (entry.isDirectory()) await collectFiles(fs, root, path, extensions, files);
			else if (entry.isFile() && extensions.has(extname(path)))
				files.push(withLeadingSlash(relative(root, path)));
		}),
	);
}

async function readdirIfExists(
	fs: RouteTypegenFileSystem,
	dir: string,
): Promise<RouteTypegenDirent[]> {
	try {
		return await fs.readdir(dir, { withFileTypes: true });
	} catch (error) {
		if (isNotFoundError(error)) {
			return [];
		}

		throw error;
	}
}

async function readExistingText(
	fs: RouteTypegenFileSystem,
	path: string,
): Promise<string | undefined> {
	try {
		return await fs.readFile(path, { encoding: 'utf8' });
	} catch (error) {
		if (isNotFoundError(error)) {
			return undefined;
		}

		throw error;
	}
}

function isNotFoundError(error: unknown): boolean {
	return typeof error === 'object' && error !== null && 'code' in error
		? (error as { code?: unknown }).code === 'ENOENT'
		: false;
}
