import { mkdir, readdir, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { parseJSONC } from 'confbox/jsonc';
import { parseTOML } from 'confbox/toml';
import { dirname, join, resolve } from 'pathe';
import type { Plugin } from 'vite';
import { buildRouteManifestFromFileIds, normalizeRouteFileId } from '../route-manifest.ts';
import {
	COORDINATOR_OBJECTS_ID,
	coordinatorsSource,
	type CoordinatorContribution,
	type CoordinatorTarget,
} from './coordinators.ts';
import { FRAGMENT_PATH_PREFIX } from './fragment-navigation.ts';
import { isCloudflarePreset } from './nitro-compressed-assets.ts';

interface CloudflareNitro {
	readonly options: {
		readonly preset?: string;
		readonly dev?: boolean;
		entry?: string;
		readonly buildDir?: string;
		readonly plugins?: string[];
		readonly rootDir?: string;
		readonly cloudflare?: {
			readonly wrangler?: {
				readonly assets?: { readonly run_worker_first?: unknown };
				readonly version_metadata?: { readonly binding?: string };
			};
		};
		prerender: { autoSubfolderIndex?: boolean };
		readonly output: { readonly serverDir: string };
	};
	readonly hooks?: {
		hook(name: 'compiled', handler: () => Promise<void>): unknown;
		hook(
			name: 'prerender:done',
			handler: (result: {
				readonly prerenderedRoutes?: readonly {
					readonly route: string;
					readonly error?: unknown;
				}[];
			}) => Promise<void>,
		): unknown;
	};
	readonly logger?: { info(message: string): void };
}

/** The binding the Worker reads its deployed version from, so a cached answer never outlives its deploy. */
export const CLOUDFLARE_VERSION_BINDING = 'CF_VERSION_METADATA';

// An app's own version_metadata binding, from Nitro's cloudflare.wrangler option or the wrangler config Nitro merges, is the one read.
async function versionBinding(nitro: CloudflareNitro): Promise<string> {
	const own = nitro.options.cloudflare?.wrangler?.version_metadata?.binding;
	if (own) return own;
	const found = await nearestWranglerFile(nitro.options.rootDir ?? '.');
	const config = (
		found ? (found.path.endsWith('.toml') ? parseTOML(found.text) : parseJSONC(found.text)) : {}
	) as { version_metadata?: { binding?: string } };
	return config.version_metadata?.binding ?? CLOUDFLARE_VERSION_BINDING;
}

// ISR on Vercel keeps a rendered page for its s-maxage; on Cloudflare the Cache API does, keyed by the URL and the deployed version.
const edgeCacheEntrySource = (
	entry: string,
	binding: string,
) => `import worker from ${JSON.stringify(entry)};
export * from ${JSON.stringify(entry)};
const shared = (request) => request.method === 'GET' && !request.headers.has('cookie') && !request.headers.has('authorization');
const kept = (response) => {
	const control = response.headers.get('cache-control') ?? '';
	// Cloudflare's cache keys on the URL alone: an answer that varies on anything but its encoding is never shared. Only
	// requests with no cookie and no authorization reach the cache, so an answer varying on those two is their answer.
	const vary = (response.headers.get('vary') ?? '').split(',').map((name) => name.trim().toLowerCase()).filter(Boolean);
	return response.status === 200 && !response.headers.has('set-cookie') && /(?:^|,)\\s*s-maxage=[1-9]/i.test(control) && !/\\b(?:private|no-store)\\b/i.test(control) && vary.every((name) => name === 'accept-encoding' || name === 'cookie' || name === 'authorization');
};
export default {
	...worker,
	async fetch(request, env, context) {
		const version = env?.[${JSON.stringify(binding)}]?.id;
		if (!version || typeof caches === 'undefined' || !shared(request)) return worker.fetch(request, env, context);
		const key = new URL(request.url);
		// Appended to the query as sent, so an app's own parameters of any name stay part of the key.
		key.search = (key.search ? key.search + '&' : '?') + '__markless_version=' + encodeURIComponent(version);
		const hit = await caches.default.match(key.href);
		if (hit) return hit;
		const response = await worker.fetch(request, env, context);
		if (kept(response)) context.waitUntil(caches.default.put(key.href, response.clone()));
		return response;
	},
};
`;

const pascal = (name: string) =>
	name
		.split('-')
		.map((part) => part[0]!.toUpperCase() + part.slice(1))
		.join('');

/** The Durable Object class the Worker exports for a coordinator, and the binding request code reaches it through. */
export function coordinatorObjectNames(name: string): { className: string; binding: string } {
	return {
		className: `MarklessCoordinator${pascal(name)}`,
		binding: `MARKLESS_COORDINATOR_${name.replaceAll('-', '_').toUpperCase()}`,
	};
}

function coordinatorObjectsSource(contributions: readonly CoordinatorContribution[]): string {
	if (contributions.length === 0) return '';
	return [
		`import { coordinatorObject } from '@markless/router/vite/runtime/cloudflare-coordinators';`,
		...contributions.map(
			(contribution, index) =>
				`import Coordinator${index} from ${JSON.stringify(contribution.module)};\nexport const ${coordinatorObjectNames(contribution.name).className} = coordinatorObject(Coordinator${index});`,
		),
		'',
	].join('\n');
}

type CoordinatorWrangler = {
	durable_objects?: { bindings?: { name: string; class_name: string }[] };
	migrations?: { tag: string; new_sqlite_classes?: string[]; new_classes?: string[] }[];
};

// Each coordinator gets its binding and, once, a migration creating its class; an app's own objects and migrations stay first.
export function withCoordinatorObjects(
	config: CoordinatorWrangler,
	contributions: readonly CoordinatorContribution[],
): void {
	if (contributions.length === 0) return;
	const bindings = (config.durable_objects ??= {}).bindings ?? [];
	config.durable_objects.bindings = bindings;
	const migrations = (config.migrations ??= []);
	const created = new Set(
		migrations.flatMap((step) => [
			...(step.new_sqlite_classes ?? []),
			...(step.new_classes ?? []),
		]),
	);
	for (const { name } of contributions) {
		const { className, binding } = coordinatorObjectNames(name);
		if (!bindings.some((entry) => entry.name === binding))
			bindings.push({ name: binding, class_name: className });
		if (!created.has(className))
			migrations.push({ tag: `markless-${name}-v1`, new_sqlite_classes: [className] });
	}
}

/** A Worker build reaches each coordinator as a Durable Object; dev keeps them in its one process. */
export const cloudflareCoordinatorTarget: CoordinatorTarget = {
	name: 'cloudflare',
	runsHere: (config) =>
		config.command === 'build' &&
		(config.environments?.nitro?.resolve.conditions.includes('workerd') ?? false),
	requestSource: (contributions) =>
		coordinatorsSource(
			contributions,
			`import { objectCoordinator } from '@markless/router/vite/runtime/cloudflare-coordinators';`,
			(contribution) =>
				`objectCoordinator(${JSON.stringify(coordinatorObjectNames(contribution.name).binding)}, key)`,
		),
	entrySource: coordinatorObjectsSource,
};
/** What the Worker logs, once, when a request used a connection another request opened. */
export const SHARED_IO_MESSAGE =
	'[markless-router] A request used a connection that another request opened. A Worker cannot share a database client or pool between requests: open the client inside the page server half, api route or task that runs the query, and end it when the work is done. See https://markless.dev/router/deploying#postgres-from-a-worker';

// workerd names the fault in the error it throws, or in the cause a client library wraps it in.
const SHARED_IO_PLUGIN_SOURCE = `const fault = 'Cannot perform I/O on behalf of a different request';
const sharedIo = (error) => {
	for (let depth = 0; error && depth < 8; error = error.cause, depth++)
		if (String(error.message ?? error).includes(fault)) return true;
	return false;
};
let told = false;
export default function cloudflareSharedIo(nitroApp) {
	nitroApp.hooks.hook('error', (error) => {
		if (told || !sharedIo(error)) return;
		told = true;
		console.error(${JSON.stringify(SHARED_IO_MESSAGE)});
	});
}
`;

// Cloudflare serves an asset only at the URL its file name implies and redirects the other spelling,
// so a prerendered page is written as `guide.html` for `/guide` and `guide/index.html` for `/guide/`.
export function cloudflareModule(configured: {
	readonly autoSubfolderIndex: boolean;
	readonly coordinators: readonly CoordinatorContribution[];
}) {
	return {
		name: 'markless-router:cloudflare',
		async setup(nitro: CloudflareNitro) {
			if (nitro.options.dev || !isCloudflarePreset(nitro.options.preset)) return;
			trim.pages = nitro.options.preset === 'cloudflare-pages';
			if (nitro.options.buildDir && nitro.options.plugins) {
				const dir = join(nitro.options.buildDir, 'markless-router');
				const plugin = join(dir, 'cloudflare-shared-io.mjs');
				await mkdir(dir, { recursive: true });
				await writeFile(plugin, SHARED_IO_PLUGIN_SOURCE);
				nitro.options.plugins.push(plugin);
			}
			trim.workerFirst =
				Boolean(nitro.options.cloudflare?.wrangler?.assets?.run_worker_first) ||
				(await nearestWranglerSays(nitro.options.rootDir ?? '.', /run_worker_first/));
			if (!configured.autoSubfolderIndex) nitro.options.prerender.autoSubfolderIndex = false;
			if (
				nitro.options.entry &&
				nitro.options.buildDir &&
				nitro.options.preset !== 'cloudflare-pages'
			) {
				const dir = join(nitro.options.buildDir, 'markless-router');
				const entry = join(dir, 'cloudflare-entry.mjs');
				await mkdir(dir, { recursive: true });
				await writeFile(
					entry,
					edgeCacheEntrySource(nitro.options.entry, await versionBinding(nitro)) +
						// Loaded when Nitro bundles the Worker, so a coordinator a feature adds during the build is in it; none adds no code.
						`export * from ${JSON.stringify(COORDINATOR_OBJECTS_ID)};\n`,
				);
				nitro.options.entry = entry;
			}
			// Nitro prerenders before it writes the Worker, so the pages are left out once it is written.
			let prerendered = new Set<string>();
			nitro.hooks?.hook('prerender:done', async ({ prerenderedRoutes = [] }) => {
				prerendered = new Set(
					prerenderedRoutes.flatMap((route) => (route.error ? [] : [route.route])),
				);
			});
			nitro.hooks?.hook('compiled', async () => {
				const serverDir = nitro.options.output.serverDir;
				const config = JSON.parse(
					await readFile(join(serverDir, 'wrangler.json'), 'utf8').catch(() => '{}'),
				) as WranglerConfig;
				if (config.main && !config.pages_build_output_dir) {
					const own = config as WranglerConfig &
						CoordinatorWrangler & {
							version_metadata?: { binding?: string };
						};
					own.version_metadata ??= { binding: CLOUDFLARE_VERSION_BINDING };
					withCoordinatorObjects(own, configured.coordinators);
					await writeFile(
						join(serverDir, 'wrangler.json'),
						`${JSON.stringify(own, null, 2)}\n`,
					);
				}
				const workerFirst = workerFirstPatterns(config);
				if (workerFirst === undefined || !config.main) return;
				const { pages, bytes } = await pruneRenderedPages(
					serverDir,
					prerendered,
					workerFirst,
					config.main,
				);
				if (pages > 0)
					nitro.logger?.info(
						`Markless Router left ${pages} prerendered pages out of the Worker (${(bytes / 1048576).toFixed(1)} MiB).`,
					);
			});
		},
	};
}

interface WranglerAssets {
	readonly html_handling?: string;
	readonly run_worker_first?: boolean | readonly string[];
}

interface WranglerConfig {
	readonly main?: string;
	readonly pages_build_output_dir?: string;
	readonly assets?: WranglerAssets;
	readonly env?: Readonly<Record<string, { readonly assets?: WranglerAssets }>>;
}

// Every run_worker_first pattern of the config and its environments, or undefined when pruning is not safe:
// Pages routes by _routes.json, and only Cloudflare's default html handling serves `/guide` from guide.html.
export function workerFirstPatterns(config: WranglerConfig): string[] | undefined {
	if (config.pages_build_output_dir !== undefined) return undefined;
	const patterns: string[] = [];
	for (const assets of [
		config.assets,
		...Object.values(config.env ?? {}).map((env) => env.assets),
	]) {
		if (!assets) continue;
		if (assets.html_handling !== undefined && assets.html_handling !== 'auto-trailing-slash')
			return undefined;
		if (assets.run_worker_first === true) return undefined;
		if (Array.isArray(assets.run_worker_first)) patterns.push(...assets.run_worker_first);
	}
	return patterns;
}

const PAGE_IMPORT = /"(\/?pages\/[^"]+)"\s*:\s*\(\)\s*=>\s*import\(\s*"(\.{1,2}\/[^"]+)"\s*\)/g;
const RELATIVE_IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)["'](\.{1,2}\/[^"']+)["']/g;

