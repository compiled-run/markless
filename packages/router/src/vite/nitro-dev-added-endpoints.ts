import type { Plugin } from 'vite';
import { listFiles } from '@markless/bundler/rolldown';
import { join, normalize, relative } from 'pathe';
import { parseURL, withoutBase } from 'ufo';
import { API_DIR, requestFileRoute } from '../request-files.ts';
import type { PageServerHandlersState } from './nitro-page-server-handlers.ts';
import { routeHandlers } from './nitro-removed-handlers.ts';

const API_BASE = '/api';
// Nitro reads more from other names, such as `(group)/` and `.dev`; those wait for its own scan.
const PLAIN_ADDRESS = /^(?:\/(?:[\w$-]+|\[(?:\.\.\.)?[\w$]+\]))+$/;

/** The handler Nitro's scan makes of an endpoint file. */
function endpointHandler(root: string, file: string) {
	const endpoint = requestFileRoute(file);
	if (endpoint.kind !== 'api' || !PLAIN_ADDRESS.test(endpoint.route.pattern)) return undefined;
	return {
		handler: join(root, file),
		lazy: true,
		route: endpoint.route.pattern
			.replace(/\[\.\.\.([\w$]+)\]/g, ':$1(.*)')
			.replace(/\[([\w$]+)\]/g, ':$1'),
		...(endpoint.method !== 'all' && { method: endpoint.method }),
	};
}

/** A system reports a new or deleted file seconds late, or never, so a request for an endpoint looks in `api` first. */
export function devAddedEndpointsPlugin(state: PageServerHandlersState): Plugin {
	return {
		name: 'markless-router:dev-added-endpoints',
		apply: 'serve',
		async configureServer(server) {
			const { config, middlewares, watcher } = server;
			const { root } = config;
			const endpoints = async () =>
				(await listFiles(join(root, API_DIR))).map((file) => join(API_DIR, file));
			// The endpoint files of the last look. A reported new file is not among them: Nitro routes it a moment later.
			let known = new Set(await endpoints());
			watcher.on('unlink', (path) => known.delete(relative(root, normalize(path))));

			const lookForChanges = async () => {
				const { apiDir = API_DIR, apiBaseURL = API_BASE, ignore = [] } = state.nitro?.options ?? {};
				// Which files these leave out or move is for Nitro's own scan to say.
				if (apiDir !== API_DIR || apiBaseURL !== API_BASE || ignore.length > 0) return;
				const before = new Set(known);
				const listed = new Set(await endpoints());
				known = listed;
				const added = [...listed].filter((file) => !before.has(file));
				const removed = [...before].filter((file) => !listed.has(file));
				if (added.length === 0 && removed.length === 0) return;
				const gone = new Set(removed.map((file) => join(root, file)));
				routeHandlers(server, state, (handlers) => {
					const scanned = new Set(handlers.map(({ handler }) => handler));
					return [
						...handlers.filter(({ handler }) => !gone.has(handler)),
						...added.flatMap((file) => {
							const handler = endpointHandler(root, file);
							return handler && !scanned.has(handler.handler) ? [handler] : [];
						}),
					];
				});
			};

			let looked = Promise.resolve();
			middlewares.use((req, _res, next) => {
				const folder = state.nitro?.options?.baseURL ?? '/';
				// Vite's `base` moves browser files only.
				const path = withoutBase(parseURL(req.url).pathname, folder);
				if (path !== API_BASE && !path.startsWith(`${API_BASE}/`)) return next();
				looked = looked
					.then(lookForChanges)
					.catch((error) => config.logger.error(String(error), { timestamp: true }));
				void looked.then(() => next());
			});
		},
	};
}
