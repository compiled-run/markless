import { normalizePath, type Plugin, type ViteDevServer } from 'vite';
import type { PageServerHandlersState } from './nitro-page-server-handlers.ts';

type ScannedHandlers = NonNullable<PageServerHandlersState['nitro']>['scannedHandlers'];

/** Routes the server's requests to these handler files from the next request, as Nitro's own rescan does a moment later. */
export function routeHandlers(
	server: ViteDevServer,
	state: PageServerHandlersState,
	change: (handlers: ScannedHandlers) => ScannedHandlers,
) {
	const { nitro } = state;
	const environment = server.environments.nitro;
	if (!environment || !nitro) return;
	const before = nitro.scannedHandlers;
	const handlers = change(before);
	if (handlers.length === before.length && handlers.every((handler, at) => handler === before[at]))
		return;
	nitro.scannedHandlers = handlers;
	nitro.routing.sync();
	environment.moduleGraph.invalidateAll();
	environment.hot.send({ type: 'full-reload' });
}

/** Nitro rescans its handler files a moment after one is deleted; until then its route would import the missing file and answer 500. */
export function removedHandlersPlugin(state: PageServerHandlersState): Plugin {
	return {
		name: 'markless-router:removed-handlers',
		apply: 'serve',
		configureServer(server) {
			server.watcher.on('unlink', (path) => {
				const file = normalizePath(path);
				routeHandlers(server, state, (handlers) =>
					handlers.filter(({ handler }) => handler !== file),
				);
			});
		},
	};
}