/**
 * Cloudflare's Worker is capped at 64 MiB, and a request for a prerendered page or its fragment URL never reaches it.
 * A page with no params whose page and fragment URLs were both prerendered loses its import from the route table,
 * and every server module nothing else reaches is deleted.
 */
export async function pruneRenderedPages(
	serverDir: string,
	prerendered: ReadonlySet<string>,
	workerFirst: readonly string[] = [],
	main = 'index.mjs',
): Promise<{ pages: number; bytes: number }> {
	// A URL that `assets.run_worker_first` sends to the Worker is rendered there even when its file exists; a `!` pattern wins.
	const glob = (pattern: string) =>
		new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);
	const include = workerFirst.filter((pattern) => !pattern.startsWith('!')).map(glob);
	const exclude = workerFirst
		.filter((pattern) => pattern.startsWith('!'))
		.map((pattern) => glob(pattern.slice(1)));
	const runsWorker = (url: string) =>
		include.some((pattern) => pattern.test(url)) &&
		!exclude.some((pattern) => pattern.test(url));
	const servedAsFile = (path: string) => {
		const spellings = [path.replace(/\/$/, '') || '/', `${path.replace(/\/$/, '')}/`];
		return (
			spellings.some((spelling) => prerendered.has(spelling)) && !spellings.some(runsWorker)
		);
	};
	const files = (await readdir(serverDir, { recursive: true }))
		.filter((file) => file.endsWith('.mjs'))
		.map((file) => join(serverDir, file));
	const sources = new Map(
		await Promise.all(files.map(async (file) => [file, await readFile(file, 'utf8')] as const)),
	);
	let pages = 0;
	for (const [file, source] of sources) {
		const imports = [...source.matchAll(PAGE_IMPORT)];
		if (imports.length === 0) continue;
		const manifest = buildRouteManifestFromFileIds(imports.map((match) => match[1]!));
		const unrendered = new Set(
			manifest.routes
				.filter(
					(route) =>
						route.params.length === 0 &&
						servedAsFile(route.pathname) &&
						servedAsFile(`${FRAGMENT_PATH_PREFIX}${route.pathname}`),
				)
				.map((route) => route.file),
		);
		if (unrendered.size === 0) continue;
		const rewritten = source.replace(PAGE_IMPORT, (match, page: string) => {
			if (!unrendered.has(normalizeRouteFileId(page))) return match;
			pages++;
			return `${JSON.stringify(page)}: () => Promise.reject(new Error(${JSON.stringify(`Markless Router: ${page} is prerendered and served as a file, so this Worker does not carry it.`)}))`;
		});
		sources.set(file, rewritten);
		await writeFile(file, rewritten);
	}
	if (pages === 0) return { pages, bytes: 0 };
	const reached = new Set<string>();
	const pending = [resolve(serverDir, main)];
	for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
		if (reached.has(file)) continue;
		reached.add(file);
		for (const match of sources.get(file)?.matchAll(RELATIVE_IMPORT) ?? [])
			pending.push(resolve(dirname(file), match[1]!));
	}
	let bytes = 0;
	for (const file of files) {
		if (reached.has(file)) continue;
		bytes += (await stat(file)).size;
		await rm(file);
		await rm(`${file}.map`, { force: true });
	}
	return { pages, bytes };
}

