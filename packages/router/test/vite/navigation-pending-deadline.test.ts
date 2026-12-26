import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { MARKLESS_NAV_SETTLE_DEADLINE_MS } from '../../src/navigation-timing.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev } from '../support/fixture-dev.ts';

// A click to a page whose data takes 1.5 s swaps that page in showing its @pending arm once the navigation deadline
// has passed, on the dev server as in a build, instead of keeping the leaving page up until the data arrives.

vi.setConfig({ testTimeout: 60_000, hookTimeout: 240_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const LATE_MS = 1500;

async function copyFixture(): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-navigation-pending-')));
	await cp(resolve(import.meta.dirname, '../fixtures/navigation-stream-app'), root, {
		recursive: true,
	});
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	return root;
}

type Served = { readonly origin: string; readonly close: () => Promise<void> };

const servers: Record<string, () => Promise<Served>> = {
	dev: async () => {
		const root = await copyFixture();
		const server = await startFixtureDev(root);
		return {
			origin: server.origin,
			close: async () => {
				await server.close();
				await rm(root, { recursive: true, force: true });
			},
		};
	},
	build: async () => {
		const root = await copyFixture();
		await buildFixture({ root });
		const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
			env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
		});
		return {
			origin: server.origin,
			close: async () => {
				await server.close();
				await rm(root, { recursive: true, force: true });
			},
		};
	},
};

let browser: Browser | undefined;
beforeAll(async () => {
	browser = await launchBrowser(chromium);
});
afterAll(async () => {
	await browser?.close();
});

for (const [name, serve] of Object.entries(servers)) {
	describe(`a slow page on the ${name} server`, () => {
		let served: Served | undefined;
		beforeAll(async () => {
			served = await serve();
		});
		afterAll(async () => {
			await served?.close();
		});

		test('swaps in showing its @pending arm once the navigation deadline has passed', async () => {
			const warm = await browser!.newPage();
			// Loads the destination's code once, so the swap below waits only on its data.
			await warm.goto(served!.origin + '/late');
			await warm.locator('[data-answer]').waitFor();
			await warm.close();

			const page = await browser!.newPage({ viewport: { width: 800, height: 600 } });
			const errors: string[] = [];
			page.on('pageerror', (error) => errors.push(String(error)));
			await page.goto(served!.origin + '/');
			const timeline = await page.evaluate(
				() =>
					new Promise<{ pending?: number; answer?: number }>((done) => {
						const seen: { pending?: number; answer?: number } = {};
						let clicked = 0;
						const read = () => {
							const late = document.querySelector('[data-page="late"]');
							if (!late) return;
							if (seen.pending === undefined && late.querySelector('[data-pending]'))
								seen.pending = performance.now() - clicked;
							if (late.querySelector('[data-answer]')) {
								seen.answer = performance.now() - clicked;
								done(seen);
							}
						};
						new MutationObserver(read).observe(document, {
							subtree: true,
							childList: true,
						});
						clicked = performance.now();
						(document.querySelector('[data-to-late]') as HTMLElement).click();
					}),
			);
			expect(timeline.pending).toBeDefined();
			expect(timeline.pending!).toBeGreaterThanOrEqual(MARKLESS_NAV_SETTLE_DEADLINE_MS);
			expect(timeline.pending!).toBeLessThan(LATE_MS - 500);
			expect(timeline.answer!).toBeGreaterThanOrEqual(LATE_MS);
			expect(errors).toEqual([]);
			await page.close();
		});
	});
}
