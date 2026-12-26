import type { Plugin } from 'vite';

/**
 * Keeps Vite's error screen out of a browser test server: a page the compiler refuses on purpose
 * would otherwise cover the shared tester page, and take the clicks, of whichever test is open.
 * The browser server forces `hmr: false`, so `hmr.overlay` cannot turn it off.
 */
export function noErrorOverlay(): Plugin {
	return {
		name: 'markless-test:no-error-overlay',
		configureServer(server) {
			const hot = server.environments.client.hot;
			const send = hot.send.bind(hot) as (...args: unknown[]) => void;
			hot.send = ((...args: unknown[]) => {
				const payload = args[0] as { readonly type?: unknown } | string | undefined;
				if (typeof payload === 'object' && payload?.type === 'error') return;
				send(...args);
			}) as typeof hot.send;
		},
	};
}
