import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'pathe';
import { chromium, firefox, webkit, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { dialogFocus } from './found-defects/dialog-focus.ts';
import { libraryFields } from './found-defects/typing/library-fields.ts';
import { numberFields } from './found-defects/typing/number-fields.ts';
import { refilledFields } from './found-defects/typing/refilled-fields.ts';
import { refusedCallbacks } from './found-defects/typing/refused-callbacks.ts';
import { refusedChoices } from './found-defects/typing/refused-choices.ts';
import { refusedInRows } from './found-defects/typing/refused-in-rows.ts';
import { buildProduction, visitPage, writeSharedApp } from './found-defects/write-shared-app.ts';

// Real keys and presses in a production build, in each browser engine: they differ in what a field's `value` says, where a write leaves the caret and what a press focuses.

vi.setConfig({ testTimeout: 60_000 });

let root: string;
let app: BuiltServer;

beforeAll(async () => {
	root = await writeSharedApp('markless-typing-into-fields-', [libraryFields, numberFields, dialogFocus, refusedChoices, refusedCallbacks, refusedInRows, refilledFields]);
	await buildProduction(root);
	app = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}, 240_000);

afterAll(async () => {
	await app?.close('SIGKILL');
	if (root) await rm(root, { recursive: true, force: true });
}, 60_000);

describe.each([
	['chromium', chromium],
	...(existsSync(firefox.executablePath()) ? [['firefox', firefox] as const] : []),
	['webkit', webkit],
] as const)('%s', (_name, engine) => {
	let browser: Browser;
	beforeAll(async () => {
		browser = await launchBrowser(engine);
	}, 60_000);
	afterAll(async () => {
		await browser?.close();
	});
	const served = {
		origin: () => app.origin,
		browser: () => browser,
		visit: (path: string, run: (page: Page) => Promise<void>) => visitPage(browser, app.origin, path, run),
	};
	libraryFields.tests(served);
	numberFields.tests(served);
	dialogFocus.tests(served);
	refusedChoices.tests(served);
	refusedCallbacks.tests(served);
	refusedInRows.tests(served);
	refilledFields.tests(served);
});
