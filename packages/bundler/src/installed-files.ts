import { normalize } from 'pathe';
import { ResolverFactory } from 'rolldown/experimental';

/** Where files and packages are stored now, as the bundler's own resolver finds them; links are followed unless kept. */
export function createInstalledFiles(preserveSymlinks = false) {
	const options = { exportsFields: [], nodePath: false, symlinks: !preserveSymlinks };
	const files = new ResolverFactory(options);
	const folders = new ResolverFactory({ ...options, resolveToContext: true });
	const found = (resolver: ResolverFactory, from: string, request: string) => {
		const { path } = resolver.sync(from, request);
		return path === undefined ? undefined : normalize(path);
	};
	return {
		file: (path: string) => found(files, '/', path),
		folder: (path: string) => found(folders, '/', path),
		/** The folder of a package, from the nearest node_modules at or above `from`. */
		packageFolder: (name: string, from: string) => found(folders, from, name),
		/** Forgets what was found, so a file made or removed since is seen. */
		forget() {
			files.clearCache();
			folders.clearCache();
		},
	};
}

const stored = createInstalledFiles(true);

/** Whether a file is stored at exactly this path. Remembered until `forgetStoredFiles`. */
export const isStoredFile = (path: string): boolean => stored.file(path) === path;
export const forgetStoredFiles = (): void => stored.forget();
