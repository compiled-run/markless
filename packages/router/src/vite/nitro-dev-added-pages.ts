import type { Plugin } from 'vite';
import { listFiles } from '@markless/bundler/rolldown';
import { extname, join, normalize, relative } from 'pathe';
import { parseURL, withoutBase } from 'ufo';
import { isPageModuleFile, normalizeRequestPathname } from '../route-manifest.ts';
import { FRAGMENT_PATH_PREFIX } from './fragment-navigation.ts';
import { onlyRoute } from './nitro-dev-page-hint.ts';

/** A system reports a new file seconds late, or never, so a request for a page not known yet looks in `pages` first. */
export function devAddedPagesPlugin(): Plugin {
	let fileAdded: ((file: string) => Promise<void>) | undefined;
	return {
		name: 'markless-router:dev-added-pages',
		apply: 'serve',
		configResolved(config) {
			for (const plugin of config.plugins) fileAdded ??= plugin.api?.devFileAdded;
		},
		async configureServer({ config, middlewares, watcher }) {
			// Each page the server knows, by file, with the address it answers at.
			const known = new Map<string, string | undefined>();
			const learn = (file: string) => known.set(file, onlyRoute(file)?.pathname);
			const pages = async () =>
				(await listFiles(join(config.root, 'pages')))
					.map((file) => join('pages', file))
					.filter(isPageModuleFile);
			const lookForAdded = async () => {
				for (const file of await pages()) {
					if (known.has(file)) continue;
					learn(file);
					await fileAdded?.(join(config.root, file));
				}
			};
			for (const file of await pages()) learn(file);
			const fromRoot = (path: string) => relative(config.root, normalize(path));
			watcher.on('add', (path) => {
				if (isPageModuleFile(fromRoot(path))) learn(fromRoot(path));
			});
			watcher.on('unlink', (path) => known.delete(fromRoot(path)));

			let looked = Promise.resolve();
			middlewares.use((req, _res, next) => {
				const pathname = normalizeRequestPathname(
					withoutBase(parseURL(req.url).pathname, config.base).replace(FRAGMENT_PATH_PREFIX, ''),
				);
				const page = req.headers.accept?.includes('text/html') || !extname(pathname);
				if (req.method !== 'GET' || !page || /^\/(?:@|__)/.test(pathname)) return next();
				if ([...known.values()].includes(pathname)) return next();
				looked = looked
					.then(lookForAdded)
					.catch((error) => config.logger.error(String(error), { timestamp: true }));
				void looked.then(() => next());
			});
		},
	};
}
