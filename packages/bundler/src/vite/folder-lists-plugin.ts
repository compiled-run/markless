import type { BuildEnvironment, DevEnvironment, EnvironmentModuleNode, Plugin } from 'vite';
import { createFolderLists, type FolderLists } from '../folder-lists.ts';
import type { ModuleSources } from '../module-sources.ts';
import { pathname, STRING_EXPORT_QUERY } from '../virtual-ids.ts';

type ResolveOptions = {
	readonly skipSelf: true;
	readonly custom: { readonly 'vite:import-glob': { readonly isSubImportsPattern: boolean } };
};
type ResolveContext = {
	readonly environment?: DevEnvironment | BuildEnvironment;
	resolve?(
		id: string,
		importer: string,
		options: ResolveOptions,
	): Promise<{ readonly id: string } | null>;
};

// How Vite asks where the pattern of an `import.meta.glob` leads, which a name of package.json or tsconfig.json answers.
const AS_GLOB: ResolveOptions = {
	skipSelf: true,
	custom: { 'vite:import-glob': { isSubImportsPattern: true } },
};

/** Reads the folders that `files()` calls name, and puts each list in place of its call. */
export function folderLists(sources: () => ModuleSources): {
	readonly lists: FolderLists;
	readonly plugin: Plugin;
} {
	const lists = createFolderLists({
		textOf: (context, file) => sources().textOf(context, file),
		async resolve(context: ResolveContext, path, importer) {
			const { environment } = context;
			const found =
				environment?.mode === 'dev'
					? await environment.pluginContainer.resolveId(path, importer, AS_GLOB)
					: await context.resolve?.(path, importer, AS_GLOB);
			return found?.id;
		},
	});
	return {
		lists,
		plugin: {
			name: 'markless:folder-lists',
			enforce: 'pre',
			sharedDuringBuild: true,
			watchChange: lists.changed,
			transform: {
				order: 'pre',
				filter: {
					id: { include: /\.(?:tsui|[cm]?[jt]sx?)(?:$|\?)/, exclude: [/^\0/, STRING_EXPORT_QUERY] },
					code: { include: /@markless\/core/ },
				},
				async handler(code, id) {
					const expanded = await lists.expand(this, pathname(id), code);
					if (!expanded) return null;
					for (const file of expanded.listed) this.addWatchFile(file);
					return { code: expanded.code, map: expanded.map };
				},
			},
			hotUpdate: {
				order: 'pre',
				handler({ file, modules }) {
					const calling = callingModules(lists, this.environment, file);
					return calling.length > 0 ? [...new Set([...modules, ...calling])] : undefined;
				},
			},
		},
	};
}

/** The modules in an environment whose lists hold this file, or would. */
export function callingModules(
	lists: FolderLists,
	{ moduleGraph }: DevEnvironment,
	file: string,
): EnvironmentModuleNode[] {
	return lists
		.callersOf(file)
		.flatMap((caller) => [...(moduleGraph?.getModulesByFile(caller) ?? [])]);
}
