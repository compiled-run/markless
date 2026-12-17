import { readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative } from 'pathe';
import type { Plugin } from 'vite';
import { analyzeModuleCallReach, type ModuleCallReach } from '@markless/compiler';
import { isPageModuleFile, normalizeRouteFileId } from '../route-manifest.ts';
import type { DataFacts } from '../data-names.ts';
import {
	appTaskFiles,
	pageServerHandlerFiles,
	type PageServerHandlersState,
} from './nitro-page-server-handlers.ts';
import { DATA_FACTS_ID } from './request-file-exports.ts';

export { DATA_FACTS_ID };
const RESOLVED_DATA_FACTS_ID = `\0${DATA_FACTS_ID}`;
const DATA_FACTS_PLACEHOLDER = '__MARKLESS_ROUTER_DATA_FACTS__';

/**
 * What a build plugin that owns data modules tells the router, on its `api.marklessData`: that every call into the module
 * `id` reports what it reads and writes through `globalThis[Symbol.for('markless.data')]`. The router then does not look
 * inside the module or follow its imports.
 */
export type DataModulesApi = { readonly reports: (id: string) => boolean };

// Host reads that reach data outside the process, or code the analysis cannot follow into.
const OUTSIDE_READS = new Set(['network', 'worker', 'code']);

type ModuleKind = 'reports' | 'framework' | 'outside' | 'state' | 'none';

export type GraphView = {
	readonly imports: (id: string) => readonly string[] | undefined;
	readonly external: (id: string) => boolean;
	readonly transformed: (id: string) => string | null | undefined;
	readonly rendered: (id: string) => string | null | undefined;
	readonly reports: (id: string) => boolean;
};

/** The module source as served by the virtual id: the facts, filled in once the server build's graph is known. */
export function dataFactsModuleSource(): string {
	return [
		`const json = globalThis.__marklessRouterDataFactsJson ?? ${JSON.stringify(DATA_FACTS_PLACEHOLDER)};`,
		`export const dataFacts = json === ${JSON.stringify(DATA_FACTS_PLACEHOLDER)} ? undefined : JSON.parse(json);`,
	].join('\n');
}

const packageNames = new Map<string, string | undefined>();

// The name of the package a file belongs to, read from its nearest package.json.
function packageOf(file: string): string | undefined {
	let dir = dirname(file);
	const seen: string[] = [];
	let name: string | undefined;
	for (;;) {
		if (packageNames.has(dir)) {
			name = packageNames.get(dir);
			break;
		}
		seen.push(dir);
		try {
			name = (
				JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { name?: string }
			).name;
			if (name) break;
		} catch {}
		const parent = dirname(dir);
		if (parent === dir) break;
		dir = parent;
	}
	for (const at of seen) packageNames.set(at, name);
	return name;
}

