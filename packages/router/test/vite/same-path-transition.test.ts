import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';

// A navigation that changes only the query is the page changing its own state: the CSS transitions it starts are the author's.

vi.setConfig({ testTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let browser: Browser | undefined;
let server: BuiltServer | undefined;

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-same-path-transition-')));
	await cp(resolve(import.meta.dirname, '../fixtures/same-path-transition-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	await buildFixture({ root });
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	browser = await launchBrowser(chromium);
}, 240_000);

afterAll(async () => {
	await browser?.close();
	server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

async function open(path: string): Promise<{ page: Page; errors: string[] }> {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(`${server!.origin}${path}`);
	await page.waitForLoadState('networkidle');
	return { page, errors };
}

test('a transition a same-path navigation starts runs to its end', async () => {
	const { page, errors } = await open('/drawer');
	await page.evaluate(() => {
		const seen: string[] = [];
		(globalThis as { __seen?: string[] }).__seen = seen;
		for (const type of ['transitionrun', 'transitioncancel', 'transitionend'])
			document.addEventListener(type, () => seen.push(type));
	});
	await page.click('[data-open]');
	await page.waitForFunction(() => location.search === '?open=1');
	await page.waitForFunction(() => (globalThis as { __seen?: string[] }).__seen!.length >= 2, undefined, { timeout: 3_000 });
	expect(await page.evaluate(() => (globalThis as { __seen?: string[] }).__seen)).toEqual(['transitionrun', 'transitionend']);
	expect(errors).toEqual([]);
	await page.close();
});
