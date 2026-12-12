import type { DevEnvironment, EnvironmentModuleNode, ViteDevServer } from 'vite';
import { parse } from 'yuku';
import { joinURL, parsePath, parseURL, withoutBase } from 'ufo';
import {
	MARKLESS_DEV_PRELOAD_EVENT,
	MARKLESS_DEV_PRELOAD_PATH,
	PLAN_PENDING,
} from '@markless/web/fns/dev-preload';
import {
	computeInteractionClosures,
	type InteractionClosureModule,
	type InteractionConsumer,
	type InteractionDemandSource,
	type UnreachableChildren,
} from '../build/interaction-closures.ts';
import { interactionModuleOrigin } from '../build/native-packing.ts';
import { isReExportDoor } from '../build/undemanded-runtime.ts';
import { symbolVirtualModuleSourceFile } from '../source-module.ts';
import {
	isResumeSourceRequest,
	normalizeVirtualId,
	resolverVirtualModuleSourceFile,
	unwrapViteId,
} from '../virtual-ids.ts';

export const MARKLESS_DEV_PRELOAD_CLIENT_ID = 'virtual:markless:dev-preload-client';

// Transforms the plan runs at once, and only once the page's requests have been quiet for a while:
// a first event's imports come one after another, with gaps between them.
const TRANSFORMS_IN_FLIGHT = 2;
const PAGE_QUIET_MS = 300;
// A page asks for its plan every 250 ms while it wants it; planning pauses once it has stopped asking.
const STOPPED_ASKING_MS = 1000;

export type DevPreloadFacts = {
	readonly root: () => string;
	readonly pageForUrl: () => ((url: string) => string | undefined) | undefined;
	// The URLs a resolver imports through its table at runtime, as the dev server serves the table.
	readonly resolverTableUrls: (resolverId: string) => readonly string[];
	readonly demandSources: () => Iterable<InteractionDemandSource>;
	readonly unreachableChildren: UnreachableChildren;
};

type ServedModule = {
	readonly id: string;
	// The URL the page's own import asks for.
	readonly url: string;
	readonly imports: readonly string[];
	readonly dynamicImports: readonly string[];
	readonly reExportsOnly: boolean;
};

type ServedGraph = {
	readonly byUrl: Map<string, ServedModule>;
	readonly byId: Map<string, ServedModule>;
	// Importers may spell one module differently (an edited module's literal imports carry a timestamp); the
	// browser keys modules by URL, so each spelling is its own preload.
	readonly spellings: Map<string, Set<string>>;
};

type PlanInput = {
	readonly facts: DevPreloadFacts;
	readonly base: string;
	// URLs are spelled as the page asks for them, base included.
	readonly entry: string;
	readonly route: string;
	// Resolves while the page still asks for this plan.
	readonly wanted: () => Promise<void>;
	readonly importsOf: (code: string, url: string) => CodeImports;
	readonly pageQuiet: () => Promise<void>;
};

export function createDevPreloadClientAsset(): string {
	return `import { preloadPageWhenIdle, rewarmPage } from '@markless/web/fns/dev-preload';
preloadPageWhenIdle(import.meta.hot);
import.meta.hot?.on('vite:afterUpdate', rewarmPage);
`;
}

// Answers a page with the modules its production build would preload for it, as the URLs its own imports ask for.
export function installDevPreloadPlan(
	server: ViteDevServer,
	clientEnvironment: string,
	facts: DevPreloadFacts,
): void {
	const path = joinURL(server.config.base, MARKLESS_DEV_PRELOAD_PATH);
	const importsOf = codeImportsReader();
	const pageQuiet = pageModulesSettled(server);
	// A plan holds until a file changes; Vite re-serves only the modules an edit changed, so a new plan reads only those.
	const plans = new Map<string, PlanJob>();
	server.watcher?.on('all', () => plans.clear());
	// The plan for a page, or undefined while it is still being worked out; asking keeps it wanted.
	const planFor = (entry: string | null, page: string | null): readonly string[] | undefined => {
		const environment = server.environments[clientEnvironment];
		const route = facts.pageForUrl()?.(page ?? '');
		const key = `${route}\0${entry}`;
		const job =
			plans.get(key) ??
			startPlan(plans, key, (asking) =>
				environment && route && entry
					? pagePreloadUrls(environment, {
							facts,
							base: server.config.base,
							entry: pathAndQuery(entry),
							route: joinURL(facts.root(), route),
							wanted: asking.wanted,
							importsOf,
							pageQuiet,
						}).catch((error: unknown) => {
							server.config.logger.warn(`markless: no idle preloads for ${route}: ${error}`);
							return [];
						})
					: Promise.resolve([]),
			);
		if (job.state === 'planned') return job.urls;
		job.asking.ask();
		return undefined;
	};
	// A page with the hot channel asks over it: a message has no request a reload could cut off.
	server.environments[clientEnvironment]?.hot?.on?.(
		MARKLESS_DEV_PRELOAD_EVENT,
		(asked: { entry?: unknown; page?: unknown } | undefined, client) => {
			const page = typeof asked?.page === 'string' ? asked.page : null;
			const urls = planFor(typeof asked?.entry === 'string' ? asked.entry : null, page);
			if (urls) client.send(MARKLESS_DEV_PRELOAD_EVENT, { page, urls });
		},
	);
	server.middlewares.use((request, response, next) => {
		const url = parseURL(request.url ?? '');
		if (url.pathname !== path) return next();
		const query = new URLSearchParams(url.search);
		const urls = planFor(query.get('entry'), query.get('page'));
		if (!urls) {
			response.statusCode = PLAN_PENDING;
			response.end();
			return;
		}
		response.setHeader('content-type', 'application/json');
		response.end(JSON.stringify(urls));
	});
}

