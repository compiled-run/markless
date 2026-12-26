import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';
import { defineConfig } from 'vite-plus';

export default defineConfig({
	plugins: [markless(), router()],
	test: {
		include: ['test/**/*.test.ts'],
		setupFiles: ['test/setup.ts'],
	},
});
