// The records a page of this build may refer to instead of serving them: what each route's resume module can fill in.
import type { CompiledRecordSource } from '@markless/serializer';
import type { MarklessVirtualModule } from '../types.ts';
import { COMPILED_RECORDS_PREFIX } from '../served-render-data.ts';
import { runtimeModuleKey } from './byte-attribution.ts';

export type CompiledRecordsAsset = {
	readonly routes: Readonly<Record<string, readonly string[]>>;
	readonly modules: Readonly<Record<string, CompiledRecordSource['sets']>>;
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
): CompiledRecordsAsset {
	const routes: Record<string, readonly string[]> = {};
	const modules: Record<string, CompiledRecordSource['sets']> = {};
	for (const id of graph.getModuleIds()) {
		const route = recordsOwner(id);
		const records = route && virtualModules.get(bareId(id))?.compiledRecords;
		if (!records) continue;
		routes[route] = records.map(({ key }) => key);
		for (const { key, sets } of records) modules[key] = sets;
	}
	return { routes, modules };
}
