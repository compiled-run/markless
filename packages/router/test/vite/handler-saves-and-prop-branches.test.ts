import { rm } from 'node:fs/promises';
import { chromium, type Browser } from '@playwright/test';
import { join } from 'pathe';
import { afterAll, beforeAll, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';
import { attachCallback } from './found-defects/saves-and-branches/attach-callback.ts';
import { propDecidedArm } from './found-defects/saves-and-branches/prop-decided-arm.ts';
import { saveFromArrow } from './found-defects/saves-and-branches/save-from-arrow.ts';
import { widgetPerArm } from './found-defects/saves-and-branches/widget-per-arm.ts';
import { buildProduction, visitPage, writeSharedApp } from './found-defects/write-shared-app.ts';

// One build serves these sets. They stay out of the other found-defects apps, which must not need the runtime for
// shared() state in an @if, which these switch on.

vi.setConfig({ testTimeout: 60_000 });

const sets = [saveFromArrow, propDecidedArm, widgetPerArm, attachCallback];
let root: string;
let browser: Browser;
let app: BuiltServer;
let devRoot: string;
let dev: FixtureDevServer;

beforeAll(async () => {
	root = await writeSharedApp('markless-saves-and-branches-', sets);
	await buildProduction(root);
	browser = await launchBrowser(chromium);
	app = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	devRoot = await writeSharedApp('markless-saves-and-branches-dev-', [saveFromArrow, propDecidedArm]);
	dev = await startFixtureDev(devRoot);
}, 240_000);

afterAll(async () => {
	await app?.close('SIGKILL');
	await dev?.close();
	await browser?.close();
	for (const each of [root, devRoot]) if (each) await rm(each, { recursive: true, force: true });
}, 60_000);

for (const set of sets)
	set.tests({
		origin: () => app.origin,
		browser: () => browser,
		devOrigin: () => dev.origin,
		visit: (path, run) => visitPage(browser, app.origin, path, run),
	});
