import type { InlineConfig, Plugin } from 'vite';

// @async/witness waits for the watcher's "ready" before a box starts, and Vite's stand-in for a watcher that is off never says it.
const readyWithoutWatcher: Plugin = {
	name: 'markless:ready-without-watcher',
	configureServer({ watcher }) {
		watcher.on('newListener', (event: string, listener: () => void) => {
			if (event === 'ready') queueMicrotask(listener);
		});
	},
};

/** A box's dev server config with file watching off. */
export function unwatched(config: InlineConfig): InlineConfig {
	return {
		...config,
		server: { ...config.server, watch: null },
		plugins: [...(config.plugins ?? []), readyWithoutWatcher],
	};
}
