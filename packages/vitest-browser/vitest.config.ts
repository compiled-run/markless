import { markless } from '@markless/core/vite';
import { playwright } from 'vite-plus/test/browser-playwright';
import type { Plugin } from 'vite';
import { defineProject } from 'vitest/config';
import type { BrowserCommand } from 'vitest/node';
import { noErrorOverlay } from '../../scripts/test-utils/no-error-overlay.ts';
import { executedModulesPlugin } from '../bundler/test-support/executed-modules-plugin.ts';
import { testSSR } from './src/ssr-plugin.ts';

// A module whose file name starts `served-late-` is served 1.5 s late, the way a cold runner serves a page's later code.
function servedLateModules(): Plugin {
	return {
		name: 'markless-test:served-late-modules',
		configureServer(server) {
			server.middlewares.use((request, _response, next) => {
				if (request.url?.includes('/served-late-')) setTimeout(next, 1500);
				else next();
			});
		},
	};
}

// Off-page coordinates so no element, in any tester frame, sits under the mouse.
const parkPointer: BrowserCommand<[]> = async ({ page }) => {
	await page.mouse.move(-1, -1);
};

// Slows the page's main thread the way a loaded CI runner does, so a timing race shows on every run.
// The session stays attached: detaching it drops the throttle.
const cpuSessions = new WeakMap<object, Promise<{ send(method: string, params: object): Promise<unknown> }>>();
const throttleCpu: BrowserCommand<[rate: number]> = async ({ page }, rate) => {
	if (!cpuSessions.has(page)) cpuSessions.set(page, page.context().newCDPSession(page));
	await (await cpuSessions.get(page)!).send('Emulation.setCPUThrottlingRate', { rate });
};

const asked = new Map<string, Promise<void>>();

// Serves modules whose URL holds `part` late, the way a first visit finds them cold; 0 ms ends it.
const serveLate: BrowserCommand<[part: string, ms: number]> = async ({ page }, part, ms) => {
	const matches = `**/*${part}*`;
	await page.unroute(matches);
	if (ms > 0) {
		const { promise, resolve: ask } = Promise.withResolvers<void>();
		asked.set(part, promise);
		await page.route(matches, async (route) => {
			ask();
			await new Promise((resolve) => setTimeout(resolve, ms));
			await route.continue();
		});
	}
};

// Waits until the page has asked for a module `serveLate` holds back.
const askedForLate: BrowserCommand<[part: string]> = async (_context, part) => asked.get(part);

// Browser test project for @markless/vitest-browser. Runs the CSR + SSR
// resume harness tests in a real headless Chromium through the vite-plus
// playwright provider. The markless plugin compiles .tsui fixtures; testSSR
// rewrites string and first-flush streaming markers into SSR browser commands.
export default defineProject({
	plugins: [testSSR(), executedModulesPlugin(), markless(), noErrorOverlay(), servedLateModules()],
	test: {
		name: 'browser',
		include: ['browser/**/*.test.ts'],
		setupFiles: ['./browser/support/park-pointer.ts'],
		globalSetup: ['../../scripts/test-utils/run-temp-dir.ts', './browser/element-address/generate.ts'],
		// Serial on purpose: 136 files sharing one dev server push cold demand-loaded
		// symbol modules past the 1000ms poll ceiling (green 2/2 serial, ~9 red parallel).
		fileParallelism: false,
		// A test is a chain of short waits; Vitest's 50 ms step was about a quarter of the slowest files' time.
		expect: { poll: { interval: 10 } },
		browser: {
			enabled: true,
			headless: true,
			provider: playwright(),
			instances: [{ browser: 'chromium' }],
			commands: { parkPointer, serveLate, askedForLate, throttleCpu },
		},
	},
});
