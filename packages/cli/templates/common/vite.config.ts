import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';
import { defineConfig } from 'vite-plus';

export default defineConfig({
	plugins: [markless(), router()],
	test: {
		passWithNoTests: true,
	},
	lint: {
		categories: { correctness: 'error' },
	},
	fmt: {
		useTabs: true,
		tabWidth: 4,
		printWidth: 100,
		singleQuote: true,
		// oxfmt 0.68 ends each page's template with `;`, which the Markless docs do not write,
		// and pnpm rewrites pnpm-workspace.yaml in its own layout whenever it records a setting.
		ignorePatterns: ['**/*.tsui', 'pnpm-workspace.yaml'],
	},
});
