// The records a page of this build may refer to instead of serving them: what each route's resume module can fill in.
import { renderDataContentHash } from '@markless/compiler';
import { GRAPH_VALUE_PROTOCOL_VERSION, type CompiledRecordSource } from '@markless/serializer';
import type { MarklessVirtualModule } from '../types.ts';
import { isResumeSourceRequest, pathname } from '../virtual-ids.ts';
import { moduleIdFor } from '../module-id.ts';
import { COMPILED_RECORDS_PREFIX } from '../served-render-data.ts';
import { renderDataModuleId } from '../transform.ts';
import { runtimeModuleKey } from './byte-attribution.ts';

export type CompiledRecordsAsset = {
	readonly routes: Readonly<Record<string, readonly string[]>>;
	readonly modules: Readonly<Record<string, CompiledRecordSource['sets']>>;
	/** For each route that asks its own address for values after a save: a hash of the wiring those values are read by. */
	readonly builds: Readonly<Record<string, string>>;
};

const bareId = (id: string) => (id.startsWith('\0') ? id.slice(1) : id);

/** The route whose records module `id` is, or undefined for any other module. */
export function recordsOwner(id: string): string | undefined {
	const bare = bareId(id);
	return bare.startsWith(COMPILED_RECORDS_PREFIX)
		? decodeURIComponent(bare.slice(COMPILED_RECORDS_PREFIX.length))
		: undefined;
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

export function compiledRecordsAsset(
	graph: { getModuleIds(): Iterable<string> },
	virtualModules: ReadonlyMap<string, MarklessVirtualModule>,
	routeModules: (moduleId: string) => boolean,
	root: string | undefined,
): CompiledRecordsAsset {
	const routes: Record<string, readonly string[]> = {};
	const modules: Record<string, CompiledRecordSource['sets']> = {};
	const builds: Record<string, string> = {};
	const moduleOf = (id: string) => virtualModules.get(bareId(id));
	// The graph lists modules as they loaded; the file must not change with that.
	for (const id of [...graph.getModuleIds()].sort()) {
		if (isResumeSourceRequest(id)) {
			const page = moduleIdFor(pathname(id), root);
			const build = routeModules(page) && routeBuild(renderDataModuleId(page), moduleOf);
			if (build) builds[page] = build;
			continue;
		}
		const route = recordsOwner(id);
		const records = route && moduleOf(id)?.compiledRecords;
		if (!records) continue;
		routes[route] = records.map(({ key }) => key);
		for (const { key, sets } of records) modules[key] = sets;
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
