import { markless } from '@markless/core/vite';
import { playwright } from 'vite-plus/test/browser-playwright';
import { defineProject } from 'vitest/config';
import { testSSR } from '../../src/ssr-plugin.ts';

// Its own root: a dev server compiles every .tsui file under its root before the first page, and the package holds hundreds.
export default defineProject({
	root: import.meta.dirname,
	plugins: [testSSR(), markless()],
	test: {
		include: ['*.test.ts'],
		browser: {
			enabled: true,
			headless: true,
			provider: playwright(),
			instances: [{ browser: 'chromium' }],
		},
	},
});
