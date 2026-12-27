// A component's render data has two forms: the full one, for a place where the browser may draw the component whole, and
// the served one, with only the parts of it a served page can still draw. Each place asks for the form it needs, so a page
// with both kinds of place would ship the component twice, although the full form holds all the served one does.
import type { PluginContext } from 'rolldown';
import { MARKLESS_VIRTUAL_PREFIX } from '../source-module.ts';
import { SERVED_RENDER_DATA_PREFIX } from '../served-render-data.ts';
import type { MarklessVirtualModule } from '../types.ts';
import {
	isClientRenderDataEntry,
	isRouteNavigationSourceRequest,
	MARKLESS_ROUTE_SOURCE_QUERY_RE,
	normalizeVirtualId,
	resolveVirtualId,
	sourceForPrerenderWakeVirtualImporter,
	sourceForResumeVirtualImporter,
	sourceForSettleVirtualImporter,
	sourceForSymbolVirtualImporter,
	sourceForTriggerGroupVirtualImporter,
} from '../virtual-ids.ts';
import type { MarklessHookContext } from './hook-context.ts';

type ModuleGraph = Pick<PluginContext, 'getModuleIds' | 'getModuleInfo'>;

/** The full render data a client build ships in place of this served one, once the module graph can tell. */
export async function fullFormOfServed(
	ctx: MarklessHookContext,
	context: ModuleGraph & Pick<PluginContext, 'resolve'>,
	id: string,
	normalizedId: string,
): Promise<string | undefined> {
	const calls = ctx.internalOptions.callerDecided;
	if (!calls || !normalizedId.startsWith(SERVED_RENDER_DATA_PREFIX)) return undefined;
	if (!calls.fullForms) await calls.gate.afterCallers(id, (source) => context.resolve(source));
	calls.fullForms ??= servedFormsWithFullBeside(context, ctx.state.virtualModules);
	return calls.fullForms.get(normalizedId);
}

/**
 * Each served form that no page loads without the full one, with that full one. One that brings another served form some
 * page still needs stays: that form would leave this page alone, and with it the file every page shares.
 */
export function servedFormsWithFullBeside(
	graph: ModuleGraph,
	generated: ReadonlyMap<string, MarklessVirtualModule>,
): ReadonlyMap<string, string> {
	const pages = pageRoots(graph);
	const roots = new Map(
		[...pages].flatMap(([page, ids]) => ids.map((id) => [id, page] as const)),
	);
	const known = new Map<string, readonly string[]>();
	const importsOf = (id: string) => {
		const cached = known.get(id);
		if (cached) return cached;
		const info = graph.getModuleInfo(id);
		// A served form still waits here itself, so what it imports is read from its compile.
		const children =
			generated.get(normalizeVirtualId(id))?.renderDataChildren?.map(resolveVirtualId) ?? [];
		const imports = [
			...(info?.importedIds ?? []),
			...(info?.dynamicallyImportedIds ?? []),
			...children,
		];
		known.set(id, imports);
		return imports;
	};
	const beside = new Map<string, string>();
	const alone = new Set<string>();
	for (const [page, ids] of pages) {
		const reached = new Set(ids);
		for (const id of reached)
			for (const imported of importsOf(id)) {
				// Only a move to a page, or a page drawn without a server, runs these; a handler may load just then too.
				if (
					isRouteNavigationSourceRequest(imported) ||
					isClientRenderDataEntry(imported) ||
					sourceForSymbolVirtualImporter(imported) ||
					sourceForTriggerGroupVirtualImporter(imported)
				)
					continue;
				if ((roots.get(imported) ?? page) === page) reached.add(imported);
			}
		for (const id of reached) {
			const served = normalizeVirtualId(id);
			if (!served.startsWith(SERVED_RENDER_DATA_PREFIX)) continue;
			const full = `${MARKLESS_VIRTUAL_PREFIX}render-data:${served.slice(SERVED_RENDER_DATA_PREFIX.length)}`;
			if (reached.has(resolveVirtualId(full))) beside.set(served, full);
			else alone.add(served);
		}
	}
	for (const served of alone) beside.delete(served);
	const leavesOneBehind = (served: string) =>
		generated
			.get(served)
			?.renderDataChildren?.some(
				(child) => child.startsWith(SERVED_RENDER_DATA_PREFIX) && !beside.has(child),
			);
	for (let found = true; found;) {
		found = false;
		for (const served of beside.keys())
			if (leavesOneBehind(served)) found = beside.delete(served);
	}
	return beside;
}

/** The modules each page starts from: a router app's pages, or the entries of an app without one. */
function pageRoots(graph: ModuleGraph): Map<string, string[]> {
	const ids = [...graph.getModuleIds()];
	const file = (id: string) => id.split('?')[0]!;
	const routes = new Set(ids.filter((id) => MARKLESS_ROUTE_SOURCE_QUERY_RE.test(id)).map(file));
	const pages = new Map<string, string[]>();
	for (const id of ids) {
		if (routes.size === 0) {
			if (graph.getModuleInfo(id)?.isEntry) pages.set(id, [id]);
			continue;
		}
		const page =
			sourceForResumeVirtualImporter(id) ??
			sourceForPrerenderWakeVirtualImporter(id) ??
			sourceForSettleVirtualImporter(id) ??
			file(id);
		if (routes.has(page) && !isRouteNavigationSourceRequest(id))
			pages.set(page, [...(pages.get(page) ?? []), id]);
	}
	return pages;
}
