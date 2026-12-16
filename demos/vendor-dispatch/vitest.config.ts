// Separate from vite.config.ts: with the router plugin loaded, Nitro starts in the test process and api-route tests fail.
import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		globalSetup: ['test/support/global-setup.ts'],
		setupFiles: ['test/support/each-file.ts'],
		projects: [
			{
				extends: true,
				test: {
					name: 'server',
					include: ['test/**/*.test.ts'],
					exclude: ['test/pages/**'],
				},
			},
			{
				extends: true,
				test: {
					name: 'pages',
					include: ['test/pages/*.test.ts'],
					globalSetup: ['test/pages/support/build-app.ts'],
					testTimeout: 30_000,
					hookTimeout: 60_000,
				},
			},
		],
	},
});
