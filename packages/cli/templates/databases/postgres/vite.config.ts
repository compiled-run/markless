import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';
import reylo from 'reylo/vite';
import { defineConfig } from 'vite-plus';

export default defineConfig({
	plugins: [markless(), router(), reylo()],
	test: {
		globalSetup: ['test/support/global-setup.ts'],
		setupFiles: ['test/support/each-file.ts'],
	},
	fmt: {
		useTabs: true,
		tabWidth: 4,
		printWidth: 100,
		singleQuote: true,
	},
});