const WORKER_CONDITIONS = ['workerd', 'worker', 'browser'];

type ExportsEntry = string | { readonly [condition: string]: ExportsEntry } | null | undefined;

// Only the branches this kind of request can take: a require never takes an import branch's Worker build.
function hasWorkerBuild(entry: ExportsEntry, other: string): boolean {
	if (!entry || typeof entry !== 'object') return false;
	return Object.entries(entry).some(
		([condition, value]) =>
			condition !== other &&
			(WORKER_CONDITIONS.includes(condition) || hasWorkerBuild(value, other)),
	);
}

function conditionTarget(entry: ExportsEntry, conditions: readonly string[]): string | undefined {
	if (typeof entry === 'string') return entry;
	if (!entry || typeof entry !== 'object') return undefined;
	for (const [condition, value] of Object.entries(entry))
		if (conditions.includes(condition)) {
			const target = conditionTarget(value, conditions);
			if (target) return target;
		}
	return undefined;
}

async function installedPackage(name: string, importer: string) {
	for (let dir = dirname(importer); dir !== dirname(dir); dir = dirname(dir)) {
		const root = join(dir, 'node_modules', name);
		const manifest = await readFile(join(root, 'package.json'), 'utf8').catch(() => undefined);
		if (manifest === undefined) continue;
		return {
			root: await realpath(root),
			exports: (JSON.parse(manifest) as { exports?: unknown }).exports as
				| Record<string, ExportsEntry>
				| ExportsEntry,
		};
	}
	return undefined;
}

