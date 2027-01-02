import { dirname, join, resolve } from 'pathe';
import { parsePath } from 'ufo';
import type { BuildEnvironment, DevEnvironment, EnvironmentModuleNode, Plugin, ViteDevServer } from 'vite';
import { createFolderLists, type FolderLists } from '../folder-lists.ts';
import type { AuthoredSources, ModuleSources } from '../module-sources.ts';
import { isRelativeImport, pathname, STRING_EXPORT_QUERY } from '../virtual-ids.ts';

type ResolveOptions = {
	readonly skipSelf: true;
	readonly custom?: { readonly 'vite:import-glob': { readonly isSubImportsPattern: boolean } };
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

const AS_IMPORT: ResolveOptions = { skipSelf: true };

const LIST_MODULE_ID = /\/markless-files\.js(?:$|\?)/;

async function idOf(
	context: ResolveContext,
	path: string,
	importer: string,
	options: ResolveOptions,
): Promise<string | undefined> {
	const { environment } = context;
	const found =
		environment?.mode === 'dev'
			? await environment.pluginContainer.resolveId(path, importer, options)
			: await context.resolve?.(path, importer, options);
	return found?.id;
}

/** Reads the folders that `files()` calls name, and serves each list as a module its callers import. */
export function folderLists(sources: () => ModuleSources & AuthoredSources): {
	readonly lists: FolderLists;
	readonly plugin: Plugin;
} {
	const lists = createFolderLists({
		textOf: (context, file) => sources().textOf(context, file),
		authoredTextOf: (context, file) => sources().authoredTextOf(context, file),
		resolve: (context, path, importer) => idOf(context, path, importer, AS_GLOB),
		async importedFile(context, specifier, importer) {
			const id = await idOf(context, specifier, importer, AS_IMPORT);
			return id === undefined ? undefined : pathname(id);
		},
	});
	let watcher: ViteDevServer['watcher'] | undefined;
	let root = '';
	return {
		lists,
		plugin: {
			name: 'markless:folder-lists',
			enforce: 'pre',
			sharedDuringBuild: true,
			watchChange: lists.changed,
			configResolved(config) {
				root = config.root;
			},
			resolveId: {
				order: 'pre',
				filter: { id: LIST_MODULE_ID },
				handler(source, importer) {
					const { pathname: path } = parsePath(source);
					const places = [
						...(isRelativeImport(path) && importer ? [resolve(dirname(pathname(importer)), path)] : []),
						// The browser asks by a path from the root, or by `/@fs/` and the whole path.
						path.replace(/^\/@fs(?=\/)/, ''),
						join(root, path),
					];
					const id = places.find(lists.isListModule);
					return id === undefined ? null : { id, moduleSideEffects: false };
				},
			},
			load: {
				filter: { id: LIST_MODULE_ID },
				handler(id) {
					return lists.moduleText(this, pathname(id));
				},
			},
			configureServer(server) {
				watcher = server.watcher;
			},
			transform: {
				order: 'pre',
				filter: {
					id: { include: /\.(?:tsui|[cm]?[jt]sx?)(?:$|\?)/, exclude: [/^\0/, STRING_EXPORT_QUERY] },
				},
				async handler(code, id) {
					const expanded = await lists.expand(this, pathname(id), code);
					if (!expanded) return null;
					for (const file of expanded.listed) this.addWatchFile(file);
					// An empty folder has no file to watch, and a folder outside the project is watched by nobody else.
					if (watcher) watcher.add([...expanded.folders]);
					else for (const folder of expanded.folders) this.addWatchFile(folder);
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

/** The modules in an environment that read a list this file is in, or would be. */
export function callingModules(
	lists: FolderLists,
	{ moduleGraph }: DevEnvironment,
	file: string,
): EnvironmentModuleNode[] {
	return lists
		.readersOf(file)
		.flatMap((reader) => [...(moduleGraph?.getModulesByFile(reader) ?? [])]);
}
