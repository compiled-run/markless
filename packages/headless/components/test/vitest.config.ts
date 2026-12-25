import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	root: fileURLToPath(new URL('../../../..', import.meta.url)),
	test: {
		include: ['packages/headless/components/test/**/*.test.ts'],
		typecheck: {
			enabled: true,
			include: ['packages/headless/components/test/**/*.test-d.ts'],
			tsconfig: 'packages/headless/components/test/tsconfig.json',
		},
	},
});
