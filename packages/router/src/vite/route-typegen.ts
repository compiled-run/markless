import { dirname, extname, join, relative } from 'pathe';
import type { Plugin } from 'vite';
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

	return {
		name: 'markless-router:typegen',
		configResolved(config) {
			root = config.root;
		},
		async buildStart() {
			await writeRouteTypes(this.fs, root);
		},
		async watchChange() {
			// Thrown here, one refused page file would stop Vite from handling the change, and later pages with it.
			try {
				await updateRouteTypes(this.fs, root);
			} catch (error) {
				this.environment.logger.error(error instanceof Error ? error.message : String(error), {
					timestamp: true,
				});
			}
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
	if (current === undefined || current.trimEnd() === contents.trimEnd()) return;
	// 'r+' never creates the file, but keeps what is past the new end: line breaks cover it.
	const uncovered = Math.max(0, byteLength(current) - byteLength(contents));
	try {
		await fs.writeFile(path, contents + '\n'.repeat(uncovered), { encoding: 'utf8', flag: 'r+' });
	} catch (error) {
		if (!isNotFoundError(error)) throw error;
	}
}

function byteLength(text: string): number {
	return new TextEncoder().encode(text).length;
}

async function routeTypesOf(fs: RouteTypegenFileSystem, root: string): Promise<string> {
	const [pageFiles, beside] = await Promise.all([
		discoverPageFiles(fs, root),
		readdirIfExists(fs, root),
	]);
	if (beside.some(({ name }) => name === 'document.tsrx')) refuseOldEnding('document.tsrx');
	const manifest = buildRouteManifestFromFileIds(pageFiles);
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
			else if (entry.isFile()) {
				refuseOldEnding(relative(root, path));
				if (extensions.has(extname(path))) files.push(withLeadingSlash(relative(root, path)));
			}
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
