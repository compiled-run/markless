import type { Plugin } from 'vite';
import { listFiles } from '@markless/bundler/rolldown';
import { extname, join, normalize, relative } from 'pathe';
import { parseURL, withoutBase } from 'ufo';
import { isPageModuleFile, normalizeRequestPathname } from '../route-manifest.ts';
import { FRAGMENT_PATH_PREFIX } from './fragment-navigation.ts';

/** A system reports a new, deleted or saved file seconds late, or never, so a request for a page looks at the files first. */
export function devAddedPagesPlugin(): Plugin {
	let fileAdded: ((file: string) => Promise<void>) | undefined;
	let fileRemoved: ((file: string) => Promise<void>) | undefined;
	let refreshEdits: (() => Promise<void>) | undefined;
	return {
		name: 'markless-router:dev-added-pages',
		apply: 'serve',
		configResolved(config) {
			for (const plugin of config.plugins) {
				fileAdded ??= plugin.api?.devFileAdded;
				fileRemoved ??= plugin.api?.devFileRemoved;
				refreshEdits ??= plugin.api?.devRefreshEdits;
			}
		},
		async configureServer({ config, middlewares, watcher }) {
			// The page files the server knows.
			const known = new Set<string>();
			const pages = async () =>
				(await listFiles(join(config.root, 'pages')))
					.map((file) => join('pages', file))
					.filter(isPageModuleFile);
			const lookForChanges = async () => {
				// A page reported while the listing is made may be missing from it.
				const before = [...known];
				const listed = new Set(await pages());
				for (const file of listed) {
					if (known.has(file)) continue;
					known.add(file);
					await fileAdded?.(join(config.root, file));
				}
				for (const file of before) {
					if (listed.has(file) || !known.delete(file)) continue;
					await fileRemoved?.(join(config.root, file));
				}
				await refreshEdits?.();
			};
			for (const file of await pages()) known.add(file);
			const fromRoot = (path: string) => relative(config.root, normalize(path));
			watcher.on('add', (path) => {
				if (isPageModuleFile(fromRoot(path))) known.add(fromRoot(path));
			});
			watcher.on('unlink', (path) => known.delete(fromRoot(path)));

			let looked = Promise.resolve();
			middlewares.use((req, _res, next) => {
				const pathname = normalizeRequestPathname(
					withoutBase(parseURL(req.url).pathname, config.base).replace(FRAGMENT_PATH_PREFIX, ''),
				);
				const page = req.headers.accept?.includes('text/html') || !extname(pathname);
				if (req.method !== 'GET' || !page || /^\/(?:@|__)/.test(pathname)) return next();
				looked = looked
					.then(lookForChanges)
					.catch((error) => config.logger.error(String(error), { timestamp: true }));
				void looked.then(() => next());
			});
		},
	};
}
