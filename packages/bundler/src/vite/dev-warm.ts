import type { DevEnvironment, EnvironmentModuleNode, ViteDevServer } from 'vite';
import { getQuery, joinURL, parseURL } from 'ufo';
import { MARKLESS_DEV_WARM_PATH } from '@markless/web/fns/dev-warm';
import { CONTAINER_ATTRIBUTE, RESUME_MODULE_ATTRIBUTE } from '@markless/web/fns/container-region';

export const MARKLESS_DEV_WARM_CLIENT_ID = 'virtual:markless:dev-warm-client';

// Waits for the page to go idle, so first paint and the load event never wait on it.
export function createDevWarmClientAsset(): string {
	return `const RESUME_MODULE = ${JSON.stringify(RESUME_MODULE_ATTRIBUTE)};
const CONTAINER = ${JSON.stringify(CONTAINER_ATTRIBUTE)};
async function warmPage() {
  const { marklessWarmResumeModule } = await import('@markless/web/fns/dev-warm');
  for (const script of document.querySelectorAll('script[' + RESUME_MODULE + ']')) {
    const root = script.closest('[' + CONTAINER + ']');
    if (root) marklessWarmResumeModule(new URL(script.getAttribute(RESUME_MODULE), script.baseURI).href, root).catch(() => {});
  }
}
// A page in a background tab may never go idle, so it warms after a second anyway.
const whenIdle = () => globalThis.requestIdleCallback ? requestIdleCallback(warmPage, { timeout: 1000 }) : setTimeout(warmPage);
if (document.readyState === 'complete') whenIdle();
else addEventListener('load', whenIdle, { once: true });
`;
}

// Every module a runtime entry reaches in the dev module graph, lazily imported ones included: the dev
// counterpart of the build's preload plan, which follows dynamic edges the same way.
export function installDevWarm(server: ViteDevServer, clientEnvironment: string): void {
	const path = joinURL(server.config.base, MARKLESS_DEV_WARM_PATH);
	server.middlewares.use(async (request, response, next) => {
		if (parseURL(request.url ?? '').pathname !== path) return next();
		const environment = server.environments[clientEnvironment];
		const modules = environment
			? await reachableModules(environment, requestedEntries(request.url!))
			: [];
		response.setHeader('content-type', 'application/json');
		response.end(JSON.stringify(modules.map((module) => joinURL(server.config.base, module))));
	});
}

function requestedEntries(url: string): string[] {
	const entry = getQuery(url).entry;
	if (Array.isArray(entry)) return entry.map(String);
	return typeof entry === 'string' ? [entry] : [];
}

async function reachableModules(environment: DevEnvironment, entries: ReadonlyArray<string>) {
	const reached = new Set<string>();
	let wave = (await Promise.all(entries.map((entry) => loadedModule(environment, entry)))).filter(
		(module): module is EnvironmentModuleNode => module !== undefined,
	);
	while (wave.length > 0) {
		for (const module of wave) reached.add(module.url);
		await Promise.all(wave.map((module) => transformed(environment, module)));
		wave = [...new Set(wave.flatMap((module) => [...module.importedModules]))].filter(
			(module) => !reached.has(module.url),
		);
	}
	// A virtual module's node has no served path; the page imports it through its own loader.
	return [...reached].filter((url) => url.startsWith('/'));
}

// Only an entry the page has already imported: its graph node then carries the URL the browser asked for.
async function loadedModule(environment: DevEnvironment, specifier: string) {
	const resolved = await environment.pluginContainer.resolveId(specifier);
	return resolved ? environment.moduleGraph.getModuleById(resolved.id) : undefined;
}

async function transformed(environment: DevEnvironment, module: EnvironmentModuleNode) {
	try {
		await environment.transformRequest(module.url);
	} catch {
		// A module that fails to compile reports itself when the page imports it.
	}
}