// Plans in the background; the job's answer replaces it unless a file changed since it began.
function startPlan(
	plans: Map<string, PlanJob>,
	key: string,
	plan: (asking: Asking) => Promise<readonly string[]>,
): PlanJob {
	const job: PlanJob = { state: 'planning', asking: askedFor() };
	plans.set(key, job);
	void plan(job.asking).then((urls) => {
		if (plans.get(key) === job) plans.set(key, { state: 'planned', urls });
	});
	return job;
}

type PlanJob =
	| { readonly state: 'planning'; readonly asking: Asking }
	| { readonly state: 'planned'; readonly urls: readonly string[] };

type Asking = { readonly ask: () => void; readonly wanted: () => Promise<void> };

// Whether a page still asks for its plan: a page that took its first input, or went away, stops asking.
function askedFor(): Asking {
	let lastAsked = Date.now();
	const resumes: Array<() => void> = [];
	return {
		ask() {
			lastAsked = Date.now();
			for (const resume of resumes.splice(0)) resume();
		},
		wanted: () =>
			Date.now() - lastAsked < STOPPED_ASKING_MS
				? Promise.resolve()
				: new Promise<void>((resume) => resumes.push(resume)),
	};
}

// Resolves once no script request has started or ended for PAGE_QUIET_MS: the plan steps aside while the page loads
// its own modules, and never waits on its images, models or data.
function pageModulesSettled(server: ViteDevServer): () => Promise<void> {
	let lastActive = 0;
	let recheck: ReturnType<typeof setTimeout> | undefined;
	const settled: Array<() => void> = [];
	const release = () => {
		if (!settled.length) return;
		const quietIn = lastActive + PAGE_QUIET_MS - Date.now();
		clearTimeout(recheck);
		if (quietIn > 0) {
			recheck = setTimeout(release, quietIn);
			return;
		}
		for (const resume of settled.splice(0)) resume();
	};
	const active = () => {
		lastActive = Date.now();
		release();
	};
	server.middlewares.use((request, response, next) => {
		if (request.headers['sec-fetch-dest'] === 'script') {
			active();
			response.once('close', active);
		}
		next();
	});
	return () =>
		new Promise((resume) => {
			settled.push(resume);
			release();
		});
}

async function pagePreloadUrls(environment: DevEnvironment, input: PlanInput): Promise<string[]> {
	const graph: ServedGraph = { byUrl: new Map(), byId: new Map(), spellings: new Map() };
	const read = async (url: string) => {
		await input.wanted();
		await input.pageQuiet();
		return servedModule(environment, url, input);
	};
	const entry = await reachFrom([input.entry], graph, read);
	const resumeUrl = routeResumeUrl(entry, input);
	if (!resumeUrl) return [];
	const reach = await reachFrom([resumeUrl], graph, read, {
		dynamic: true,
		stopAt: (module) => isOtherRoute(module, input.route),
	});
	if (!reach.some((module) => isSymbolModule(module.id))) return [];
	const modules = interactionModules(graph, input.facts.root());
	const planned = computeInteractionClosures({
		root: input.facts.root(),
		modules,
		routes: pageRoutes(modules, reach, input.route),
		demand: input.facts.demandSources(),
		landingArmsServed: true,
		unreachableChildren: input.facts.unreachableChildren,
	}).find((closures) => closures.route === input.route);
	if (!planned || planned.fallback) return [];
	const startup = [...entry, ...staticClosure(graph.byUrl.get(resumeUrl)!, graph)];
	return preloadOrder(startup, planned.consumers, graph);
}

