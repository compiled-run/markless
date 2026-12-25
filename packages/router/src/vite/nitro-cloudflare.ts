import { parseJSONC } from 'confbox/jsonc';
import { parseTOML } from 'confbox/toml';
import { dirname, isAbsolute, join, resolve } from 'pathe';
import type { OutputBundle, PluginContext } from 'rolldown';
import type { Plugin } from 'vite';
import { buildRouteManifestFromFileIds, normalizeRouteFileId } from '../route-manifest.ts';
import { FRAGMENT_PATH_PREFIX } from './fragment-navigation.ts';
import { isCloudflarePreset } from './nitro-compressed-assets.ts';

interface CloudflareNitro {
	readonly options: {
		readonly preset?: string;
		readonly dev?: boolean;
		entry?: string;
		readonly rootDir: string;
		cloudflare?: { deployConfig?: boolean; wrangler?: WranglerConfig };
		prerender: { autoSubfolderIndex?: boolean };
	};
	readonly hooks: {
		hook(
			name: 'prerender:done',
			handler: (result: {
				readonly prerenderedRoutes?: readonly {
					readonly route: string;
					readonly error?: unknown;
				}[];
			}) => void,
		): unknown;
	};
	readonly logger?: { info(message: string): void };
}

export interface CloudflareState {
	/** Set while a Worker is being built. */
	nitro: CloudflareNitro | undefined;
	/** The entry the router's own wraps. */
	entry: string | undefined;
	/** Nitro prerenders before it bundles the Worker, so these are known by then. */
	prerendered: ReadonlySet<string>;
	config: Promise<NearestWranglerConfig | undefined> | undefined;
}

export function cloudflareState(): CloudflareState {
	return { nitro: undefined, entry: undefined, prerendered: new Set(), config: undefined };
}

/** The binding the Worker reads its deployed version from, so a cached answer never outlives its deploy. */
export const CLOUDFLARE_VERSION_BINDING = 'CF_VERSION_METADATA';

// An app's own version_metadata binding, from Nitro's cloudflare.wrangler option or the wrangler config Nitro merges, is
// the one read; without one, Nitro writes ours into the config it generates.
async function versionBinding(context: PluginContext, state: CloudflareState): Promise<string> {
	const { options } = state.nitro!;
	const found = await nearestWranglerConfig(context, state);
	const own =
		options.cloudflare?.wrangler?.version_metadata ??
		(found?.dir === resolve(options.rootDir) ? found.config.version_metadata : undefined);
	if (own) return own.binding ?? CLOUDFLARE_VERSION_BINDING;
	options.cloudflare ??= {};
	options.cloudflare.wrangler = {
		...options.cloudflare.wrangler,
		version_metadata: { binding: CLOUDFLARE_VERSION_BINDING },
	};
	return CLOUDFLARE_VERSION_BINDING;
}

const ENTRY_ID = '#markless-router/cloudflare-entry';

