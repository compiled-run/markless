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
		// pnpm rewrites pnpm-workspace.yaml in its own layout whenever it records a setting.
		ignorePatterns: ['pnpm-workspace.yaml'],
	},
});
