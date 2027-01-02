import type { Plugin } from 'vite';
import { listFiles } from '@markless/bundler/rolldown';
import { basename, extname, join } from 'pathe';
import { parseURL, withoutBase } from 'ufo';
import {
	buildRouteManifestFromFileIds,
	isPageModuleFile,
	matchRouteManifest,
	normalizeRequestPathname,
} from '../route-manifest.ts';

const COMPONENT_ENDINGS = new Set(['.tsx', '.jsx']);

/** Says in the terminal which file in `pages` was meant when the dev server finds no page for an address. */
export function devPageHintPlugin(): Plugin {
	return {
		name: 'markless-router:dev-page-hint',
		apply: 'serve',
		configureServer({ config, middlewares }) {
			middlewares.use((req, res, next) => {
				const address = req.url;
				if (address !== undefined)
					res.once('finish', async () => {
						if (res.statusCode !== 404) return;
						const files = await listFiles(join(config.root, 'pages')).catch(() => []);
						const hint = pageHint(
							withoutBase(parseURL(address).pathname, config.base),
							files.map((file) => join('pages', file)),
						);
						if (hint) config.logger.warn(hint, { timestamp: true });
					});
				next();
			});
		},
	};
}

/** What to tell an author whose `files` hold a page meant for `address`, or nothing when none comes close. */
export function pageHint(address: string, files: readonly string[]): string | undefined {
	const pathname = normalizeRequestPathname(address);
	const lower = pathname.toLowerCase();
	for (const file of files.filter(isPageModuleFile)) {
		const route = onlyRoute(file);
		if (!route || !matchRouteManifest(lower, { routes: [{ ...route, pathname: route.pathname.toLowerCase() }], statusPages: {} })) continue;
		if (matchRouteManifest(pathname, { routes: [route], statusPages: {} })) continue;
		return `\`${file}\` answers at \`${route.pattern}\`. Capital letters count; for \`${pathname}\`, rename it to \`${spelledAs(file, pathname)}\`.`;
	}
	for (const file of files) {
		if (!COMPONENT_ENDINGS.has(extname(file))) continue;
		const page = `${file.slice(0, -extname(file).length)}.tsui`;
		const route = onlyRoute(page);
		if (route && matchRouteManifest(pathname, { routes: [route], statusPages: {} }))
			return `\`${file}\` is not a page. Pages end in \`.tsui\`, \`.mdx\` or \`.md\`; rename it to \`${page}\`.`;
	}
	return undefined;
}

function onlyRoute(file: string) {
	try {
		return buildRouteManifestFromFileIds([file]).routes[0];
	} catch {
		return undefined;
	}
}

// The file's own path with each fixed part spelled as the address spells it: `Shop.tsui`, or the whole path when a folder changes too.
function spelledAs(file: string, pathname: string): string {
	const wanted = pathname.split('/').slice(1);
	const parts = file.split('/').slice(1);
	const spelled = parts.map((part, index) => {
		const ending = index === parts.length - 1 ? extname(part) : '';
		const name = part.slice(0, part.length - ending.length);
		return name.toLowerCase() === wanted[index]?.toLowerCase() ? wanted[index] + ending : part;
	});
	const folderChanges = spelled.slice(0, -1).some((part, index) => part !== parts[index]);
	return folderChanges ? join('pages', ...spelled) : basename(spelled.join('/'));
}
