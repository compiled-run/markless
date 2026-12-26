import { rm } from 'node:fs/promises';
import { chromium, type Browser } from '@playwright/test';
import { join } from 'pathe';
import { afterAll, beforeAll, expect } from 'vitest';
import { launchBrowser } from '../../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../../scripts/test-utils/built-server.ts';
import type { FoundDefects } from './shared-app.ts';
import { buildProduction, runtimeSwitches, visitPage, writeSharedApp } from './write-shared-app.ts';

/** Builds one production app from `sets` for the calling test file, serves it, and declares every set's tests on it. */
export function serveFoundDefects(prefix: string, sets: readonly FoundDefects[]): { root(): string } {
	let root: string;
	let browser: Browser;
	let app: BuiltServer;

	beforeAll(async () => {
		root = await writeSharedApp(prefix, sets);
		await buildProduction(root);
		// The widgets' own state must work without this runtime, so no page here may switch it on.
		expect((await runtimeSwitches(root)).__MARKLESS_ARM_WIDGETS__).toBe('false');
		browser = await launchBrowser(chromium);
		app = await startBuiltServer(join(root, '.output/server/index.mjs'), {
			env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
		});
	}, 240_000);

	afterAll(async () => {
		await app?.close('SIGKILL');
		await browser?.close();
		if (root) await rm(root, { recursive: true, force: true });
	}, 60_000);

	for (const set of sets)
		set.tests({
			origin: () => app.origin,
			browser: () => browser,
			visit: (path, run) => visitPage(browser, app.origin, path, run),
		});
	return { root: () => root };
}
