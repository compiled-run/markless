// The records a page of this build may refer to instead of serving them: what each route's resume module can fill in.
import { renderDataContentHash } from '@markless/compiler';
import type { CompiledRecordSource } from '@markless/serializer';
import type { MarklessVirtualModule } from '../types.ts';
import { FILL_COMPILED_RECORDS_EXPORT } from '../source-module.ts';
import { isResumeSourceRequest, pathname } from '../virtual-ids.ts';
import { moduleIdFor } from '../module-id.ts';
import { isCompiledRecordsRequest } from '../served-render-data.ts';
import { renderDataModuleId } from '../transform.ts';

export type CompiledRecordsAsset = {
	readonly routes: Readonly<Record<string, readonly string[]>>;
	readonly modules: Readonly<Record<string, CompiledRecordSource['sets']>>;
	/** For each route that asks its own address for values after a save: a hash of the wiring those values are read by. */
	readonly builds: Readonly<Record<string, string>>;
};

type ModuleGraph = {
	getModuleInfo(id: string): {
		readonly importedIds: readonly string[];
		readonly exports?: readonly string[] | null;
	} | null;
	getModuleIds(): Iterable<string>;
};

export function compiledRecordsAsset(
	graph: ModuleGraph,
	virtualModules: ReadonlyMap<string, MarklessVirtualModule>,
	routeModules: (moduleId: string) => boolean,
	root: string | undefined,
): CompiledRecordsAsset {
	const routes: Record<string, readonly string[]> = {};
	const modules: Record<string, CompiledRecordSource['sets']> = {};
	const builds: Record<string, string> = {};
	const moduleOf = (id: string) => virtualModules.get(id.startsWith('\0') ? id.slice(1) : id);
	const holdsRecords = (id: string) =>
		isCompiledRecordsRequest(id) || moduleOf(id)?.type === 'render-data-records';
	for (const id of graph.getModuleIds()) {
		if (!isResumeSourceRequest(id)) continue;
		const route = moduleIdFor(pathname(id), root);
		const info = graph.getModuleInfo(id);
		if (!routeModules(route)) continue;
		const build = routeBuild(renderDataModuleId(route), moduleOf);
		if (build) builds[route] = build;
		if (!info?.exports?.includes(FILL_COMPILED_RECORDS_EXPORT)) continue;
		const keys = new Set<string>();
		const seen = new Set<string>();
		const visit = (from: string) => {
			if (seen.has(from)) return;
			seen.add(from);
			const records = moduleOf(from)?.compiledRecords;
			if (records?.sets.some((set) => Object.keys(set).length > 0)) {
				keys.add(records.key);
				modules[records.key] = records.sets;
			}
			for (const imported of graph.getModuleInfo(from)?.importedIds ?? [])
				if (holdsRecords(imported)) visit(imported);
		};
		for (const imported of info.importedIds) if (holdsRecords(imported)) visit(imported);
		if (keys.size) routes[route] = [...keys];
	}
	return { routes, modules, builds };
}

function routeBuild(
	page: string,
	moduleOf: (id: string) => MarklessVirtualModule | undefined,
): string | undefined {
	if (!moduleOf(page)?.wiring?.asksPage) return undefined;
	const keys = new Map<string, string>();
	const visit = (id: string) => {
		if (keys.has(id)) return;
		const wiring = moduleOf(id)?.wiring;
		keys.set(id, wiring?.key ?? '');
		wiring?.children.forEach(visit);
	};
	visit(page);
	return renderDataContentHash([...keys].sort().join()).slice('mrd1-'.length);
}
