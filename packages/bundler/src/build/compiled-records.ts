// The records a page of this build may refer to instead of serving them: what each route's resume module can fill in.
import { renderDataContentHash } from '@markless/compiler';
import { GRAPH_VALUE_PROTOCOL_VERSION, type CompiledRecordSource } from '@markless/serializer';
import type { MarklessVirtualModule } from '../types.ts';
import { FILL_COMPILED_RECORDS_EXPORT } from '../source-module.ts';
import { isResumeSourceRequest, pathname } from '../virtual-ids.ts';
import { moduleIdFor } from '../module-id.ts';
import { COMPILED_RECORDS_PREFIX, isCompiledRecordsRequest } from '../served-render-data.ts';
import { renderDataModuleId } from '../transform.ts';
import { runtimeModuleKey } from './byte-attribution.ts';

// Naming a route's records costs its visitors 2 to 4 KB of code once. The interaction benchmark's records page holds 10,112
// characters of them and saves 1.5 KB an answer; the Epic port's note page holds 56,494 and saves 3.3 KB.
const MIN_NAMED_RECORD_CHARS = 16_384;

export type CompiledRecordsAsset = {
	readonly routes: Readonly<Record<string, readonly string[]>>;
	readonly modules: Readonly<Record<string, CompiledRecordSource['sets']>>;
	/** For each route that asks its own address for values after a save: a hash of the wiring those values are read by. */
	readonly builds: Readonly<Record<string, string>>;
};

/** The module whose compiled records `id` holds, or undefined when it holds none. */
export function recordsOwner(id: string): string | undefined {
	const bare = id.startsWith('\0') ? id.slice(1) : id;
	return bare.startsWith(COMPILED_RECORDS_PREFIX)
		? decodeURIComponent(bare.slice(COMPILED_RECORDS_PREFIX.length))
		: undefined;
}

/** The records modules no other code imports outright: a page that names their records is all that reads them. */
export function recordsOnlyPagesName(
	modules: ReadonlyMap<string, { readonly dependencies: readonly string[] }>,
): readonly string[] {
	const records = [...modules.keys()].filter((id) => recordsOwner(id) !== undefined);
	const imported = new Set<string>();
	const visit = (id: string) => {
		for (const dependency of modules.get(id)?.dependencies ?? [])
			if (recordsOwner(dependency) !== undefined && !imported.has(dependency)) {
				imported.add(dependency);
				visit(dependency);
			}
	};
	for (const id of modules.keys()) if (recordsOwner(id) === undefined) visit(id);
	return records.filter((id) => !imported.has(id));
}

const RECORDS_WRITER_MODULES: ReadonlySet<string> = new Set([
	'web/fns/compiled-records',
	'serializer/compiled-records',
	'serializer/protocol-compiled-records',
]);

/** The code that writes a page's named records out: only a page moved to in place runs it. */
export function isRecordsWriter(id: string): boolean {
	return RECORDS_WRITER_MODULES.has(runtimeModuleKey(id) ?? '');
}

type ModuleGraph = {
	getModuleInfo(id: string): {
		readonly importedIds: readonly string[];
		readonly dynamicallyImportedIds: readonly string[];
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
		for (const imported of info.dynamicallyImportedIds)
			if (holdsRecords(imported)) visit(imported);
		const chars = [...keys].reduce((sum, key) => sum + JSON.stringify(modules[key]).length, 0);
		if (chars >= MIN_NAMED_RECORD_CHARS) routes[route] = [...keys];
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
	return renderDataContentHash([GRAPH_VALUE_PROTOCOL_VERSION, ...[...keys].sort()].join()).slice('mrd1-'.length);
}
