import { markless } from '@markless/core/vite';
import { playwright } from 'vite-plus/test/browser-playwright';
import type { Plugin } from 'vite';
import { defineProject } from 'vitest/config';
import type { BrowserCommand } from 'vitest/node';
import { executedModulesPlugin } from '../bundler/test-support/executed-modules-plugin.ts';
import { testSSR } from './src/ssr-plugin.ts';

// A refused fixture's error overlay covers the shared tester page for every later file;
// the browser server forces `hmr: false`, so `hmr.overlay` cannot turn it off.
function noErrorOverlay(): Plugin {
	return {
		name: 'markless-test:no-error-overlay',
		configureServer(server) {
			const hot = server.environments.client.hot;
			const send = hot.send.bind(hot) as (...args: unknown[]) => void;
			hot.send = ((...args: unknown[]) => {
				const payload = args[0] as { readonly type?: unknown } | string | undefined;
				if (typeof payload === 'object' && payload?.type === 'error') return;
				send(...args);
			}) as typeof hot.send;
		},
	};
}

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

// Serves modules whose URL holds `part` late, the way a first visit finds them cold; 0 ms ends it.
const serveLate: BrowserCommand<[part: string, ms: number]> = async ({ page }, part, ms) => {
	const matches = `**/*${part}*`;
	await page.unroute(matches);
	if (ms > 0)
		await page.route(matches, async (route) => {
			await new Promise((resolve) => setTimeout(resolve, ms));
			await route.continue();
		});
};

// Browser test project for @markless/vitest-browser. Runs the CSR + SSR
// resume harness tests in a real headless Chromium through the vite-plus
// playwright provider. The markless plugin compiles .tsrx fixtures; testSSR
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
		browser: {
			enabled: true,
			headless: true,
			provider: playwright(),
			instances: [{ browser: 'chromium' }],
			commands: { parkPointer, serveLate, throttleCpu },
		},
	},
});
