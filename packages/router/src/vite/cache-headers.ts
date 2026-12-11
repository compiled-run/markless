// Which files a build names from their bytes, and the cache header every file the app serves gets for it.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'pathe';
import { joinURL } from 'ufo';
import type { Plugin } from 'vite';
import {
	MARKLESS_BUILD_PREFIX,
	MARKLESS_PUBLIC_BUILD_METADATA_FILES,
} from '@markless/bundler/rolldown';
import { LINK_BRIDGE_DIR } from './runtime/link-bridge-module.ts';

/** A file whose name carries a hash of its bytes: a browser keeps it for a year and never asks again. */
export const IMMUTABLE = 'public, max-age=31536000, immutable';
/** A file whose name stays the same when its bytes change: a browser keeps it but asks the server before each use. */
export const REVALIDATE = 'public, max-age=0, must-revalidate';

export const PUBLIC_FILE_IN_BUILD_FOLDER = 'MARKLESS_ROUTER_PUBLIC_FILE_IN_BUILD_FOLDER';
export const IMMUTABLE_NAME_REUSED = 'MARKLESS_ROUTER_IMMUTABLE_NAME_REUSED';

const NAME_LEDGER = 'node_modules/.cache/markless/immutable-names.json';
const DERIVED_COPY = /\.(?:br|gz|zst)$/;

/** Output folders (relative to the client output, with a trailing slash) where the build writes only files it named from their bytes. */
export function contentNamedFolders(assetsDir: string): string[] {
	return [
		MARKLESS_BUILD_PREFIX,
		`${LINK_BRIDGE_DIR}/`,
		`${assetsDir.replace(/^\/+|\/+$/g, '')}/`,
	];
}

// Build records the browser reads under build/ keep their names, so they are revalidated like any public file.
const REVALIDATED_BUILD_FILES: ReadonlySet<string> = new Set(MARKLESS_PUBLIC_BUILD_METADATA_FILES);

function isContentNamed(path: string, folders: readonly string[]): boolean {
	return !REVALIDATED_BUILD_FILES.has(path) && folders.some((folder) => path.startsWith(folder));
}

async function filesUnder(dir: string): Promise<string[]> {
	if (!existsSync(dir)) return [];
	const entries = await readdir(dir, { recursive: true, withFileTypes: true });
	return entries
		.filter((entry) => entry.isFile())
		.map((entry) => relative(dir, join(entry.parentPath, entry.name)));
}

/** A public/ file the build would serve as immutable although its name says nothing about its bytes. */
export async function publicFilesInBuildFolders(
	publicDir: string,
	folders: readonly string[],
): Promise<string[]> {
	const files = await filesUnder(publicDir);
	return files.filter((file) => isContentNamed(file, folders)).sort();
}

function publicFileError(files: readonly string[], folders: readonly string[]): string {
	return [
		`${PUBLIC_FILE_IN_BUILD_FOLDER}: ${files.length === 1 ? 'a file' : `${files.length} files`} in public/ sit in a folder the build names by content (${folders.join(', ')}):`,
		...files.map((file) => `- public/${file}`),
		'Files there are served with a one-year immutable cache header, so a browser would keep an old copy after the file changed.',
		'Move them to another folder in public/, or import them from code so the build names them by their bytes.',
	].join('\n');
}

type NameLedger = Record<string, string>;

async function readLedger(file: string): Promise<NameLedger> {
	const text = await readFile(file, 'utf8').catch(() => undefined);
	return text ? (JSON.parse(text) as NameLedger) : {};
}

/** Hashes of every content-named output file, keyed by its output path. */
async function contentNamedHashes(outDir: string, folders: readonly string[]): Promise<NameLedger> {
	const hashes: NameLedger = {};
	for (const folder of folders) {
		for (const file of await filesUnder(join(outDir, folder))) {
			if (DERIVED_COPY.test(file) || !isContentNamed(folder + file, folders)) continue;
			const bytes = await readFile(join(outDir, folder, file));
			hashes[folder + file] = createHash('sha256').update(bytes).digest('base64url');
		}
	}
	return hashes;
}

/** Output paths the previous build wrote with other bytes: a browser that cached them would never see the change. */
export function reusedNames(previous: NameLedger, current: NameLedger): string[] {
	return Object.keys(current)
		.filter((file) => previous[file] !== undefined && previous[file] !== current[file])
		.sort();
}

