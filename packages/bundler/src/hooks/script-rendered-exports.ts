import { isAbsolute } from 'pathe';
import type { PluginContext, TransformPluginContext } from 'rolldown';
import type { ModuleSources } from '../module-sources.ts';
import { TSRX_SOURCE_FILE, pathname } from '../virtual-ids.ts';
import { CALL_REACH_RESOLVE, moduleCallReachOf } from './call-reach.ts';

export type ScriptRenderedExportsFor = typeof scriptRenderedExportsOf;

type ComponentPage = { readonly named: Promise<void>; readonly name: () => void };

export type ScriptGraph = {
	/** What the build starts from: script files, or HTML files naming them. */
	entries: readonly string[];
	/** Plain script module -> the ids it imports. */
	readonly imports: Map<string, ReadonlySet<string>>;
	/** HTML file -> settles once one of its script tags names a component, so nothing that component needs may wait for the page. */
	readonly componentPages: Map<string, ComponentPage>;
	/** Set once the app's own scripts are being followed from the entries. */
	reading?: Promise<void>;
};

const HTML_FILE = /\.html$/;
const SCRIPT_FILE = /\.[cm]?[jt]sx?$/;

function componentPage({ componentPages }: ScriptGraph, page: string): ComponentPage {
	const known = componentPages.get(page);
	if (known) return known;
	let name!: () => void;
	const named = new Promise<void>((resolve) => (name = resolve));
	const created = { named, name };
	componentPages.set(page, created);
	return created;
}

/** Resolves what an HTML file imports, noting a page that names a component; undefined for any other importer. */
export async function resolvePageScript(
	context: PluginContext,
	source: string,
	importer: string | undefined,
	graph: ScriptGraph,
) {
	if (!importer || !HTML_FILE.test(pathname(importer))) return undefined;
	const resolved = await context.resolve(source, importer, { skipSelf: true });
	if (resolved && TSRX_SOURCE_FILE.test(pathname(resolved.id))) componentPage(graph, importer).name();
	return resolved;
}

// Follows the app's files from the entries, so a script counts before the build has loaded it.
async function readScripts(
	context: TransformPluginContext,
	sources: ModuleSources,
	graph: ScriptGraph,
): Promise<void> {
	const { entries, imports } = graph;
	const resolve = async (specifier: string, importer?: string) => {
		const resolved = await context.resolve(specifier, importer, {
			skipSelf: true,
			custom: { [CALL_REACH_RESOLVE]: true },
		});
		return resolved && !resolved.external ? resolved.id : undefined;
	};
	const importsOf = async (id: string): Promise<readonly (string | undefined)[]> => {
		const file = pathname(id);
		if (!isAbsolute(file) || file.includes('/node_modules/')) return [];
		// Only Vite reads a page's script tags, and it finishes the page once the modules they name are compiled.
		if (HTML_FILE.test(file)) {
			const page = await Promise.race([context.load({ id }), componentPage(graph, id).named]);
			return page ? [...page.importedIds, ...page.dynamicallyImportedIds] : [];
		}
		const component = TSRX_SOURCE_FILE.test(file);
		if (file !== id || (!component && !SCRIPT_FILE.test(file))) return [];
		const facts = await moduleCallReachOf(context, sources, file);
		const found = await Promise.all(
			(facts?.imports ?? []).map(({ specifier }) => resolve(specifier, file)),
		);
		if (!component) imports.set(id, new Set(found.filter((other) => other !== undefined)));
		return found;
	};
	const seen = new Set<string>();
	let wave = await Promise.all(entries.map((entry) => resolve(entry)));
	while (wave.length > 0) {
		const fresh = [...new Set(wave)].filter((id) => id !== undefined && !seen.has(id)) as string[];
		for (const id of fresh) seen.add(id);
		wave = (await Promise.all(fresh.map(importsOf))).flat();
	}
}

/**
 * The exports of a `.tsrx` source that the plain script modules importing it use, read from their call-reach facts:
 * the components script code renders (`render(App, ...)`). A re-export renders nothing and is not counted.
 * Undefined when no script uses one.
 */
export async function scriptRenderedExportsOf(
	pluginContext: TransformPluginContext,
	sources: ModuleSources,
	source: string,
	graph: ScriptGraph,
): Promise<readonly string[] | undefined> {
	if (
		typeof pluginContext.getModuleIds !== 'function' ||
		typeof pluginContext.getModuleInfo !== 'function'
	)
		return undefined;
	await (graph.reading ??= readScripts(pluginContext, sources, graph));
	const scriptImports = graph.imports;
	// What no file names, as a module a plugin wrote: a script that imports `source` has resolved it already.
	for (const id of pluginContext.getModuleIds()) {
		if (
			scriptImports.has(id) ||
			!isAbsolute(id) ||
			pathname(id) !== id ||
			TSRX_SOURCE_FILE.test(id)
		)
			continue;
		const info = pluginContext.getModuleInfo(id);
		const imported = [...(info?.importedIds ?? []), ...(info?.dynamicallyImportedIds ?? [])];
		if (imported.length > 0) scriptImports.set(id, new Set(imported));
	}
	const importers = [...scriptImports]
		.filter(([, imported]) => imported.has(source))
		.map(([importer]) => importer);
	const names = new Set<string>();
	for (const importer of importers.sort()) {
		const facts = await moduleCallReachOf(pluginContext, sources, importer);
		if (!facts) continue;
		const fromSource = new Set<number>();
		for (const [index, entry] of facts.imports.entries()) {
			const resolved = await pluginContext.resolve(entry.specifier, importer, {
				skipSelf: true,
				custom: { [CALL_REACH_RESOLVE]: true },
			});
			if (resolved && !resolved.external && pathname(resolved.id) === source)
				fromSource.add(index);
		}
		if (fromSource.size === 0) continue;
		for (const use of facts.units.flatMap((unit) => unit.uses)) {
			const target = use.target;
			if (!('import' in target) || !fromSource.has(target.import)) continue;
			const exportName = target.name === '*' ? use.member : target.name;
			if (exportName !== undefined) names.add(exportName);
		}
	}
	return names.size > 0 ? [...names].sort() : undefined;
}
