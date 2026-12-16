// Which code reaches each of the app's own source files: the browser (through which page and which handler or computed), API routes, or the server render.
import type { PlannedSymbol } from '@markless/compiler';

export const SOURCE_REACH_VERSION = 1;

export type BrowserReach = {
	/** The page files whose browser code reaches this file. */
	readonly pages: readonly string[];
	/** The handlers, computeds and other compiled pieces whose browser code imports this file, as `file: label`. */
	readonly via?: readonly string[];
	/** The shortest import chain from a page, page first, each step a file and the piece it enters through. */
	readonly chain: readonly string[];
};

export type SourceReachEntry = {
	readonly browser?: BrowserReach;
	/** The API route files whose server code reaches this file. */
	readonly api?: readonly string[];
	/** The page and document files whose server render reaches this file. */
	readonly render?: readonly string[];
	/** On the server this file imports, directly or not, a module only a server can load, such as a Node built-in. */
	readonly needsServer?: true;
};

export type SourceReach = {
	readonly version: typeof SOURCE_REACH_VERSION;
	/** Keyed by the file's path relative to the app root. */
	readonly modules: Readonly<Record<string, SourceReachEntry>>;
};

/** One bundled module's place in the app: the source file it belongs to, and whether it carries that file's code or only glue keyed by it. */
export type AppModule = { readonly file: string; readonly carriesCode: boolean };

export type ReachGraph = {
	readonly ids: Iterable<string>;
	imports(id: string): readonly string[];
	isEntry(id: string): boolean;
	/** The app source file a module belongs to; `undefined` for framework, package and router modules. */
	appModule(id: string): AppModule | undefined;
	/** Whether the module's code is in the emitted output. */
	isEmitted(id: string): boolean;
	/** The compiled piece a generated module holds, such as `click handler`. */
	label(id: string): string | undefined;
	/** A module only a server can load, such as a Node built-in: what the browser build already refuses. */
	needsServer?(id: string): boolean;
};

type FileReach = {
	readonly roots: Set<string>;
	readonly via: Set<string>;
	chain?: readonly string[];
	needsServer?: boolean;
};

/** For every app file this environment's output carries, the root files (pages, documents, API routes) that reach it. */
export function environmentReach(graph: ReachGraph): Map<string, FileReach> {
	const rootModules = appRootModules(graph);
	const reach = new Map<string, FileReach>();
	const entry = (file: string) => {
		let found = reach.get(file);
		if (!found) reach.set(file, (found = { roots: new Set(), via: new Set() }));
		return found;
	};
	const byRoot = new Map<string, string[]>();
	for (const id of rootModules) {
		const file = graph.appModule(id)!.file;
		byRoot.set(file, [...(byRoot.get(file) ?? []), id]);
	}
	for (const [root, starts] of byRoot)
		for (const id of appClosure(graph, starts).keys()) {
			const module = graph.appModule(id)!;
			if (module.carriesCode && graph.isEmitted(id)) entry(module.file).roots.add(root);
		}
	for (const id of graph.ids) {
		const label = graph.label(id);
		const owner = graph.appModule(id);
		if (!label || !owner || !graph.isEmitted(id)) continue;
		// A handler's own imports, not the other handlers its module happens to load.
		const plainCode = (imported: string) => !graph.label(imported);
		for (const reached of appClosure(graph, [id], plainCode).keys()) {
			const module = graph.appModule(reached)!;
			if (module.file !== owner.file && module.carriesCode && graph.isEmitted(reached))
				entry(module.file).via.add(`${owner.file}: ${label}`);
		}
	}
	const parents = appClosure(graph, [...rootModules].sort());
	for (const [id] of parents) {
		const module = graph.appModule(id)!;
		const found = reach.get(module.file);
		if (found && !found.chain && module.carriesCode && graph.isEmitted(id))
			found.chain = fileChain(graph, parents, id);
	}
	if (graph.needsServer)
		for (const id of graph.ids) {
			const module = graph.appModule(id);
			const found = module && reach.get(module.file);
			if (found && !found.needsServer && importsServerOnly(graph, id))
				found.needsServer = true;
		}
	return reach;
}

function importsServerOnly(graph: ReachGraph, start: string): boolean {
	const seen = new Set([start]);
	const queue = [start];
	for (let index = 0; index < queue.length; index++)
		for (const imported of graph.imports(queue[index]!)) {
			if (graph.needsServer!(imported)) return true;
			if (seen.has(imported)) continue;
			seen.add(imported);
			queue.push(imported);
		}
	return false;
}

// The first app modules on each path from an entry: what the framework and router hand the app.
function appRootModules(graph: ReachGraph): Set<string> {
	const roots = new Set<string>();
	const seen = new Set<string>();
	const queue = [...graph.ids].filter((id) => graph.isEntry(id)).sort();
	for (let index = 0; index < queue.length; index++) {
		const id = queue[index]!;
		if (seen.has(id)) continue;
		seen.add(id);
		if (graph.appModule(id)) {
			roots.add(id);
			continue;
		}
		for (const imported of graph.imports(id)) if (!seen.has(imported)) queue.push(imported);
	}
	return roots;
}