/**
 * A package whose exports offer a Node build and a default one, with no Worker or browser build, ships the default one
 * for runtimes without Node's APIs, often missing what the Node build exports. Under nodejs_compat a Worker has those
 * APIs, so a Worker build takes the Node build there, as a Node server would.
 */
export function cloudflareNodeBuildsPlugin(): Plugin {
	return {
		name: 'markless-router:cloudflare-node-builds',
		apply: 'build',
		applyToEnvironment: (environment) =>
			environment.name === 'nitro' &&
			environment.config.resolve.conditions.includes('workerd'),
		// CommonJS code bundled into the Worker's ESM still reads __filename and __dirname, which a Worker never defines.
		configEnvironment(name, config) {
			if (name !== 'nitro' || !config.resolve?.conditions?.includes('workerd')) return;
			return {
				define: {
					__filename: JSON.stringify('/index.mjs'),
					__dirname: JSON.stringify('/'),
				},
				// The Workers runtime takes only handlers and classes from the entry: code shared between chunks never moves into it.
				build: { rolldownOptions: { preserveEntrySignatures: 'strict' } },
			};
		},
		resolveId: {
			order: 'pre',
			async handler(source, importer, options) {
				if (!importer || !/^(?:@[\w-][\w.-]*\/)?[\w-][\w.-]*(?:\/|$)/.test(source)) return;
				const parts = source.split('/');
				const name = source.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]!;
				const found = await installedPackage(name, importer.split('?')[0]!);
				if (!found || !found.exports || typeof found.exports !== 'object') return;
				const subpath = `.${source.slice(name.length)}`;
				const exportsMap = found.exports as Record<string, ExportsEntry>;
				const entry = Object.keys(exportsMap).some((key) => key.startsWith('.'))
					? exportsMap[subpath]
					: subpath === '.'
						? exportsMap
						: undefined;
				if (!entry || typeof entry !== 'object' || !('node' in entry)) return;
				const required =
					(options as { kind?: string } | undefined)?.kind === 'require-call';
				if (hasWorkerBuild(entry, required ? 'import' : 'require')) return;
				const node = conditionTarget(
					entry.node,
					required
						? ['node', 'require', 'default']
						: ['node', 'import', 'module', 'default'],
				);
				return node ? resolve(found.root, node) : undefined;
			},
		},
	};
}

