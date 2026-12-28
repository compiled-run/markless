import { markless } from '@markless/core/vite';
import { playwright } from 'vite-plus/test/browser-playwright';
import { defineConfig } from 'vitest/config';
import { parkPointer } from '../../../../scripts/test-utils/park-pointer.ts';

// Standalone project: the screen-reader lane is not in the root vite.config.ts
// projects list, so `pnpm test:sr` points vitest straight at this file.
export default defineConfig({
	// The package, not this folder: the suites live under ../src beside the
	// components they read, and import their scenarios from there.
	root: new URL('..', import.meta.url).pathname,
	plugins: [markless()],
	test: {
		name: 'ui-sr',
		// Colocated beside each family, the way `<family>.browser.ts` is. The
		// suffix is what separates the lanes: the `ui` browser project takes only
		// `.browser.ts`, and this one only `.sr.ts`.
		include: ['src/**/*.sr.ts'],
		setupFiles: ['./test-support/sr-setup.ts'],
		// Serial like the browser project (same measured contention class: parallel
		// iframes push gesture polls past the ceiling; serial is green and faster).
		fileParallelism: false,
		// Same budget as the ui lane: a first gesture waits on the cold @markless/ui barrel (~3 s measured).
		expect: { poll: { timeout: 5_000 } },
		browser: {
			enabled: true,
			headless: true,
			// CI reads with the runner's own Chrome: one Chromium download per family job failed a different family each run.
			provider: playwright(
				process.env.MARKLESS_SR_BROWSER_CHANNEL
					? { launchOptions: { channel: process.env.MARKLESS_SR_BROWSER_CHANNEL } }
					: undefined,
			),
			screenshotDirectory: 'test/__screenshots__',
			instances: [{ browser: 'chromium' }],
			commands: { parkPointer },
		},
	},
});
