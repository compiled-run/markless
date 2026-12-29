import { join } from 'pathe';
import { joinURL, parseURL } from 'ufo';
import { listFiles, readTextFiles } from '@markless/bundler/rolldown';
import {
	buildRouteManifestFromFileIds,
	manifestUnderBase,
	matchRouteManifest,
	type RouteManifest,
} from '../route-manifest.ts';
import { FRAGMENT_PATH_PREFIX } from './fragment-navigation.ts';
import { NOT_FOUND_FILE } from './not-found-file.ts';

interface StaticRoute {
	readonly route: string;
	readonly fileName?: string;
	readonly contents?: string;
	skip?: boolean;
	error?: { readonly status?: number };
}

interface StaticPagesNitro {
	readonly options: {
		readonly preset?: string;
		readonly static?: boolean;
		readonly baseURL: string;
		readonly output: { readonly publicDir: string };
		readonly prerender?: {
			readonly crawlLinks?: boolean;
			readonly ignore?: readonly unknown[];
		};
		readonly routeRules: Readonly<Record<string, { readonly prerender?: boolean }>>;
	};
	readonly logger: { warn(message: string): void };
	readonly hooks: {
		hook(name: 'prerender:routes', handler: (routes: Set<string>) => Promise<void>): unknown;
		hook(
			name: 'prerender:generate' | 'prerender:route',
			handler: (route: StaticRoute) => void,
		): unknown;
		hook(name: 'prerender:done', handler: () => void): unknown;
	};
}

/** A static build writes the app's 404 page as the file its host sends for an unknown address, and names each page it could not write. */
export function staticPagesModule(root: string, mode: 'path' | 'hash' = 'path') {
	return {
		name: 'markless-router:static-pages',
		async setup({ options, logger, hooks }: StaticPagesNitro) {
			if (!options.static || options.preset === 'nitro-prerender') return;
			const files = await listFiles(join(root, 'pages')).catch(() => []);
			const manifest = manifestUnderBase(
				buildRouteManifestFromFileIds(files.map((file) => join('pages', file))),
				options.baseURL,
			);
			const { notFound } = manifest.statusPages;
			const failures = new Map<string, string>();
			const written = new Set<string>();
			let ownNotFoundFile = false;

			hooks.hook('prerender:routes', async (routes) => {
				if (!notFound) return;
				const file = join(options.output.publicDir, NOT_FOUND_FILE);
				ownNotFoundFile = (await readTextFiles([file])).has(file);
				if (ownNotFoundFile) return;
				// Nitro starts its crawl at the home page only when nothing else is asked for.
				if (routes.size === 0 && options.prerender?.crawlLinks) routes.add('/');
				routes.add(NOT_FOUND_FILE);
			});
			hooks.hook('prerender:generate', (route) => {
				if (notFound && route.route === NOT_FOUND_FILE && route.error?.status === 404)
					delete route.error;
				// Nitro would write the empty body of a redirect as an empty file at the page's address.
				if (
					pageFile(route.route, options.baseURL, manifest) &&
					!route.error &&
					!route.contents
				)
					route.skip = true;
			});
			hooks.hook('prerender:route', ({ route, error, skip, contents }) => {
				const file = pageFile(route, options.baseURL, manifest);
				if (!file) return;
				if (!error && !skip) written.add(file);
				else if (error)
					failures.set(file, `${route} answered ${error.status ?? 'with an error'}`);
				else if (!contents)
					failures.set(file, `${route} answered without a page, as a redirect does`);
			});
			// Every page of a hash-routed app opens from the home page's file.
			if (mode === 'hash') return;
			hooks.hook('prerender:done', () => {
				const pages = manifest.routes.map(({ file, pattern, params }) => ({
					file,
					why:
						params.length > 0
							? `no page links to an address of ${pattern}`
							: `no page links to ${pattern}`,
				}));
				const switchedOff =
					(options.prerender?.ignore?.length ?? 0) > 0 ||
					Object.values(options.routeRules).some((rule) => rule.prerender === false);
				const left = pages
					.filter(({ file }) => !written.has(file))
					.map(({ file, why }) => ({
						file,
						why:
							failures.get(file) ??
							(switchedOff
								? `${why}, or the app's prerender settings leave it out`
								: why),
					}));
				if (notFound && !ownNotFoundFile && !written.has(notFound))
					left.push({
						file: notFound,
						why: failures.get(notFound) ?? 'it was not written',
					});
				if (left.length > 0) logger.warn(leftOutMessage(left));
			});
		},
	};
}

function pageFile(address: string, baseURL: string, manifest: RouteManifest): string | undefined {
	if (address === NOT_FOUND_FILE) return manifest.statusPages.notFound;
	if (address.startsWith(`${FRAGMENT_PATH_PREFIX}/`)) return undefined;
	return matchRouteManifest(joinURL(baseURL, parseURL(address).pathname), manifest)?.route.file;
}

function leftOutMessage(left: readonly { readonly file: string; readonly why: string }[]): string {
	return [
		`This static build left out ${left.length === 1 ? 'a page' : `${left.length} pages`}:`,
		...left.map(({ file, why }) => `- ${file}: ${why}`),
		'A page nothing links to is written when its address is in `nitro.prerender.routes`. A page that needs a visitor or a server needs a host that runs one.',
	].join('\n');
}
