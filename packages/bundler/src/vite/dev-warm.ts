import type { DevEnvironment, EnvironmentModuleNode, ViteDevServer } from 'vite';
import { isCSSRequest } from 'vite';
import { joinURL, parseURL, withoutBase } from 'ufo';
import { extname } from 'pathe';
import { MARKLESS_DEV_WARM_PATH } from '@markless/web/fns/dev-warm';
import { RESUME_MODULE_ATTRIBUTE } from '@markless/web/fns/container-region';
import {
	devBrowserVirtualModuleUrl,
	isResumeSourceRequest,
	resumeSourceRequest,
} from '../virtual-ids.ts';

export const MARKLESS_DEV_WARM_CLIENT_ID = 'virtual:markless:dev-warm-client';

const VITE_ID_PREFIX = '/@id/';
const VITE_NULL_BYTE = '__x00__';
const KNOWN_SCRIPT_URL = /\.(?:[jt]sx?|m[jt]s|vue|marko|svelte|astro|imba|mdx)(?:$|\?)/;

// Waits for the page to go idle, so first paint and the load event never wait on it.
export function createDevWarmClientAsset(): string {
	return `const RESUME_MODULE = ${JSON.stringify(RESUME_MODULE_ATTRIBUTE)};
async function warmPage() {
  const { marklessPreloadResumeModule } = await import('@markless/web/fns/dev-warm');
  const entries = new Set([...document.querySelectorAll('script[' + RESUME_MODULE + ']')].map((script) => new URL(script.getAttribute(RESUME_MODULE), script.baseURI).href));
  for (const entry of entries) marklessPreloadResumeModule(entry).catch(() => {});
}
// A page in a background tab may never go idle, so it warms after a second anyway.
const whenIdle = () => globalThis.requestIdleCallback ? requestIdleCallback(warmPage, { timeout: 1000 }) : setTimeout(warmPage);
if (document.readyState === 'complete') whenIdle();
else addEventListener('load', whenIdle, { once: true });
`;
}

type DevWarmFacts = {
	readonly pageForUrl: () => ((url: string) => string | undefined) | undefined;
	readonly resolverSymbolModules: (resolverId: string) => readonly string[];
};

// The dev counterpart of the build's preload plan for a page: its resume entry, its route's resume module and
// everything that module can import, statically or through import(), compiled on the server and named by the
// URL the page's own import will ask for.
export function installDevWarm(
	server: ViteDevServer,
	clientEnvironment: string,
	facts: DevWarmFacts,
): void {
	const path = joinURL(server.config.base, MARKLESS_DEV_WARM_PATH);
	server.middlewares.use(async (request, response, next) => {
		const url = parseURL(request.url ?? '');
		if (url.pathname !== path) return next();
		const query = new URLSearchParams(url.search);
		const entry = query.get('entry');
		const environment = server.environments[clientEnvironment];
		const route = facts.pageForUrl()?.(query.get('page') ?? '');
		const roots = [
			servedPath(entry ?? '', server.config.base),
			...(route ? [resumeSourceRequest(joinURL('/', route))] : []),
		];
		const urls =
			environment && entry
				? await preloadUrls(environment, roots, facts, server.config.base)
				: [];
		response.setHeader('content-type', 'application/json');
		response.end(JSON.stringify(urls));
	});
}

function servedPath(href: string, base: string): string {
	const { pathname, search } = parseURL(href);
	return withoutBase(pathname, base) + search;
}

async function preloadUrls(
	environment: DevEnvironment,
	roots: readonly string[],
	facts: DevWarmFacts,
	base: string,
): Promise<string[]> {
	const found = await Promise.all(roots.map((url) => moduleAt(environment, url)));
	const pages = new Set(found.filter((module) => module !== undefined));
	const reached = new Set(pages);
	const urls = new Set([...pages].map((module) => servedUrl(module, base)));
	let wave = [...pages];
	while (wave.length > 0) {
		await Promise.all(wave.map((module) => transformed(environment, module.url)));
		// A resolver imports its symbol modules through a computed table, spelled by the bundler.
		const symbols = wave.flatMap((module) =>
			facts.resolverSymbolModules(withoutNullByte(module.id ?? '')),
		);
		for (const id of symbols)
			urls.add(
				withQueryFirst(
					devBrowserVirtualModuleUrl(id, (path) => joinURL(base, path)),
					'import',
				),
			);
		const symbolModules = await Promise.all(
			symbols.map((id) => virtualModule(environment, id)),
		);
		wave = [
			...new Set([
				...wave.flatMap((module) => [...module.importedModules]),
				...symbolModules.flatMap((module) => (module ? [...module.importedModules] : [])),
			]),
		].filter((module) => !reached.has(module) && !isOtherPage(module, pages));
		for (const module of wave) {
			reached.add(module);
			urls.add(servedUrl(module, base));
		}
	}
	return [...urls];
}

// A routed page's entry can import every route's resume module; only this page's is followed.
function isOtherPage(
	module: EnvironmentModuleNode,
	pages: ReadonlySet<EnvironmentModuleNode>,
): boolean {
	return isResumeSourceRequest(module.url) && !pages.has(module);
}

async function moduleAt(environment: DevEnvironment, url: string) {
	const id = url.startsWith(VITE_ID_PREFIX)
		? url.slice(VITE_ID_PREFIX.length).replace(VITE_NULL_BYTE, '\0')
		: url;
	await transformed(environment, id);
	return (
		environment.moduleGraph.getModuleById(id) ??
		(await environment.moduleGraph.getModuleByUrl(id).catch(() => undefined))
	);
}

async function virtualModule(environment: DevEnvironment, id: string) {
	const resolved = await environment.pluginContainer.resolveId(id);
	if (!resolved) return undefined;
	await transformed(environment, resolved.id);
	return environment.moduleGraph.getModuleById(resolved.id);
}

async function transformed(environment: DevEnvironment, url: string) {
	try {
		await environment.transformRequest(url);
	} catch {
		// A module that fails to compile reports itself when the page imports it.
	}
}

function withoutNullByte(id: string): string {
	return id.startsWith('\0') ? id.slice(1) : id;
}

// Spelled the way Vite's import analysis writes an import into served code: the browser keys modules by
// URL, so a preload under any other spelling would be fetched, then fetched again by the import.
function servedUrl(module: EnvironmentModuleNode, base: string): string {
	let url = module.url.startsWith('/')
		? module.url
		: VITE_ID_PREFIX + module.url.replace('\0', VITE_NULL_BYTE);
	if (module.lastHMRTimestamp > 0) url = withQueryFirst(url, `t=${module.lastHMRTimestamp}`);
	if (!isScriptUrl(module.url) && !isCSSRequest(module.url)) url = withQueryFirst(url, 'import');
	return joinURL(base, url);
}

function isScriptUrl(url: string): boolean {
	const path = url.split(/[?#]/, 1)[0]!;
	return KNOWN_SCRIPT_URL.test(path) || (!extname(path) && !path.endsWith('/'));
}

function withQueryFirst(url: string, query: string): string {
	const at = url.search(/[?#]/);
	if (at === -1) return `${url}?${query}`;
	const postfix = url.slice(at);
	return `${url.slice(0, at)}?${query}${postfix.startsWith('?') ? `&${postfix.slice(1)}` : postfix}`;
}
