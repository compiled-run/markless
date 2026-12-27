import { normalizePath, type Plugin } from 'vite';
import type { PageServerHandlersState } from './nitro-page-server-handlers.ts';

/** Nitro rescans its handler files a moment after one is deleted; until then its route would import the missing file and answer 500. */
export function removedHandlersPlugin(state: PageServerHandlersState): Plugin {
	return {
		name: 'markless-router:removed-handlers',
		apply: 'serve',
		configureServer(server) {
			server.watcher.on('unlink', (path) => {
				const file = normalizePath(path);
				const { nitro } = state;
				const environment = server.environments.nitro;
				if (!environment || !nitro?.scannedHandlers.some(({ handler }) => handler === file))
					return;
				nitro.scannedHandlers = nitro.scannedHandlers.filter(
					({ handler }) => handler !== file,
				);
				nitro.routing.sync();
				environment.moduleGraph.invalidateAll();
				environment.hot.send({ type: 'full-reload' });
			});
		},
	};
}
