import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'pathe';
import { joinURL } from 'ufo';
import { MARKLESS_BUILD_PREFIX } from '@markless/bundler/rolldown';
import { isCloudflarePreset } from './nitro-compressed-assets.ts';

interface BuildFileCacheNitro {
	readonly options: {
		readonly preset?: string;
		readonly baseURL: string;
		readonly buildDir: string;
		readonly serveStatic?: boolean | string;
		readonly output: { readonly dir: string; readonly publicDir: string };
		readonly publicAssets: readonly { readonly baseURL?: string; readonly dir: string }[];
		readonly routeRules: Readonly<
			Record<string, { readonly headers?: Readonly<Record<string, string>> }>
		>;
		readonly plugins: string[];
		vercel?: { config?: { routes?: unknown[] } };
	};
	readonly hooks: { hook(name: 'compiled', handler: () => Promise<void>): unknown };
}

const IMMUTABLE = 'public, max-age=31536000, immutable';

/** The names a build gives its own files below the build folder: each ends in a content hash. */
const BUILD_FILE_NAME =
	'(?:(?:chunk|page-scripts)-[A-Za-z0-9_-]{8}\\.js|assets/[^/]+-[A-Za-z0-9_-]{10}\\.[^/.]+)';

const NAME = new RegExp(`^${BUILD_FILE_NAME}(?:\\.(?:br|gz|zst))?$`);

// A `_headers` pattern holds one wildcard and no hash shape, so each kind of name gets a pattern of its own.
const HEADER_PATTERNS = [
	['chunk-', '.js'],
	['page-scripts-', '.js'],
	['assets/', ''],
] as const;

// Cloudflare reads 100 rules of a `_headers` file, the app's own among them.
const MOST_NAMED_FILES = 50;

/** Browsers keep the build's own hashed files for a year; pages and public files below the build folder are left alone. */
export function buildFileCacheModule() {
	return {
		name: 'markless-router:build-file-cache',
		async setup({ options, hooks }: BuildFileCacheNitro) {
			const { preset = '' } = options;
			if (preset === 'nitro-prerender') return;
			const appValue = appBuildCache(options.routeRules);
			const folder = joinURL(options.baseURL, MARKLESS_BUILD_PREFIX);
			const appFiles = await publicFilesNamedLikeBuildFiles(options.publicAssets);
			if (preset.startsWith('vercel')) {
				const others = appFiles.map((file) => `(?!${escapeRegExp(file)}$)`).join('');
				options.vercel ??= {};
				options.vercel.config ??= {};
				// First, so a route that rewrites a file to its brotli copy keeps the header.
				options.vercel.config.routes = [
					{
						src: `^${escapeRegExp(folder)}${others}${BUILD_FILE_NAME}$`,
						headers: { 'cache-control': appValue ?? IMMUTABLE },
						continue: true,
					},
					...(options.vercel.config.routes ?? []),
				];
			} else if (appValue !== undefined) {
				return;
			} else if (isCloudflarePreset(preset) || preset.startsWith('netlify')) {
				hooks.hook('compiled', () => addHeaderRules(options, folder, new Set(appFiles)));
			} else if (options.serveStatic) {
				const dir = join(options.buildDir, 'markless-router');
				const plugin = join(dir, 'build-file-cache.mjs');
				await mkdir(dir, { recursive: true });
				await writeFile(plugin, serverPluginSource(folder, appFiles));
				options.plugins.push(plugin);
			}
		},
	};
}

/** The app's own cache rule for the build folder, which stands in for ours. */
function appBuildCache(rules: BuildFileCacheNitro['options']['routeRules']): string | undefined {
	const headers = rules[`/${MARKLESS_BUILD_PREFIX}**`]?.headers ?? {};
	return Object.entries(headers).find(([name]) => name.toLowerCase() === 'cache-control')?.[1];
}

async function filesBelow(dir: string): Promise<string[]> {
	const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
	return entries
		.filter((entry) => !entry.isDirectory())
		.map((entry) => join(entry.parentPath, entry.name).slice(join(dir, '/').length));
}

async function publicFilesNamedLikeBuildFiles(
	publicAssets: BuildFileCacheNitro['options']['publicAssets'],
): Promise<string[]> {
	const roots = publicAssets.filter(({ baseURL }) => !baseURL || baseURL === '/');
	const files = await Promise.all(
		roots.map(({ dir }) => filesBelow(join(dir, MARKLESS_BUILD_PREFIX))),
	);
	return files.flat().filter((file) => NAME.test(file));
}

async function addHeaderRules(
	{ output, baseURL }: BuildFileCacheNitro['options'],
	folder: string,
	appFiles: ReadonlySet<string>,
): Promise<void> {
	const files = await filesBelow(join(output.publicDir, MARKLESS_BUILD_PREFIX));
	const isOwn = (file: string) => NAME.test(file) && !appFiles.has(file);
	const paths = HEADER_PATTERNS.flatMap(([start, end]) => {
		const matched = files.filter((file) => file.startsWith(start) && file.endsWith(end));
		const own = matched.filter(isOwn);
		if (own.length === 0) return [];
		if (own.length === matched.length) return [`${start}*${end}`];
		return own.length > MOST_NAMED_FILES ? [] : own;
	});
	if (paths.length === 0) return;
	const file = await headersFile(output, baseURL);
	const written = await readFile(file, 'utf8').catch(() => '');
	const rules = paths.map((path) => `${folder}${path}\n  cache-control: ${IMMUTABLE}\n`);
	await writeFile(
		file,
		`${written}${written && !written.endsWith('\n') ? '\n' : ''}${rules.join('')}`,
	);
}

// Nitro writes the file beside the public folder, in it, or above the base path it ends in, by preset.
async function headersFile(
	{ dir, publicDir }: BuildFileCacheNitro['options']['output'],
	baseURL: string,
): Promise<string> {
	const folder = join(publicDir, '/');
	const base = join(baseURL, '/');
	const root = folder.endsWith(base) ? folder.slice(0, -base.length) : folder;
	for (const place of [dir, root, publicDir]) {
		const file = join(place, '_headers');
		if ((await readFile(file).catch(() => undefined)) !== undefined) return file;
	}
	return join(root, '_headers');
}

function serverPluginSource(folder: string, appFiles: readonly string[]): string {
	return `const folder = ${JSON.stringify(folder)};
const name = ${NAME};
const appFiles = new Set(${JSON.stringify(appFiles)});
const isBuildFile = (url) => {
	const { pathname } = new URL(url);
	const file = pathname.slice(folder.length);
	return pathname.startsWith(folder) && name.test(file) && !appFiles.has(file);
};
// Around the app, not in it: a route rule would also mark the answer for a file that is gone.
export default function buildFileCache(nitroApp) {
	const { fetch } = nitroApp;
	nitroApp.fetch = async (request) => {
		const response = await fetch(request);
		if (!request.url.includes(folder) || !isBuildFile(request.url)) return response;
		if (!response.ok && response.status !== 304) return response;
		// A catch-all page can answer for a file that is gone.
		if (/^text\\/html\\b/i.test(response.headers.get('content-type') ?? '')) return response;
		if (!response.headers.has('cache-control')) response.headers.set('cache-control', ${JSON.stringify(IMMUTABLE)});
		return response;
	};
}
`;
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