function factsOf(id: string, code: string): ModuleCallReach {
	return analyzeModuleCallReach({ filename: id.replace(/[?#].*$/, ''), source: code });
}

/**
 * One module, judged alone. `outside`: the code the build ships reaches past the process (the network, a worker, code
 * from text, a host global of Node other than its environment, the global object shared with modules it never imports),
 * or does something the analysis cannot follow. `state`: a module value can change after the module loads, so it is data
 * every reader of the module shares.
 */
export function moduleKind(id: string, view: GraphView): ModuleKind {
	if (view.reports(id)) return 'reports';
	if (view.external(id)) return 'outside';
	if (isAbsolute(id) && packageOf(id)?.startsWith('@markless/')) return 'framework';
	if (id.startsWith('\0virtual:markless-router/') || id.startsWith('\0markless-router:'))
		return 'framework';
	// What the compiler splits out of an app module is judged in that module's own source; its imports are still followed.
	if (id.startsWith('\0virtual:markless:')) return 'none';
	const rendered = view.rendered(id);
	if (rendered) {
		const shipped = factsOf(id, rendered);
		if (shipped.unparsed || shipped.usesGlobalObject) return 'outside';
		for (const unit of shipped.units) {
			if (unit.unfollowable.some((site) => site.reason !== 'import-meta')) return 'outside';
			for (const read of unit.hostReads)
				if (
					OUTSIDE_READS.has(read.kind) ||
					(read.kind === 'node' && !read.name.startsWith('process.env'))
				)
					return 'outside';
		}
	}
	// Module state as the author wrote it: the compiled code also keeps the compiler's own per-render values.
	const path = id.replace(/[?#].*$/, '');
	const source =
		SOURCE_FILE.test(path) && isAbsolute(path) ? readSource(path) : view.transformed(id);
	if (rendered) {
		if (!source) return 'outside';
		const facts = factsOf(path, source);
		if (facts.unparsed) return 'outside';
		// A component's kept values are made anew at each render; anywhere else a kept value may outlive the request.
		const component = path.endsWith('.tsrx');
		if (facts.changing.some((name) => !component || outlivesACall(facts, name))) return 'state';
	}
	return 'none';
}

const SOURCE_FILE = /\.(?:[cm]?[jt]sx?|tsrx)$/;

/**
 * Whether a changing value lives as long as the module: a module variable, or a value a function keeps between calls
 * (`name@offset`) whose function the module's own top-level code runs. One a component or handler keeps is made anew
 * on each call, so no request sees another's.
 */
function outlivesACall(facts: ModuleCallReach, name: string): boolean {
	const at = name.lastIndexOf('@');
	if (at < 0) return true;
	const offset = Number(name.slice(at + 1));
	let declaring = -1;
	facts.units.forEach((unit, index) => {
		if (
			index > 0 &&
			unit.offset <= offset &&
			offset < unit.end &&
			(declaring < 0 || unit.offset >= facts.units[declaring]!.offset)
		)
			declaring = index;
	});
	if (declaring < 0) return true;
	const ranAtLoad = new Set<number>([0]);
	const pending = [0];
	while (pending.length > 0) {
		for (const use of facts.units[pending.pop()!]!.uses)
			if (
				'unit' in use.target &&
				(use.how === 'call' || use.how === 'construct') &&
				!ranAtLoad.has(use.target.unit)
			) {
				ranAtLoad.add(use.target.unit);
				pending.push(use.target.unit);
			}
	}
	return ranAtLoad.has(declaring);
}

function readSource(file: string): string | undefined {
	try {
		return readFileSync(file, 'utf8');
	} catch {
		return undefined;
	}
}

// One name for all in-process state: a module may keep objects another module's state hands it, so a write through one
// can change what a page reads through the other, and no fact tells the two apart yet.
const IN_PROCESS_STATE = 'state';

/**
 * Per entry file, the names of the in-process state it can reach, or nothing when it reaches a module that is neither
 * framework code, data that reports itself, nor code that keeps to the process. Middleware runs before every page and
 * api route, so what it reaches counts for each of them.
 */
export function entryFacts(
	entries: {
		readonly pages: ReadonlyMap<string, string>;
		readonly writes: ReadonlyMap<string, string>;
		readonly middleware: readonly string[];
	},
	view: GraphView,
): DataFacts {
	const kinds = new Map<string, ModuleKind>();
	const kindOf = (id: string) => {
		let kind = kinds.get(id);
		if (!kind) kinds.set(id, (kind = moduleKind(id, view)));
		return kind;
	};
	const reach = (starts: readonly string[]): string[] | undefined => {
		const names = new Set<string>();
		const seen = new Set<string>();
		const pending = [...starts];
		while (pending.length > 0) {
			const id = pending.pop()!;
			if (seen.has(id)) continue;
			seen.add(id);
			const kind = kindOf(id);
			if (kind === 'outside') return undefined;
			if (kind === 'reports' || kind === 'framework') continue;
			if (kind === 'state') names.add(IN_PROCESS_STATE);
			const imports = view.imports(id);
			if (!imports) return undefined;
			pending.push(...imports);
		}
		return [...names].sort();
	};
	const listed = (from: ReadonlyMap<string, string>) => {
		const facts: Record<string, readonly string[]> = {};
		for (const [file, id] of from) {
			const names = reach([id, ...entries.middleware]);
			if (names) facts[file] = names;
		}
		return facts;
	};
	return { pages: listed(entries.pages), writes: listed(entries.writes) };
}

/** The host module that hands any code the request being answered, whoever calls it. */
const REQUEST_CONTEXT_SPECIFIER = 'nitro/context';

/** The pages whose server code, followed through every import, reaches one of `targets` or a module it cannot see. */
export function pagesReaching(
	pages: ReadonlyMap<string, string>,
	targets: ReadonlySet<string>,
	imports: GraphView['imports'],
): string[] {
	const reaching: string[] = [];
	for (const [file, id] of pages) {
		const seen = new Set<string>();
		const pending = [id];
		while (pending.length > 0) {
			const next = pending.pop()!;
			if (seen.has(next)) continue;
			seen.add(next);
			const from = imports(next);
			// A module the build has no record of could be anything, so it counts as reaching.
			if (targets.has(next) || !from) {
				reaching.push(file);
				break;
			}
			pending.push(...from);
		}
	}
	return reaching.sort();
}

/**
 * Serves the data facts module and fills it in after the server build: which pages, api routes and tasks are fully
 * described.
 */
export function dataFactsPlugin(handlers: PageServerHandlersState): Plugin {
	let root = '';
	return {
		name: 'markless-router:data-facts',
		sharedDuringBuild: true,
		configResolved(config) {
			root = config.root;
		},
		resolveId(source) {
			return source === DATA_FACTS_ID ? RESOLVED_DATA_FACTS_ID : null;
		},
		load(id) {
			return id === RESOLVED_DATA_FACTS_ID ? dataFactsModuleSource() : null;
		},
		generateBundle: {
			order: 'post',
			async handler(_options, bundle) {
				if (this.environment?.name !== 'ssr') return;
				const chunks = Object.values(bundle).filter((output) => output.type === 'chunk');
				const target = chunks.find((chunk) =>
					chunk.code.includes(JSON.stringify(DATA_FACTS_PLACEHOLDER)),
				);
				if (!target) return;
				const rendered = new Map<string, string | null>();
				for (const chunk of chunks)
					for (const [id, module] of Object.entries(chunk.modules))
						rendered.set(id, module.code);
				const plugins = this.environment.config.plugins as ReadonlyArray<{
					readonly api?: { readonly marklessData?: DataModulesApi };
				}>;
				const reporters = plugins.flatMap((plugin) =>
					plugin.api?.marklessData ? [plugin.api.marklessData] : [],
				);
				const view: GraphView = {
					imports: (id) => {
						const info = this.getModuleInfo(id);
						return info
							? [...info.importedIds, ...info.dynamicallyImportedIds]
							: undefined;
					},
					// The build holds no code for a module it leaves to be imported at run time.
					external: (id) => (this.getModuleInfo(id)?.code ?? null) === null,
					transformed: (id) => this.getModuleInfo(id)?.code,
					rendered: (id) => rendered.get(id),
					reports: (id) => reporters.some((reporter) => reporter.reports(id)),
				};
				const pages = new Map<string, string>();
				for (const id of rendered.keys()) {
					if (id.startsWith('\0')) continue;
					const file = normalizeRouteFileId(relative(root, id.replace(/[?#].*$/, '')));
					if (isPageModuleFile(file)) pages.set(file, id);
				}
				// The middleware the page server runs before each page and write; the router's own generated handlers are framework code.
				const generated = join(
					handlers.nitro?.options?.buildDir ?? root,
					'markless-router',
				);
				const served = new Set(pageServerHandlerFiles(handlers.nitro));
				const middleware = [
					...Object.values(handlers.nitro?.routing.routedMiddleware.routes ?? {}).map(
						(route) => route.data.handler,
					),
					...(handlers.nitro?.routing.globalMiddleware.map(
						(handler) => handler.handler,
					) ?? []),
				].filter((file) => served.has(file) && relative(generated, file).startsWith('..'));
				// Keyed as the handler modules name themselves (nitro-page-server-handlers.ts).
				const handlerRoot = handlers.nitro?.options?.rootDir ?? root;
				const writes = new Map<string, string>();
				for (const file of [...served, ...appTaskFiles(handlers.nitro)])
					if (!middleware.includes(file)) writes.set(relative(handlerRoot, file), file);
				// The request context as the build resolved it: bundled, by its file; left to run time, by its name.
				const contexts = new Set([REQUEST_CONTEXT_SPECIFIER]);
				for (const id of pages.values()) {
					const resolved = await this.resolve(REQUEST_CONTEXT_SPECIFIER, id);
					if (resolved) contexts.add(resolved.id);
					break;
				}
				const filled = JSON.stringify(
					JSON.stringify({
						...entryFacts({ pages, writes, middleware }, view),
						requestContext: pagesReaching(pages, contexts, view.imports),
					}),
				);
				target.code = target.code.replace(
					JSON.stringify(DATA_FACTS_PLACEHOLDER),
					() => filled,
				);
			},
		},
	};
}
