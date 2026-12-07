import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// Pages a and b import one sheet (.wide then .narrow); pages c and d import another that repeats .wide.
// Page a first imports a sheet of its own whose .narrow the shared sheet overrides.

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let server: BuiltServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-css-pack-order-'));
	await cp(resolve(import.meta.dirname, '../fixtures/css-pack-order-app'), root, {
		recursive: true,
	});
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		await buildFixture({ root });
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	browser = await launchBrowser(chromium);
});

afterAll(async () => {
	await browser?.close();
	server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

async function look(path: string) {
	const page = await browser!.newPage({ viewport: { width: 800, height: 600 } });
	try {
		await page.goto(`${server!.origin}${path}`);
		await page.waitForLoadState('networkidle');
		return await page.evaluate(() => ({
			width: document.getElementById('box')!.getBoundingClientRect().width,
			selectors: [...document.styleSheets].flatMap((sheet) =>
				[...sheet.cssRules].map((rule) => (rule as CSSStyleRule).selectorText),
			),
		}));
	} finally {
		await page.close();
	}
}

test('a page whose own sheet puts .narrow after .wide shows the box narrow', async () => {
	for (const path of ['/a', '/b']) {
		const { width, selectors } = await look(path);
		expect(width, path).toBe(50);
		expect(selectors.filter((selector) => selector === '.narrow'), path).toHaveLength(
			path === '/a' ? 2 : 1,
		);
	}
});

test('a page that imports only .wide links no rule it did not import', async () => {
	for (const path of ['/c', '/d']) {
		const { width, selectors } = await look(path);
		expect(width, path).toBeGreaterThan(50);
		expect(selectors, path).not.toContain('.narrow');
	}
});
