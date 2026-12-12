// Which files a build names from their bytes, and the cache header every file the app serves gets for it.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import type { IncomingMessage, OutgoingHttpHeaders, ServerResponse } from 'node:http';
import { dirname, extname, join, relative, resolve } from 'pathe';
import { joinURL } from 'ufo';
import type { Plugin } from 'vite';
import {
	MARKLESS_BUILD_PREFIX,
	MARKLESS_PUBLIC_BUILD_METADATA_FILES,
} from '@markless/bundler/rolldown';
import { holds } from './runtime/document-validator.ts';
import { LINK_BRIDGE_DIR } from './runtime/link-bridge-module.ts';

/** A file whose name carries a hash of its bytes: a browser keeps it for a year and never asks again. */
export const IMMUTABLE = 'public, max-age=31536000, immutable';
/** A file whose name stays the same when its bytes change: a browser keeps it but asks the server before each use. */
export const REVALIDATE = 'public, max-age=0, must-revalidate';

export const PUBLIC_FILE_IN_BUILD_FOLDER = 'MARKLESS_ROUTER_PUBLIC_FILE_IN_BUILD_FOLDER';
export const IMMUTABLE_NAME_REUSED = 'MARKLESS_ROUTER_IMMUTABLE_NAME_REUSED';

const NAME_LEDGER = 'node_modules/.cache/markless/immutable-names.json';
const VALIDATOR_RECORD = 'node_modules/.cache/markless/revalidated-files.json';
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

type RecordedFile = { readonly etag: string; readonly size: number; readonly mtimeMs: number };
type ValidatorRecord = { readonly dir: string; readonly files: Record<string, RecordedFile> };

/** A weak validator made of a file's bytes alone, so a rebuild that rewrites an unchanged file keeps it. */
export function contentEtag(bytes: Uint8Array): string {
	return `W/"${createHash('sha256').update(bytes).digest('base64url').slice(0, 22)}"`;
}

/** Records a validator from the bytes of every file the build writes that keeps its name, for `vite preview` to send. */
export async function recordValidators(
	root: string,
	publicDir: string,
	folders: readonly string[],
): Promise<void> {
	const record = join(root, VALIDATOR_RECORD);
	const written = await filesUnder(publicDir);
	const names = new Set(written);
	const files: Record<string, RecordedFile> = {};
	for (const file of written) {
		const derived = DERIVED_COPY.test(file) && names.has(file.replace(DERIVED_COPY, ''));
		if (derived || isContentNamed(file, folders)) continue;
		const path = join(publicDir, file);
		const [bytes, stats] = await Promise.all([readFile(path), stat(path)]);
		files[file] = { etag: contentEtag(bytes), size: stats.size, mtimeMs: stats.mtimeMs };
	}
	if (Object.keys(files).length === 0) return rm(record, { force: true });
	await mkdir(dirname(record), { recursive: true });
	await writeFile(
		record,
		`${JSON.stringify({ dir: publicDir, files } satisfies ValidatorRecord)}\n`,
	);
}

function readValidators(root: string, dir: string): Record<string, RecordedFile> {
	const file = join(root, VALIDATOR_RECORD);
	if (!existsSync(file)) return {};
	const record = JSON.parse(readFileSync(file, 'utf8')) as ValidatorRecord;
	const real = (path: string) => (existsSync(path) ? realpathSync(path) : path);
	return real(record.dir) === real(dir) ? record.files : {};
}

// The files the preview's static handler (srvx) tries for a path, in its order.
function servedCandidates(path: string): string[] {
	const trimmed = path.replace(/\/+$/, '');
	if (trimmed === '') return ['index.html'];
	if (path.endsWith('/')) return [`${trimmed}/index.html`];
	if (extname(trimmed) === '') return [trimmed, `${trimmed}.html`, `${trimmed}/index.html`];
	return [trimmed];
}

// A record left by another build, or a file changed since, has no say: the host's own validator stands.
function recordedValidator(
	files: Record<string, RecordedFile>,
	dir: string,
	path: string,
): string | undefined {
	for (const candidate of servedCandidates(path)) {
		const stats = statSync(join(dir, candidate), { throwIfNoEntry: false });
		if (!stats?.isFile()) continue;
		const recorded = files[candidate];
		return recorded?.size === stats.size && recorded.mtimeMs === stats.mtimeMs
			? recorded.etag
			: undefined;
	}
	return undefined;
}

const dateValidator = (name: unknown) =>
	typeof name === 'string' && ['etag', 'last-modified'].includes(name.toLowerCase());

function withValidator(headers: object, etag: string): object {
	if (!Array.isArray(headers))
		return {
			...Object.fromEntries(
				Object.entries(headers as OutgoingHttpHeaders).filter(
					([name]) => !dateValidator(name),
				),
			),
			etag,
		};
	const kept: unknown[] = [];
	for (let index = 0; index < headers.length; index += 2)
		if (!dateValidator(headers[index])) kept.push(headers[index], headers[index + 1]);
	return [...kept, 'etag', etag];
}

// srvx writes a validator from size and modification time in one writeHead call; the recorded one replaces it.
function sendValidator(response: ServerResponse, etag: string): void {
	const writeHead = response.writeHead;
	response.writeHead = function (this: ServerResponse, ...args: unknown[]) {
		response.writeHead = writeHead;
		response.removeHeader('last-modified');
		response.setHeader('etag', etag);
		const headers = args.map((arg) =>
			typeof arg === 'object' && arg !== null ? withValidator(arg, etag) : arg,
		);
		return (writeHead as (...args: unknown[]) => ServerResponse).apply(this, headers);
	} as ServerResponse['writeHead'];
}

function answerFromRecord(
	request: IncomingMessage,
	response: ServerResponse,
	etag: string,
): boolean {
	if (request.method !== 'GET' && request.method !== 'HEAD') return false;
	if (!holds(request.headers['if-none-match'] ?? null, etag)) {
		sendValidator(response, etag);
		return false;
	}
	response.statusCode = 304;
	response.setHeader('etag', etag);
	response.end();
	return true;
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

/** `vite preview` serves the client output itself, ahead of the app's server: it sends the same cache headers and the same byte-made validators a deployed app does. */
export function previewCacheHeadersPlugin(): Plugin {
	return {
		name: 'markless-router:preview-cache-headers',
		apply: (_config, env) => Boolean(env.isPreview),
		configurePreviewServer(server) {
			const client = server.config.environments.client?.build ?? server.config.build;
			const folders = contentNamedFolders(client.assetsDir);
			const dir = servedDir(server.config.root, client.outDir);
			const isFile = isFileIn(dir);
			const validators = readValidators(server.config.root, dir);
			const base = server.config.base;
			server.middlewares.use((request, response, next) => {
				const pathname = requestPath(request.url);
				if (pathname?.startsWith(base)) {
					const path = pathname.slice(base.length);
					const control = staticCacheControl(path, folders, isFile);
					if (control) response.setHeader('cache-control', control);
					const etag =
						control === REVALIDATE
							? recordedValidator(validators, dir, path)
							: undefined;
					if (etag && answerFromRecord(request, response, etag)) return;
				}
				next();
			});
		},
	};
}
