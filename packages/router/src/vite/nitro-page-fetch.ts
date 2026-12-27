import { analyzeModuleCallReach } from '@markless/compiler';
import { runtimeDir } from 'nitro/meta';
import { isAbsolute, join, relative, resolve } from 'pathe';
import type { Plugin as RolldownPlugin } from 'rolldown';
import { decodePath, parseURL } from 'ufo';
import type { Plugin } from 'vite';
import { isPageModuleFile, normalizeRouteFileId } from '../route-manifest.ts';

// `fetch` in an app module is bound to the router's own; only a build whose pages hold one renders them inside it.

export const PAGE_FETCH_ID = 'virtual:markless-router/page-fetch';
const RESOLVED_PAGE_FETCH_ID = `\0${PAGE_FETCH_ID}`;
/** Where the framework's own packages lie when they are not installed: in its repository, or linked from it. */
const FRAMEWORK_PACKAGES = resolve(import.meta.dirname, '../../..');
const APP_SCRIPT = /\.(?:[cm]?[jt]sx?|tsui)$/;

/** The module Nitro's own server calls its routes in-process from. */
const NITRO_APP_MODULE = join(runtimeDir, 'app.mjs');
/** The route Nitro answers pages from; its build-time renderer names the file, its server build leaves the ending off. */
const NITRO_PAGE_ROUTE = join(runtimeDir, 'internal/routes/ssr-renderer.mjs');
const PAGE_ROUTE_ID = '\0markless-router:page-route';

export interface PageFetchState {
	/** The page server's entry file, when a page's code calls the global `fetch`. */
	built: string | undefined;
}

export function pageFetchState(): PageFetchState {
	return { built: undefined };
}

export function pageFetchPlugin(state: PageFetchState): Plugin[] {
	const fetching = new Set<string>();
	return [authoredFetchPlugin(fetching), boundFetchPlugin(state, fetching)];
}

/** Notes the app modules that use the global `fetch`, from the source as written, before anything compiles it. */
function authoredFetchPlugin(fetching: Set<string>): Plugin {
	return {
		name: 'markless-router:authored-fetch',
		enforce: 'pre',
		applyToEnvironment: (environment) => environment.name === 'ssr',
		transform: {
			order: 'pre',
			handler(code, id) {
				if (isAppScript(id) && callsGlobalFetch(id, code)) fetching.add(id);
				else fetching.delete(id);
			},
		},
	};
}

function boundFetchPlugin(state: PageFetchState, fetching: ReadonlySet<string>): Plugin {
	let root = '';
	let tests = false;
	return {
		name: 'markless-router:page-fetch',
		enforce: 'post',
		configResolved(config) {
			root = config.root;
			tests = config.plugins.some((plugin) => plugin.name.startsWith('vitest:'));
		},
		applyToEnvironment: (environment) => environment.name === 'ssr',
		buildStart() {
			state.built = undefined;
		},
		resolveId: (source) => (source === PAGE_FETCH_ID ? RESOLVED_PAGE_FETCH_ID : null),
		load: (id) =>
			id === RESOLVED_PAGE_FETCH_ID
				? `export * from '@markless/router/vite/runtime/page-fetch';`
				: null,
		// On the first line, so every line keeps its number.
		transform: (code, id) =>
			tests || !fetching.has(id)
				? null
				: {
						code: `import { pageFetch as fetch } from '${PAGE_FETCH_ID}';${code}`,
						map: null,
					},
		writeBundle(options, bundle) {
			if (!options.dir) return;
			const importersOf = (id: string) => {
				const info = this.getModuleInfo(id);
				return info ? [...info.importers, ...info.dynamicImporters] : [];
			};
			if (!pageReaches(RESOLVED_PAGE_FETCH_ID, importersOf, root)) return;
			for (const chunk of Object.values(bundle))
				if (
					chunk.type === 'chunk' &&
					chunk.isEntry &&
					chunk.exports.includes('renderWithPageFetch')
				)
					state.built = resolve(options.dir, chunk.fileName);
		},
	};
}

const isAppScript = (id: string) =>
	isAbsolute(id) &&
	APP_SCRIPT.test(id) &&
	!id.split('/').includes('node_modules') &&
	!isFrameworkSource(id);

/** The framework calls no `fetch` for a page, and reading all of it would slow every build that runs on its source. */
function isFrameworkSource(id: string): boolean {
	const [parent, folder] = relative(FRAMEWORK_PACKAGES, id).split('/');
	return parent !== '..' && (folder === 'src' || folder === 'dist');
}

function callsGlobalFetch(filename: string, source: string): boolean {
	return analyzeModuleCallReach({ filename, source }).units.some((unit) =>
		unit.hostReads.some((read) => read.name.split('.')[0] === 'fetch'),
	);
}

/** Whether a page, and not only an endpoint or middleware, imports the module, through any number of others. */
export function pageReaches(
	module: string,
	importersOf: (id: string) => readonly string[],
	root: string,
): boolean {
	const seen = new Set([module]);
	for (const id of seen) {
		if (
			isPageModuleFile(
				normalizeRouteFileId(relative(root, decodePath(parseURL(id).pathname))),
			)
		)
			return true;
		for (const importer of importersOf(id)) seen.add(importer);
	}
	return false;
}

/** Puts the router's `fetch` around the route Nitro answers pages from: in a build only when a page calls it. */
export function pageFetchRoutePlugin(state: PageFetchState, dev: boolean): RolldownPlugin {
	return {
		name: 'markless-router:page-fetch-route',
		resolveId: {
			order: 'pre',
			handler: (source, importer) =>
				(source === NITRO_PAGE_ROUTE || `${source}.mjs` === NITRO_PAGE_ROUTE) &&
				importer !== PAGE_ROUTE_ID &&
				(dev || state.built)
					? PAGE_ROUTE_ID
					: null,
		},
		load: (id) => (id === PAGE_ROUTE_ID ? pageRouteSource(state.built) : null),
	};
}

function pageRouteSource(built: string | undefined): string {
	const pageServer = built
		? `import(${JSON.stringify(built)})`
		: `globalThis.__VITE_ENVIRONMENT_RUNNER_IMPORT__("ssr", ${JSON.stringify(PAGE_FETCH_ID)})`;
	return [
		"import { AsyncLocalStorage } from 'node:async_hooks';",
		`import { serverFetch } from ${JSON.stringify(NITRO_APP_MODULE)};`,
		`import answer from ${JSON.stringify(NITRO_PAGE_ROUTE)};`,
		'const server = { serverFetch, pages: new AsyncLocalStorage() };',
		'export default async (event) =>',
		`\t(await ${pageServer}).renderWithPageFetch(server, event.req, event.url, event.res.headers.getSetCookie(), () => answer(event));`,
	].join('\n');
}