const PUBLIC_ASSETS_DATA = '#nitro/virtual/public-assets-data';
const EMPTY_PUBLIC_ASSETS = '\0markless-router:cloudflare-public-assets';

/**
 * Nitro lists every public file, with its etag and size, in the server bundle so a request for one can be forwarded to
 * the assets. Cloudflare serves those files before the Worker runs, so the Worker drops the list (2.7 MB to parse on
 * every cold isolate for 11,664 files), unless an app's run_worker_first sends asset URLs to the Worker.
 */
// Pages routes requests by _routes.json, which can send public files to the Function: it keeps the list, as does a
// Worker whose run_worker_first sends asset URLs to it.
const trim = { pages: false, workerFirst: false };

async function nearestWranglerSays(rootDir: string, pattern: RegExp): Promise<boolean> {
	const found = await nearestWranglerFile(rootDir);
	return found !== undefined && pattern.test(found.text);
}

// The wrangler config Nitro merges: the nearest wrangler.json, wrangler.jsonc or wrangler.toml at or above the app.
async function nearestWranglerFile(
	rootDir: string,
): Promise<{ readonly path: string; readonly text: string } | undefined> {
	for (let dir = resolve(rootDir); ; dir = dirname(dir)) {
		for (const name of ['wrangler.json', 'wrangler.jsonc', 'wrangler.toml']) {
			const path = join(dir, name);
			const text = await readFile(path, 'utf8').catch(() => undefined);
			if (text !== undefined) return { path, text };
		}
		if (dir === dirname(dir)) return undefined;
	}
}

export function cloudflareWorkerTrimPlugin(): Plugin {
	return {
		name: 'markless-router:cloudflare-worker-trim',
		apply: 'build',
		applyToEnvironment: (environment) =>
			environment.name === 'nitro' &&
			environment.config.resolve.conditions.includes('workerd'),
		resolveId: {
			order: 'pre',
			handler(source) {
				if (source === PUBLIC_ASSETS_DATA && !trim.workerFirst && !trim.pages)
					return EMPTY_PUBLIC_ASSETS;
			},
		},
		load(id) {
			if (id === EMPTY_PUBLIC_ASSETS) return 'export default {};';
		},
	};
}
