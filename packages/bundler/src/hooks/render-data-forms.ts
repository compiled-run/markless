// A component's render data has two forms: the full one, for a place where the browser may draw the component whole, and
// the served one, with only the parts of it a served page can still draw. Each place asks for the form it needs, so a page
// with both kinds of place would ship the component twice, although the full form holds all the served one does.
import type { PluginContext } from 'rolldown';
import { MARKLESS_VIRTUAL_PREFIX, symbolVirtualModuleId } from '../source-module.ts';
import { SERVED_RENDER_DATA_PREFIX } from '../served-render-data.ts';
import type { MarklessTransformManifest, MarklessVirtualModule } from '../types.ts';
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
	calls.fullForms ??= servedFormsWithFullBeside(
		context,
		ctx.state.virtualModules,
		handlersOfFirstUse(ctx.state.moduleMetadata.symbolClaimManifests()),
	);
	return calls.fullForms.get(normalizedId);
}

/**
 * The handler modules a page loads ahead for the controls of the same file: each one a control's first use names, or all
 * of them when it cannot be told. The markup an @if shows later is fetched after the rest, so a named one does not count.
 */
export function handlersOfFirstUse(manifests: Iterable<MarklessTransformManifest>): ReadonlySet<string> {
	const compiles = new Map<string, Array<ReadonlySet<string>>>();
	for (const { source, runtimeDemandMap: map, symbolGroups } of manifests) {
		if (!map?.actions.length) continue;
		const file = source.split('?')[0]!;
		const unbounded = map.actions.some(({ firstUse }) => firstUse === 'unknown');
		const named = new Set(
			map.actions.flatMap(({ firstUse }) =>
				firstUse && firstUse !== 'unknown' ? firstUse.symbolIds : [],
			),
		);
		const handlers = new Set<string>();
		for (const { symbolId, kind } of map.symbols) {
			if (!unbounded && (kind === 'branch-update' || !named.has(symbolId))) continue;
			handlers.add(symbolVirtualModuleId(file, symbolId));
			const group = symbolGroups?.[symbolId];
			if (group) handlers.add(symbolVirtualModuleId(file, group));
		}
		compiles.set(file, [...(compiles.get(file) ?? []), handlers]);
	}
	// A file is compiled once per use of it, and a page may get any of them.
	return new Set(
		[...compiles.values()].flatMap(([first, ...others]) =>
			[...first!].filter((id) => others.every((handlers) => handlers.has(id))),
		),
	);
}

/**
 * Each served form that no page loads without the full one, with that full one. One that brings another served form some
 * page still needs stays: that form would leave this page alone, and with it the file every page shares.
 */
export function servedFormsWithFullBeside(
	graph: ModuleGraph,
	generated: ReadonlyMap<string, MarklessVirtualModule>,
	loadedAhead: ReadonlySet<string> = new Set(),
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
				// Only a move to a page, or a page drawn without a server, runs these; most handlers may load just then too.
				if (
					isRouteNavigationSourceRequest(imported) ||
					isClientRenderDataEntry(imported) ||
					(sourceForSymbolVirtualImporter(imported) &&
						!loadedAhead.has(normalizeVirtualId(imported))) ||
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