// Breadth-first over app modules only, so a framework module that imports every page never links two pages.
function appClosure(
	graph: ReachGraph,
	starts: readonly string[],
	enters: (id: string) => boolean = () => true,
): Map<string, string | null> {
	const parents = new Map<string, string | null>(starts.map((id) => [id, null]));
	const queue = [...starts];
	for (let index = 0; index < queue.length; index++) {
		const id = queue[index]!;
		for (const imported of [...graph.imports(id)].sort()) {
			if (parents.has(imported) || !graph.appModule(imported) || !enters(imported)) continue;
			parents.set(imported, id);
			queue.push(imported);
		}
	}
	return parents;
}

function fileChain(
	graph: ReachGraph,
	parents: ReadonlyMap<string, string | null>,
	id: string,
): string[] {
	const modules: string[] = [];
	for (let current: string | null | undefined = id; current; current = parents.get(current))
		modules.unshift(current);
	const steps: { file: string; label?: string }[] = [];
	for (const module of modules) {
		const file = graph.appModule(module)!.file;
		const label = graph.label(module);
		const last = steps.at(-1);
		if (last?.file === file) {
			if (label) last.label = label;
		} else steps.push({ file, ...(label ? { label } : {}) });
	}
	return steps.map((step) => (step.label ? `${step.file} (${step.label})` : step.file));
}

const sorted = (values: Iterable<string>) => [...values].sort();

export function browserReachRecord(reach: ReadonlyMap<string, FileReach>): SourceReach {
	const modules: Record<string, SourceReachEntry> = {};
	for (const file of sorted(reach.keys())) {
		const found = reach.get(file)!;
		modules[file] = {
			browser: {
				pages: sorted(found.roots),
				...(found.via.size > 0 ? { via: sorted(found.via) } : {}),
				chain: found.chain ?? [file],
			},
		};
	}
	return { version: SOURCE_REACH_VERSION, modules };
}

/** Adds one server environment's reach to a record, each root sorted under `api` when it is a request handler and under `render` otherwise. */
export function withServerReach(
	record: SourceReach | undefined,
	reach: ReadonlyMap<string, FileReach>,
	isRequestHandler: (file: string) => boolean,
): SourceReach {
	const modules: Record<string, SourceReachEntry> = { ...record?.modules };
	for (const [file, found] of reach) {
		const previous = modules[file] ?? {};
		const api = new Set(previous.api);
		const render = new Set(previous.render);
		for (const root of found.roots) (isRequestHandler(root) ? api : render).add(root);
		modules[file] = {
			...(previous.browser ? { browser: previous.browser } : {}),
			...(api.size > 0 ? { api: sorted(api) } : {}),
			...(render.size > 0 ? { render: sorted(render) } : {}),
			...(previous.needsServer || found.needsServer ? { needsServer: true as const } : {}),
		};
	}
	return {
		version: SOURCE_REACH_VERSION,
		modules: Object.fromEntries(
			sorted(Object.keys(modules)).map((file) => [file, modules[file]!]),
		),
	};
}

export type NewlyShipped = {
	readonly file: string;
	readonly chain: readonly string[];
	readonly pages: readonly string[];
	readonly via: readonly string[];
	/** Where the file ran before this change. */
	readonly before: {
		readonly api: readonly string[];
		readonly render: readonly string[];
		readonly needsServer: boolean;
	};
};

export type NewlyShippedRule = {
	/** Report only files that at base imported, directly or not, a module only a server can load. */
	readonly onlyNeedsServer?: boolean;
};

/**
 * Files only server code reached in `base` that browser code reaches in `head`.
 * A file `base` does not list is new to the app (or was unused) and is left out: its whole text is already in the change under review.
 */
export function newlyShipped(
	base: SourceReach,
	head: SourceReach,
	rule: NewlyShippedRule = {},
): NewlyShipped[] {
	const found: NewlyShipped[] = [];
	for (const file of sorted(Object.keys(head.modules))) {
		const now = head.modules[file]!;
		const before = base.modules[file];
		if (!now.browser || !before || before.browser) continue;
		if (!before.api?.length && !before.render?.length) continue;
		if (rule.onlyNeedsServer && !before.needsServer) continue;
		found.push({
			file,
			chain: now.browser.chain,
			pages: now.browser.pages,
			via: now.browser.via ?? [],
			before: {
				api: before.api ?? [],
				render: before.render ?? [],
				needsServer: before.needsServer === true,
			},
		});
	}
	return found;
}

/** A short name for what a compiled symbol was written as, stable while the source names do not change. */
export function plannedSymbolLabel(symbol: PlannedSymbol | undefined, kind: string): string {
	if (!symbol) return kind;
	switch (symbol.kind) {
		case 'event-handler':
			return `${symbol.eventName} handler`;
		case 'callback-prop':
			return `${symbol.propName} callback`;
		case 'sync-computed-derive':
		case 'async-computed-runner':
			// The compiler mints these graph ids for `{expression}` holes in markup, which have no authored name.
			return symbol.graphNodeId.startsWith('computed:templateExpression:')
				? 'markup expression'
				: `computed ${symbol.name}`;
		case 'state-initializer':
			return `state ${symbol.name}`;
		case 'shared-seed':
			return `shared ${symbol.name}`;
		case 'behavior':
			return 'behavior';
		default:
			return 'markup update';
	}
}
