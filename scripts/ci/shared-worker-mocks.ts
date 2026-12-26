// Which modules of a project whose test files share workers replace other modules, from the yuku project graph's references.
import type { ProjectGraph } from '../../packages/analyzer/test-support/project-graph.ts';

// `vi` calls that act on the module cache, which files of one worker share: a module another file loaded first is not replaced.
const MODULE_CACHE_CALLS = new Set(['mock', 'doMock', 'unmock', 'doUnmock', 'resetModules']);

type Syntax = { readonly type: string; readonly computed?: boolean; readonly object?: unknown; readonly property?: { readonly name?: string } };

/** The module-cache calls of each given module, by path. */
export function moduleMocks(graph: ProjectGraph, paths: Iterable<string>): Map<string, string[]> {
	const found = new Map<string, string[]>();
	for (const path of paths) {
		const module = graph.analyzer.files.get(path);
		if (!module) continue;
		const calls = module.imports
			.filter((record) => record.specifier === 'vitest' && (record.name === 'vi' || record.name === 'vitest'))
			.flatMap((record) => [...(record.local?.references ?? [])])
			.flatMap(({ node }) => {
				const parent = module.parentOf(node) as Syntax | null;
				const name = parent?.type === 'MemberExpression' && parent.object === node && !parent.computed ? parent.property?.name : undefined;
				return name && MODULE_CACHE_CALLS.has(name) ? [`vi.${name}`] : [];
			});
		if (calls.length) found.set(path, [...new Set(calls)]);
	}
	return found;
}
