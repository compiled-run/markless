// Writes the page's press listener (components/docs/sound.ts) to its own content-named file, which the navbar loads async.
import type { Plugin } from 'vite';
import { PRESS_FILE, pressScript } from '../components/docs/sound.ts';

export function pressScriptFile(): Plugin {
	let base = '/';
	return {
		name: 'compiled-website:press-script',
		// Ahead of the router, whose dev middleware answers every other path.
		enforce: 'pre',
		configResolved(config) {
			base = config.base;
		},
		configureServer(server) {
			server.middlewares.use((req, res, next) => {
				// The config's copy of sound.ts stringifies the listener differently from the page's, so their content names differ in dev.
				const path = (req.url ?? '').split('?', 1)[0]!;
				if (!path.startsWith(`${base}assets/press-`) || !path.endsWith('.js')) return next();
				res.setHeader('content-type', 'text/javascript; charset=utf-8');
				res.end(pressScript);
			});
		},
		generateBundle() {
			if (this.environment?.config.consumer !== 'client') return;
			this.emitFile({ type: 'asset', fileName: PRESS_FILE, source: pressScript });
		},
	};
}
