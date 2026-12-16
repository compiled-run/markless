import reylo from 'reylo/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [reylo()],
	test: {
		globalSetup: ['test/support/global-setup.ts'],
		setupFiles: ['test/support/each-file.ts'],
		projects: [
			{
				extends: true,
				test: { name: 'server', include: ['test/*.test.ts'] },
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
