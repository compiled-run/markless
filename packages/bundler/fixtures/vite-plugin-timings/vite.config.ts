import { defineConfig, type Plugin } from 'vite';
import { markless } from '@markless/bundler/vite';
import { bundlerCheck } from './bundler-check.ts';

// Long enough to pass the notice's share of the build on a machine that builds slowly.
const slowCallback: Plugin = {
	name: 'fixture:slow-callback',
	buildStart() {
		const until = performance.now() + 3000;
		while (performance.now() < until);
	},
};

export default defineConfig({ plugins: [slowCallback, bundlerCheck, markless()] });