function reusedNameError(files: readonly string[]): string {
	return [
		`${IMMUTABLE_NAME_REUSED}: ${files.length === 1 ? 'a file' : `${files.length} files`} kept the name the previous build gave them although their bytes changed:`,
		...files.map((file) => `- ${file}`),
		'These files are served as immutable, so a browser that kept the old copy would never fetch the new one.',
		'A plugin probably rewrote them after they were named, or a file name pattern dropped [hash].',
	].join('\n');
}

/** Fails a build whose public/ folder would put a file into a folder the build names by content. */
export function publicFilesPlugin(): Plugin {
	let publicDir = '';
	return {
		name: 'markless-router:public-files-in-build-folders',
		apply: 'build',
		configResolved(config) {
			publicDir = config.publicDir;
		},
		async buildStart() {
			if (!publicDir || this.environment?.config.consumer !== 'client') return;
			const folders = contentNamedFolders(this.environment.config.build.assetsDir);
			const files = await publicFilesInBuildFolders(publicDir, folders);
			if (files.length > 0) this.error(publicFileError(files, folders));
		},
	};
}

/** Fails a build that gave a content-named file the name the previous build gave other bytes, then records this build's names. */
export async function checkContentNames(
	root: string,
	publicDir: string,
	folders: readonly string[],
): Promise<void> {
	const ledger = join(root, NAME_LEDGER);
	const current = await contentNamedHashes(publicDir, folders);
	const reused = reusedNames(await readLedger(ledger), current);
	if (reused.length > 0) throw new Error(reusedNameError(reused));
	await mkdir(dirname(ledger), { recursive: true });
	await writeFile(ledger, `${JSON.stringify(current)}\n`);
}

/** The header a file served from the client output gets, or undefined for a path that is not a file there. */
export function staticCacheControl(
	path: string,
	folders: readonly string[],
	isFile: (path: string) => boolean,
): string | undefined {
	if (isContentNamed(path, folders)) return IMMUTABLE;
	if (servedFile(path, isFile)) return REVALIDATE;
	return undefined;
}

// A prerendered page is written as `about.html` or `about/index.html` and served at `/about`.
function servedFile(path: string, isFile: (path: string) => boolean): boolean {
	const page = path.replace(/\/$/, '');
	return [path, `${page}.html`, joinURL(page, 'index.html')].some(
		(candidate) => candidate !== '' && isFile(candidate),
	);
}

// Nitro's preview serves the files its build wrote, named in the build info it leaves beside them.
function servedDir(root: string, outDir: string): string {
	const output = resolve(root, '.output');
	const info = join(output, 'nitro.json');
	if (!existsSync(info)) return resolve(root, outDir);
	const { publicDir } = JSON.parse(readFileSync(info, 'utf8')) as { publicDir?: string };
	return publicDir ? resolve(output, publicDir) : resolve(root, outDir);
}

function requestPath(url: string | undefined): string | undefined {
	try {
		return decodeURIComponent(new URL(url ?? '/', 'http://localhost').pathname);
	} catch {
		return undefined;
	}
}

function isFileIn(dir: string): (path: string) => boolean {
	return (path) => {
		const file = join(dir, path);
		return file.startsWith(dir) && existsSync(file) && statSync(file).isFile();
	};
}

/** `vite preview` serves the client output itself, ahead of the app's server: it sends the same cache headers a deployed app does. */
export function previewCacheHeadersPlugin(): Plugin {
	return {
		name: 'markless-router:preview-cache-headers',
		apply: (_config, env) => Boolean(env.isPreview),
		configurePreviewServer(server) {
			const client = server.config.environments.client?.build ?? server.config.build;
			const folders = contentNamedFolders(client.assetsDir);
			const isFile = isFileIn(servedDir(server.config.root, client.outDir));
			const base = server.config.base;
			server.middlewares.use((request, response, next) => {
				const pathname = requestPath(request.url);
				if (pathname?.startsWith(base)) {
					const control = staticCacheControl(
						pathname.slice(base.length),
						folders,
						isFile,
					);
					if (control) response.setHeader('cache-control', control);
				}
				next();
			});
		},
	};
}