// The runtime every first event runs leads, each handler's own module follows, then what the handlers import;
// within each, modules go in the order a first event's imports reach them.
function preloadOrder(
	startup: readonly ServedModule[],
	consumers: readonly InteractionConsumer[],
	graph: ServedGraph,
): string[] {
	const reachedAt = new Map([...graph.byId.keys()].map((id, index) => [id, index]));
	const inReachOrder = (ids: Iterable<string>) =>
		[...ids].sort((a, b) => (reachedAt.get(a) ?? 0) - (reachedAt.get(b) ?? 0));
	const modulesOf = (kind: InteractionConsumer['kind']) =>
		inReachOrder(
			new Set(consumers.filter((consumer) => consumer.kind === kind).flatMap((c) => c.modules)),
		);
	const actions = modulesOf('action');
	const ids = new Set([
		...startup.map((module) => module.id),
		...modulesOf('boot'),
		...actions.filter(isSymbolModule),
		...actions,
		...modulesOf('reveal'),
	]);
	return [...ids].flatMap((id) => [...(graph.spellings.get(id) ?? [])]);
}

// The page's route resumes through one import of the resume table: the one its own file serves.
function routeResumeUrl(entry: readonly ServedModule[], input: PlanInput): string | undefined {
	for (const module of entry)
		for (const url of module.dynamicImports)
			if (joinURL(input.facts.root(), withoutBase(parsePath(url).pathname, input.base)) === input.route)
				return url;
	return undefined;
}

// This page's route, and each other page the reach touched, so no walk crosses into another page.
function pageRoutes(
	modules: ReadonlyMap<string, InteractionClosureModule>,
	reach: readonly ServedModule[],
	route: string,
): Map<string, string[]> {
	const routes = new Map([[route, [...modules.keys()].filter((id) => modules.get(id)!.source === route)]]);
	for (const module of reach)
		if (isOtherRoute(module, route)) routes.set(module.id.split('?')[0]!, [module.id]);
	return routes;
}

function isOtherRoute(module: ServedModule, route: string): boolean {
	return isResumeSourceRequest(module.id) && module.id.split('?')[0] !== route;
}

function isSymbolModule(id: string): boolean {
	return symbolVirtualModuleSourceFile(normalizeVirtualId(id)) !== null;
}

// The planner's view of the served graph: each module by id, its imports split as the code writes them.
function interactionModules(
	graph: ServedGraph,
	root: string,
): Map<string, InteractionClosureModule> {
	const idsOf = (urls: readonly string[]) => urls.flatMap((url) => graph.byUrl.get(url)?.id ?? []);
	const modules = new Map<string, InteractionClosureModule>();
	for (const [id, module] of graph.byId) {
		const { source, owner, reachedFrom } = interactionModuleOrigin(id, root);
		modules.set(id, {
			dependencies: idsOf(module.imports),
			dynamicDependencies: idsOf(module.dynamicImports),
			...(source ? { source } : {}),
			...(owner ? { owner } : {}),
			...(reachedFrom ? { reachedFrom } : {}),
			reExportsOnly: module.reExportsOnly,
		});
	}
	return modules;
}

type Read = (url: string) => Promise<ServedModule | undefined>;

// Breadth first, so the order follows the waterfall a first event walks.
async function reachFrom(
	urls: readonly string[],
	graph: ServedGraph,
	read: Read,
	options: { readonly dynamic?: boolean; readonly stopAt?: (module: ServedModule) => boolean } = {},
): Promise<ServedModule[]> {
	const reached = new Map<string, ServedModule>();
	const asked = new Set<string>();
	let wave = [...urls];
	while (wave.length) {
		for (const url of wave) asked.add(url);
		const next = new Set<string>();
		for (const module of await inTurns(wave, (url) => knownOrRead(url, graph, read))) {
			if (!module || reached.has(module.id)) continue;
			reached.set(module.id, module);
			if (options.stopAt?.(module)) continue;
			for (const url of options.dynamic
				? [...module.imports, ...module.dynamicImports]
				: module.imports)
				if (!asked.has(url)) next.add(url);
		}
		wave = [...next];
	}
	return [...reached.values()];
}

async function knownOrRead(url: string, graph: ServedGraph, read: Read) {
	const known = graph.byUrl.get(url);
	if (known) return known;
	const module = await read(url);
	if (!module) return undefined;
	const first = graph.byId.get(module.id) ?? module;
	graph.byId.set(first.id, first);
	graph.byUrl.set(url, first);
	const spellings = graph.spellings.get(first.id) ?? new Set();
	graph.spellings.set(first.id, spellings.add(url));
	return first;
}

