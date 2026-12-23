import { isAbsolute } from 'pathe';
import type { TransformPluginContext } from 'rolldown';
import { TSRX_SOURCE_FILE, pathname } from '../virtual-ids.ts';
import { CALL_REACH_RESOLVE, moduleCallReachOf } from './call-reach.ts';

export type ScriptRenderedExportsFor = typeof scriptRenderedExportsOf;

/**
 * The exports of a `.tsrx` source that the plain script modules importing it use, read from their call-reach facts:
 * the components script code renders (`render(App, ...)`). A re-export renders nothing and is not counted.
 * Undefined when no script uses one.
 */
export async function scriptRenderedExportsOf(
	pluginContext: TransformPluginContext,
	source: string,
	scriptImports: Map<string, ReadonlySet<string>>,
): Promise<readonly string[] | undefined> {
	if (
		typeof pluginContext.getModuleIds !== 'function' ||
		typeof pluginContext.getModuleInfo !== 'function'
	)
		return undefined;
	// A module's importers are not listed until the graph settles; a script that imports `source` has resolved it already.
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
		const facts = moduleCallReachOf(importer);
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
