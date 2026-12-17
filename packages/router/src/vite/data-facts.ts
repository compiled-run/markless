import { readFileSync } from 'node:fs';
import { isBuiltin } from 'node:module';
import { dirname, isAbsolute, join, relative } from 'pathe';
import { createIdResolver, type Plugin } from 'vite';
import {
	analyzeModuleCallReach,
	builtinModuleReadKind,
	type ModuleCallReach,
} from '@markless/compiler';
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

/** A module the server loads at run time rather than from the build: a Node built-in, or an installed file and its code. */
export type RuntimeModule = { readonly builtin: string } | { readonly id: string; readonly code: string };

export type GraphView = {
	readonly imports: (id: string) => readonly string[] | undefined;
	readonly external: (id: string) => boolean;
	readonly transformed: (id: string) => string | null | undefined;
	readonly rendered: (id: string) => string | null | undefined;
	readonly reports: (id: string) => boolean;
	/** What an import the build leaves to run time loads, as the server resolves it; undefined when it cannot be found. */
	readonly runtimeModule: (specifier: string, importer: string) => RuntimeModule | undefined;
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
	if (rendered && reachesOutside(factsOf(id, rendered))) return 'outside';
	if (rendered) {
		const facts = authoredFacts(id, view);
		if (!facts || facts.unparsed) return 'outside';
		const path = id.replace(/[?#].*$/, '');
		// A component's kept values are made anew at each render; anywhere else a kept value may outlive the request.
		const component = path.endsWith('.tsrx');
		if (facts.changing.some((name) => !component || outlivesACall(facts, name))) return 'state';
	}
	return 'none';
}

const SOURCE_FILE = /\.(?:[cm]?[jt]sx?|tsrx)$/;

// What code reaches past the process, or cannot be followed.
function reachesOutside(facts: ModuleCallReach): boolean {
	if (facts.unparsed || facts.usesGlobalObject) return true;
	return facts.units.some(
		(unit) =>
			unit.unfollowable.some((site) => site.reason !== 'import-meta') ||
			unit.hostReads.some(
				(read) =>
					OUTSIDE_READS.has(read.kind) ||
					(read.kind === 'node' && !read.name.startsWith('process.env')),
			),
	);
}

const authoredByBuild = new WeakMap<GraphView, Map<string, ModuleCallReach | undefined>>();

// The module as the author wrote it: the compiled code also keeps the compiler's own per-render values.
function authoredFacts(id: string, view: GraphView): ModuleCallReach | undefined {
	let authoredByModule = authoredByBuild.get(view);
	if (!authoredByModule) authoredByBuild.set(view, (authoredByModule = new Map()));
	if (authoredByModule.has(id)) return authoredByModule.get(id);
	const path = id.replace(/[?#].*$/, '');
	const source =
		SOURCE_FILE.test(path) && isAbsolute(path) ? readSource(path) : view.transformed(id);
	const facts = source ? factsOf(path, source) : undefined;
	authoredByModule.set(id, facts);
	return facts;
}

const installedByFile = new Map<string, { readonly code: string; readonly facts: ModuleCallReach }>();

function installedFacts(module: { readonly id: string; readonly code: string }): ModuleCallReach {
	const known = installedByFile.get(module.id);
	if (known?.code === module.code) return known.facts;
	const facts = factsOf(module.id, module.code);
	installedByFile.set(module.id, { code: module.code, facts });
	return facts;
}

// An installed file runs as written, so its own code decides: no tree-shaking, no component values.
function installedKind(facts: ModuleCallReach): ModuleKind {
	if (reachesOutside(facts)) return 'outside';
	return facts.changing.length > 0 ? 'state' : 'none';
}

/**
 * Whether the importer only hands what it imports from `specifier` to `instanceof`: every use is such a test, and the
 * import is neither re-exported nor loaded dynamically.
 */
function onlyTestedImport(importer: ModuleCallReach, specifier: string): ReadonlySet<string> | undefined {
	const index = importer.imports.findIndex((entry) => entry.specifier === specifier);
	if (index < 0 || importer.imports[index]!.dynamic) return undefined;
	if (importer.imports.findIndex((entry, at) => at > index && entry.specifier === specifier) >= 0) return undefined;
	if (Object.values(importer.exports).some((target) => 'import' in target && target.import === index)) return undefined;
	if (importer.starExports.includes(index)) return undefined;
	const names = new Set<string>();
	for (const unit of importer.units)
		for (const use of unit.uses) {
			if (!('import' in use.target) || use.target.import !== index) continue;
			if (use.how !== 'escape' || !use.instanceOf || use.target.name === '*') return undefined;
			names.add(use.target.name);
		}
	return names.size > 0 ? names : undefined;
}

/**
 * Whether `instanceof` against the export `name` runs no code: it is a class extending a built-in error class (or
 * nothing), whose body holds only its constructor and methods under plain names, so it has no `Symbol.hasInstance`.
 */
function plainErrorClass(specifier: string, importer: string, name: string, view: GraphView, depth = 0): boolean {
	if (depth > 16) return false;
	const module = view.runtimeModule(specifier, importer);
	if (!module || 'builtin' in module) return false;
	const facts = installedFacts(module);
	const target = facts.exports[name];
	if (!target) return false;
	if ('import' in target) {
		const next = facts.imports[target.import]?.specifier;
		return next !== undefined && target.name !== '*' && plainErrorClass(next, module.id, target.name, view, depth + 1);
	}
	const owner = facts.units[target.unit];
	if (owner?.kind !== 'class' || owner.superClass || owner.unfollowable.length > 0) return false;
	const initialised = facts.units.some((unit) =>
		unit.uses.some((use) => 'unit' in use.target && use.target.unit === target.unit && use.how === 'member'),
	);
	if (initialised) return false;
	const accounted = new Set<number>([target.unit]);
	for (const use of owner.uses) if ('unit' in use.target && use.how === 'call') accounted.add(use.target.unit);
	for (const member of facts.members) accounted.add(member.unit);
	return facts.units.every(
		(unit, index) => accounted.has(index) || unit.offset <= owner.offset || unit.offset >= owner.end,
	);
}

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
		const seenInstalled = new Set<string>();
		const pending = [...starts];
		const installed: Array<{ readonly id: string; readonly code: string }> = [];
		// An import the build leaves to run time, from the module that names it; false when it reaches past the process.
		const followRuntime = (specifier: string, importer: string, importerFacts: ModuleCallReach | undefined) => {
			const tested = importerFacts && onlyTestedImport(importerFacts, specifier);
			if (tested && [...tested].every((name) => plainErrorClass(specifier, importer, name, view))) {
				// Only the class's identity is read; whatever its package does at load stays in that package.
				names.add(IN_PROCESS_STATE);
				return true;
			}
			const module = view.runtimeModule(specifier, importer);
			if (!module) return false;
			if ('builtin' in module) return builtinModuleReadKind(module.builtin) !== undefined;
			installed.push(module);
			return true;
		};
		while (pending.length > 0 || installed.length > 0) {
			const file = installed.pop();
			if (file) {
				if (seenInstalled.has(file.id)) continue;
				seenInstalled.add(file.id);
				const facts = installedFacts(file);
				const kind = installedKind(facts);
				if (kind === 'outside') return undefined;
				if (kind === 'state') names.add(IN_PROCESS_STATE);
				for (const { specifier } of facts.imports)
					if (!followRuntime(specifier, file.id, facts)) return undefined;
				continue;
			}
			const id = pending.pop()!;
			if (seen.has(id)) continue;
			seen.add(id);
			const kind = kindOf(id);
			if (kind === 'outside') return undefined;
			if (kind === 'reports' || kind === 'framework') continue;
			if (kind === 'state') names.add(IN_PROCESS_STATE);
			const imports = view.imports(id);
			if (!imports) return undefined;
			for (const imported of imports) {
				if (!view.external(imported) || view.reports(imported)) pending.push(imported);
				else if (!followRuntime(imported, id, authoredFacts(id, view))) return undefined;
			}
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
					runtimeModule: (specifier, importer) => {
						if (isBuiltin(specifier)) return { builtin: specifier };
						const key = `${importer}\0${specifier}`;
						if (installed.has(key)) return installed.get(key) ?? undefined;
						unresolved.set(key, { specifier, importer });
						return undefined;
					},
				};
				// The run-time imports the facts asked about, resolved as the server will load them; judged again until none is new.
				// Node's own choice for an import from ES modules: its conditions, `main` and no `module` field, nothing left out.
				const resolveRuntime = createIdResolver(this.environment.config, {
					conditions: ['node', 'import', 'module-sync'],
					mainFields: [],
					external: [],
					noExternal: true,
				});
				const installed = new Map<string, RuntimeModule | null>();
				const unresolved = new Map<string, { readonly specifier: string; readonly importer: string }>();
				const settle = async () => {
					await Promise.all(
						[...unresolved].map(async ([key, { specifier, importer }]) => {
							const file = await resolveRuntime(this.environment, specifier, importer).catch(() => undefined);
							const code = file && isAbsolute(file) && !/[?#]/.test(file) ? readSource(file) : undefined;
							installed.set(key, file && code !== undefined ? { id: file, code } : null);
						}),
					);
					unresolved.clear();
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
				let facts = entryFacts({ pages, writes, middleware }, view);
				while (unresolved.size > 0) {
					await settle();
					facts = entryFacts({ pages, writes, middleware }, view);
				}
				const filled = JSON.stringify(JSON.stringify(facts));
				target.code = target.code.replace(
					JSON.stringify(DATA_FACTS_PLACEHOLDER),
					() => filled,
				);
			},
		},
	};
}