// ISR on Vercel keeps a rendered page for its s-maxage; on Cloudflare the Cache API does, keyed by the URL and the deployed version.
const edgeCacheEntrySource = (
	entry: string,
	binding: string,
) => `import worker from ${JSON.stringify(entry)};
export * from ${JSON.stringify(entry)};
const shared = (request) => request.method === 'GET' && !request.headers.has('cookie') && !request.headers.has('authorization');
const kept = (response) => {
	const control = response.headers.get('cache-control') ?? '';
	// Cloudflare's cache keys on the URL alone: an answer that varies on anything but its encoding is never shared.
	const vary = (response.headers.get('vary') ?? '').split(',').map((name) => name.trim().toLowerCase()).filter(Boolean);
	return response.status === 200 && !response.headers.has('set-cookie') && /(?:^|,)\\s*s-maxage=[1-9]/i.test(control) && !/\\b(?:private|no-store)\\b/i.test(control) && vary.every((name) => name === 'accept-encoding');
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

// Cloudflare serves an asset only at the URL its file name implies and redirects the other spelling,
// so a prerendered page is written as `guide.html` for `/guide` and `guide/index.html` for `/guide/`.
export function cloudflareModule(
	configured: { readonly autoSubfolderIndex: boolean },
	state: CloudflareState,
) {
	return {
		name: 'markless-router:cloudflare',
		setup(nitro: CloudflareNitro) {
			const { options } = nitro;
			if (options.dev || !isCloudflarePreset(options.preset)) return;
			Object.assign(state, cloudflareState(), { nitro });
			if (!configured.autoSubfolderIndex) options.prerender.autoSubfolderIndex = false;
			if (options.entry && options.preset !== 'cloudflare-pages') {
				state.entry = options.entry;
				options.entry = ENTRY_ID;
			}
			nitro.hooks.hook('prerender:done', ({ prerenderedRoutes = [] }) => {
				state.prerendered = new Set(
					prerenderedRoutes.flatMap((route) => (route.error ? [] : [route.route])),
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
	readonly assets?: WranglerAssets;
	readonly version_metadata?: { readonly binding?: string };
	readonly env?: Readonly<Record<string, { readonly assets?: WranglerAssets }>>;
}

// Every run_worker_first pattern of the config and its environments, or undefined when a prerendered URL may reach the
// Worker: only Cloudflare's default html handling serves `/guide` from guide.html.
export function workerFirstPatterns(config: WranglerConfig): string[] | undefined {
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

// The patterns of every config that ends up in the Worker's; Pages routes by _routes.json instead.
async function workerFirst(
	context: PluginContext,
	state: CloudflareState,
): Promise<string[] | undefined> {
	const { options } = state.nitro!;
	if (options.preset === 'cloudflare-pages' || options.cloudflare?.deployConfig === false)
		return undefined;
	const found = await nearestWranglerConfig(context, state);
	const own = workerFirstPatterns(options.cloudflare?.wrangler ?? {});
	const app = workerFirstPatterns(found?.config ?? {});
	return own && app && [...own, ...app];
}

/**
 * The pages of a route table whose page and fragment URLs were both prerendered and take no params: a request for one
 * never reaches the Worker, which Cloudflare caps at 64 MiB.
 */
export function pagesServedAsFiles(
	pages: readonly string[],
	prerendered: ReadonlySet<string>,
	workerFirst: readonly string[] = [],
): ReadonlySet<string> {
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
	return new Set(
		buildRouteManifestFromFileIds(pages)
			.routes.filter(
				(route) =>
					route.params.length === 0 &&
					servedAsFile(route.pathname) &&
					servedAsFile(`${FRAGMENT_PATH_PREFIX}${route.pathname}`),
			)
			.map((route) => route.file),
	);
}

/** The chunks no entry of the bundle reaches through its imports. */
export function unreachedChunks(bundle: OutputBundle): string[] {
	const chunks = Object.values(bundle).filter((output) => output.type === 'chunk');
	const reached = new Set<string>();
	const pending = chunks.filter((chunk) => chunk.isEntry).map((chunk) => chunk.fileName);
	for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
		if (reached.has(file)) continue;
		reached.add(file);
		const chunk = bundle[file];
		if (chunk?.type === 'chunk') pending.push(...chunk.imports, ...chunk.dynamicImports);
	}
	return chunks.map((chunk) => chunk.fileName).filter((file) => !reached.has(file));
}

type SyntaxNode = {
	readonly type?: string;
	readonly start: number;
	readonly end: number;
	readonly [key: string]: unknown;
};

/** Each `"pages/…": () => import(…)` of a route table: the page, and where its import is. */
export function pageImports(program: unknown): { page: string; start: number; end: number }[] {
	const found: { page: string; start: number; end: number }[] = [];
	const pending: unknown[] = [program];
	while (pending.length > 0) {
		const node = pending.pop();
		if (!node || typeof node !== 'object') continue;
		pending.push(...Object.values(node));
		const { type, key, value } = node as SyntaxNode;
		if (type !== 'Property') continue;
		const page = (key as SyntaxNode).value;
		let body = (value as SyntaxNode).body as SyntaxNode | undefined;
		// A page that shares its chunk is read from it: `import(…).then(…)`.
		while (body?.type === 'CallExpression')
			body = (body.callee as SyntaxNode).object as SyntaxNode | undefined;
		if (
			typeof page === 'string' &&
			/^\/?pages\//.test(page) &&
			body?.type === 'ImportExpression'
		)
			found.push({ page, start: body.start, end: body.end });
	}
	return found.toSorted((a, b) => a.start - b.start);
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

interface InstalledPackage {
	readonly root: string;
	readonly exports: Record<string, ExportsEntry> | ExportsEntry;
}

type InstalledPackages = Map<string, Promise<InstalledPackage | undefined>>;

// The nearest node_modules folder at or above `dir` that holds the package, as the bundler finds and reads it.
function installedPackage(
	context: PluginContext,
	name: string,
	dir: string,
	known: InstalledPackages,
): Promise<InstalledPackage | undefined> {
	const key = `${name}\0${dir}`;
	const find = async () => {
		const manifest = await context.resolve(join(dir, 'node_modules', name, 'package.json'));
		if (manifest && !manifest.external) {
			const text = await bundledText(context, manifest.id);
			return {
				root: dirname(manifest.id),
				exports: (JSON.parse(text) as { exports?: InstalledPackage['exports'] }).exports,
			};
		}
		const above = dirname(dir);
		return above === dir ? undefined : installedPackage(context, name, above, known);
	};
	const found = known.get(key) ?? find();
	known.set(key, found);
	return found;
}

/**
 * A package whose exports offer a Node build and a default one, with no Worker or browser build, ships the default one
 * for runtimes without Node's APIs, often missing what the Node build exports. Under nodejs_compat a Worker has those
 * APIs, so a Worker build takes the Node build there, as a Node server would.
 */
export function cloudflareNodeBuildsPlugin(): Plugin {
	const known: InstalledPackages = new Map();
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
			};
		},
		resolveId: {
			order: 'pre',
			async handler(source, importer, options) {
				if (!importer || !/^(?:@[\w-][\w.-]*\/)?[\w-][\w.-]*(?:\/|$)/.test(source)) return;
				const from = dirname(importer.split('?')[0]!);
				if (!isAbsolute(from)) return;
				const parts = source.split('/');
				const name = source.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]!;
				const found = await installedPackage(this, name, from, known);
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

const WRANGLER_FILES = ['wrangler.json', 'wrangler.jsonc', 'wrangler.toml'];

interface NearestWranglerConfig {
	readonly dir: string;
	readonly config: WranglerConfig;
}

// The nearest wrangler config at or above the app, read by the bundler; Nitro merges only one in the app's own folder.
function nearestWranglerConfig(
	context: PluginContext,
	state: CloudflareState,
): Promise<NearestWranglerConfig | undefined> {
	return (state.config ??= (async () => {
		for (let dir = resolve(state.nitro!.options.rootDir); ; dir = dirname(dir)) {
			for (const name of WRANGLER_FILES) {
				const file = await context.resolve(join(dir, name));
				if (!file || file.external) continue;
				const text = await bundledText(context, file.id);
				return {
					dir,
					config: (name.endsWith('.toml')
						? parseTOML(text)
						: parseJSONC(text)) as WranglerConfig,
				};
			}
			if (dir === dirname(dir)) return undefined;
		}
	})());
}

// Vite loads `?raw` as a module whose default export is the file's text.
async function bundledText(context: PluginContext, file: string): Promise<string> {
	const { code } = await context.load({ id: `${file}?raw` });
	const [statement] = context.parse(code!).body;
	if (
		statement?.type === 'ExportDefaultDeclaration' &&
		statement.declaration.type === 'Literal' &&
		typeof statement.declaration.value === 'string'
	)
		return statement.declaration.value;
	throw new Error(`Markless Router: Vite did not hand over the text of ${file}.`);
}

const PUBLIC_ASSETS_DATA = '#nitro/virtual/public-assets-data';
const EMPTY_PUBLIC_ASSETS = '\0markless-router:cloudflare-public-assets';

/**
 * The Worker without what Cloudflare answers for it: pages served as files, and Nitro's list of every public file with
 * its etag and size (2.7 MB to parse on every cold isolate for 11,664 files), kept where run_worker_first or Pages'
 * _routes.json can send those URLs to the Worker.
 */
export function cloudflareWorkerPlugin(state: CloudflareState): Plugin {
	return {
		name: 'markless-router:cloudflare-worker',
		apply: 'build',
		applyToEnvironment: (environment) =>
			environment.name === 'nitro' &&
			environment.config.resolve.conditions.includes('workerd'),
		resolveId: {
			order: 'pre',
			async handler(source) {
				if (!state.nitro) return;
				if (source === ENTRY_ID) return ENTRY_ID;
				if (source === PUBLIC_ASSETS_DATA && (await workerFirst(this, state))?.length === 0)
					return EMPTY_PUBLIC_ASSETS;
			},
		},
		async load(id) {
			if (id === EMPTY_PUBLIC_ASSETS) return 'export default new Set();';
			if (id === ENTRY_ID && state.entry)
				return edgeCacheEntrySource(state.entry, await versionBinding(this, state));
		},
		async transform(code) {
			if (state.prerendered.size === 0 || !code.includes('pages/')) return;
			const patterns = await workerFirst(this, state);
			if (!patterns) return;
			const imports = pageImports(this.parse(code));
			if (imports.length === 0) return;
			const served = pagesServedAsFiles(
				imports.map(({ page }) => page),
				state.prerendered,
				patterns,
			);
			const dropped = imports.filter(({ page }) => served.has(normalizeRouteFileId(page)));
			if (dropped.length === 0) return;
			let output = code;
			for (const { page, start, end } of dropped.toReversed())
				output = [
					output.slice(0, start),
					`Promise.reject(new Error(${JSON.stringify(`Markless Router: ${page} is prerendered and served as a file, so this Worker does not carry it.`)}))`,
					output.slice(end),
				].join('');
			state.nitro?.logger?.info(
				`Markless Router left ${dropped.length} prerendered pages out of the Worker.`,
			);
			return { code: output, map: null };
		},
		// The bundler still writes a chunk whose only import() it removed as unused.
		generateBundle(_options, bundle) {
			if (!state.nitro) return;
			for (const file of unreachedChunks(bundle)) {
				delete bundle[file];
				delete bundle[`${file}.map`];
			}
		},
	};
}
