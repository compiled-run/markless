import { defineConfig, type Plugin } from 'vite';
import { markless } from '@markless/bundler/vite';

// The bundler reports plugin timings only for a build of about 3 s or more (2.0 s here stays silent, 2.5 s reports).
const slowCallback: Plugin = {
	name: 'fixture:slow-callback',
	buildStart() {
		const until = performance.now() + 3000;
		while (performance.now() < until);
	},
};

export default defineConfig({ plugins: [slowCallback, markless()] });
