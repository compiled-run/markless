import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { FRAGMENT_PATH_PREFIX } from '../../src/vite/fragment-navigation.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// The links in view when a page goes idle are fetched together, so one server answer after load every one of them
// is on hand: on a server taking 400 ms per page, a press then shows its page within 100 ms.

vi.setConfig({ testTimeout: 60_000 });

const ANSWER_MS = 400;
const SHOWN_WITHIN_MS = 100;
const packagesRoot = resolve(import.meta.dirname, '../../..');
let origin = '';
let close: (() => Promise<void>) | undefined;
let browser: Browser;

beforeAll(async () => {
	const root = await mkdtemp(join(tmpdir(), 'markless-idle-links-'));
	await cp(resolve(import.meta.dirname, '../fixtures/idle-links-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	await buildFixture({ root, router: { prefetch: { idle: 'all' } } });
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	origin = server.origin;
	browser = await launchBrowser(chromium);
	close = async () => {
		await browser?.close();
		server.close();
		await rm(root, { recursive: true, force: true });
	};
}, 240_000);

afterAll(async () => {
	await close?.();
});

describe('the links in view after load (chromium, 400 ms server)', () => {
	test('are fetched together, and the one fetched last answers a press made one answer after load', async () => {
		const page = await browser.newPage();
		const errors: string[] = [];
		const started: { readonly path: string; readonly at: number }[] = [];
		let answered = 0;
		page.on('pageerror', (error) => errors.push(String(error)));
		await page.route(`**${FRAGMENT_PATH_PREFIX}/**`, async (route) => {
			const path = new URL(route.request().url()).pathname.slice(FRAGMENT_PATH_PREFIX.length);
			started.push({ path, at: Date.now() });
			await new Promise((done) => setTimeout(done, ANSWER_MS));
			await route.continue().catch(() => {});
			answered++;
		});
		await page.goto(`${origin}/`);

		await expect.poll(() => answered, { timeout: 10_000 }).toBeGreaterThanOrEqual(1);
		await new Promise((done) => setTimeout(done, 150));
		const paths = started.map((fetch) => fetch.path);
		expect(new Set(paths)).toEqual(
			new Set(['/orders', '/crews', '/sites', '/invoices', '/settings']),
		);
		expect(started.at(-1)!.at - started[0]!.at).toBeLessThan(ANSWER_MS / 2);

		const last = paths.at(-1)!;
		const before = started.length;
		const shown = page.evaluate(
			(heading) =>
				new Promise<number>((done) => {
					let at = 0;
					addEventListener('pointerdown', () => (at = performance.now()), {
						capture: true,
						once: true,
					});
					new MutationObserver(() => {
						if (at && document.querySelector('main h1')?.textContent === heading)
							done(performance.now() - at);
					}).observe(document, { subtree: true, childList: true, characterData: true });
				}),
			last.slice(1, 2).toUpperCase() + last.slice(2),
		);
		await page.locator(`[data-to="${last.slice(1)}"]`).click();
		expect(await shown).toBeLessThan(SHOWN_WITHIN_MS);
		expect(started.slice(before).filter((fetch) => fetch.path === last)).toEqual([]);
		expect(errors).toEqual([]);
		await page.close();
	});
});
