import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type BrowserContext } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// The fixture's middleware sends a nonce policy (script-src 'self' 'nonce-…', no 'unsafe-inline') when the policy cookie is set.

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let server: BuiltServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-csp-nonce-'));
	await cp(resolve(import.meta.dirname, '../fixtures/csp-nonce-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	await buildFixture({ root });
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	browser = await launchBrowser(chromium);
});

afterAll(async () => {
	await browser?.close();
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

async function visitor(
	policy: boolean,
): Promise<{ context: BrowserContext; violations: () => string[] }> {
	const context = await browser!.newContext();
	if (policy) await context.addCookies([{ name: 'policy', value: 'nonce', url: server!.origin }]);
	const seen: string[] = [];
	await context.exposeBinding('__violation', (_source, line: string) => void seen.push(line));
	await context.addInitScript(() =>
		document.addEventListener('securitypolicyviolation', (event) =>
			(window as unknown as { __violation: (line: string) => void }).__violation(
				`${location.pathname} ${event.effectiveDirective} ${event.blockedURI}`,
			),
		),
	);
	return { context, violations: () => seen };
}

test('under a nonce policy set by middleware, a streamed page shows its late content and resumes, and its links load fresh documents that do too', async () => {
	const { context, violations } = await visitor(true);
	const page = await context.newPage();
	const response = await page.goto(`${server!.origin}/streamed`);
	expect(response!.headers()['content-security-policy']).toContain("'nonce-");

	await expect.poll(() => page.locator('[data-report]').textContent()).toBe('report ready');
	expect(await page.locator('[data-pending]').count()).toBe(0);
	await page.click('[data-press]');
	await expect.poll(() => page.locator('[data-press]').textContent()).toBe('pressed 1');

	await page.click('[data-to-home]');
	await expect.poll(() => page.locator('h1').textContent()).toBe('Home');
	await page.click('[data-press]');
	await expect.poll(() => page.locator('[data-press]').textContent()).toBe('pressed 1');

	await page.click('[data-to-streamed]');
	await expect.poll(() => page.locator('[data-report]').textContent()).toBe('report ready');
	await page.click('[data-press]');
	await expect.poll(() => page.locator('[data-press]').textContent()).toBe('pressed 1');

	expect(violations()).toEqual([]);
	await context.close();
});

test('under a nonce policy, a press made before the page resumes is replayed once it does', async () => {
	const { context, violations } = await visitor(true);
	const page = await context.newPage();
	let holding = true;
	const held: Array<() => void> = [];
	await page.route('**/*.js', async (route) => {
		if (holding) await new Promise<void>((go) => held.push(go));
		await route.continue();
	});
	await page.goto(`${server!.origin}/`, { waitUntil: 'commit' });
	await page.waitForSelector('[data-press]');
	await page.click('[data-press]', { noWaitAfter: true });
	holding = false;
	for (const go of held.splice(0)) go();

	await expect.poll(() => page.locator('[data-press]').textContent()).toBe('pressed 1');
	expect(violations()).toEqual([]);
	await context.close();
});

test('a page served without a policy carries no nonce attribute', async () => {
	const { context } = await visitor(false);
	const page = await context.newPage();
	const response = await page.goto(`${server!.origin}/streamed`);
	expect(response!.headers()['content-security-policy']).toBeUndefined();
	await expect.poll(() => page.locator('[data-report]').textContent()).toBe('report ready');
	expect(await page.locator('[nonce]').count()).toBe(0);
	await context.close();
});