async function inTurns<T>(
	items: readonly string[],
	run: (item: string) => Promise<T>,
): Promise<T[]> {
	const results: T[] = [];
	let next = 0;
	const worker = async () => {
		while (next < items.length) {
			const index = next++;
			results[index] = await run(items[index]!);
		}
	};
	await Promise.all(Array.from({ length: TRANSFORMS_IN_FLIGHT }, worker));
	return results;
}

// A module as the dev server serves it, and the URLs its code imports.
async function servedModule(
	environment: DevEnvironment,
	url: string,
	input: PlanInput,
): Promise<ServedModule | undefined> {
	const { facts, base } = input;
	const node = await transformed(environment, transformRequestUrl(url, base));
	const code = node?.transformResult?.code;
	if (!node?.id || code === undefined) return undefined;
	const imports = input.importsOf(code, url);
	const resolverId = normalizeVirtualId(node.id);
	const resolverSymbols = resolverVirtualModuleSourceFile(resolverId)
		? facts.resolverTableUrls(resolverId).map(computedImportUrl)
		: [];
	return {
		id: node.id,
		url,
		imports: imports.static,
		dynamicImports: [...imports.dynamic, ...resolverSymbols],
		reExportsOnly: isReExportDoor({
			id: node.id,
			code,
			exports: imports.exports,
			importedIds: imports.static,
			dynamicallyImportedIds: imports.dynamic,
		}),
	};
}

async function transformed(
	environment: DevEnvironment,
	url: string,
): Promise<EnvironmentModuleNode | undefined> {
	try {
		await environment.transformRequest(url);
		return await environment.moduleGraph.getModuleByUrl(url);
	} catch {
		// A module that fails to compile reports itself when the page imports it.
		return undefined;
	}
}

type CodeImports = {
	readonly code: string;
	readonly static: readonly string[];
	readonly dynamic: readonly string[];
	readonly exports: readonly string[];
};

// Served code changes only with an edit, so each version is read once.
function codeImportsReader(): (code: string, url: string) => CodeImports {
	const readByUrl = new Map<string, CodeImports>();
	return (code, url) => {
		const known = readByUrl.get(url);
		if (known?.code === code) return known;
		const read = readImports(code, url);
		readByUrl.set(url, read);
		return read;
	};
}

// The served code's own import records: what the browser fetches when it runs the module.
function readImports(code: string, url: string): CodeImports {
	const file = parse(code, { lang: 'js', sourceType: 'module', analyze: true });
	const local = (specifier: string | null) =>
		specifier && (specifier.startsWith('/') || specifier.startsWith('.'))
			? [resolvedUrl(specifier, url)]
			: [];
	return {
		code,
		static: [
			...file.imports.filter((record) => record.kind !== 'dynamic' && !record.typeOnly),
			...file.exports.filter((record) => !record.typeOnly),
		].flatMap((record) => local(record.specifier)),
		dynamic: file.imports
			.filter((record) => record.kind === 'dynamic')
			.flatMap((record) => local(record.specifier)),
		exports: file.exports.map((record) => (record.kind === 'star' ? '*' : (record.name ?? ''))),
	};
}

function resolvedUrl(specifier: string, importer: string): string {
	if (specifier.startsWith('/')) return specifier;
	const resolved = new URL(specifier, new URL(importer, 'http://markless.local'));
	return resolved.pathname + resolved.search;
}

// Vite's client puts `import` first in the query of a URL a module imports by value at runtime.
function computedImportUrl(url: string): string {
	const { pathname, search } = parsePath(url);
	return `${pathname}?import${search ? `&${search.slice(1)}` : ''}`;
}

// What Vite's transform middleware asks for when the page requests a URL: no base, no `import` query, ids unwrapped.
function transformRequestUrl(url: string, base: string): string {
	const { pathname, search } = parsePath(withoutBase(url, base));
	const query = search
		.slice(1)
		.split('&')
		.filter((part) => part && part !== 'import' && part !== 'import=')
		.join('&');
	return unwrapViteId(pathname) + (query ? `?${query}` : '');
}

function pathAndQuery(href: string): string {
	const { pathname, search } = parseURL(href);
	return pathname + search;
}

function staticClosure(start: ServedModule | undefined, graph: ServedGraph): ServedModule[] {
	const closure = new Map<string, ServedModule>();
	const pending = start ? [start] : [];
	while (pending.length) {
		const module = pending.shift()!;
		if (closure.has(module.id)) continue;
		closure.set(module.id, module);
		pending.push(...module.imports.flatMap((url) => graph.byUrl.get(url) ?? []));
	}
	return [...closure.values()];
}
