import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

// middleware/2-guard.ts throws for some addresses; its message names a value no visitor may see.

vi.setConfig({ testTimeout: 30_000, hookTimeout: 120_000 });

const SECRET = 'secret-7c1';
const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let built: BuiltServer | undefined;
let dev: FixtureDevServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-middleware-error-')));
	await cp(resolve(import.meta.dirname, '../fixtures/middleware-error-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await buildFixture({ root });
	built = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	dev = await startFixtureDev(root);
	browser = await launchBrowser(chromium);
});

afterAll(async () => {
	await browser?.close();
	await dev?.close();
	await built?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

test.each(['/broken', '/?broken', '/no-such-page?broken'])(
	'built: an error in middleware for %s answers with pages/500.tsui',
	async (path) => {
		const response = await fetch(`${built!.origin}${path}`);
		expect(response.status).toBe(500);
		expect(response.headers.get('content-type')).toContain('text/html');
		const html = await response.text();
		expect(html).toContain('<h1>Something broke</h1>');
		expect(html).not.toContain(SECRET);
		await built!.waitForOutput(SECRET);
	},
);

test('built: a form sent to a page middleware breaks on gets the page too', async () => {
	const response = await fetch(`${built!.origin}/broken`, { method: 'POST', body: new URLSearchParams({ a: '1' }) });
	expect(response.status).toBe(500);
	expect(await response.text()).toContain('<h1>Something broke</h1>');
});

test('built: an endpoint keeps its JSON answer', async () => {
	const response = await fetch(`${built!.origin}/api/broken`);
	expect(response.status).toBe(500);
	expect(await response.json()).toEqual({ error: true, status: 500, unhandled: true });
});

test('built: a link to it shows pages/500.tsui', async () => {
	const page = await browser!.newPage();
	page.setDefaultTimeout(5_000);
	await page.goto(`${built!.origin}/`);
	await page.waitForLoadState('networkidle');
	await page.getByText('Broken').click();
	await expect.poll(() => page.locator('h1').innerText()).toBe('Something broke');
	expect(new URL(page.url()).pathname).toBe('/broken');
	await page.close();
});

test('built: a request with nothing wrong still answers', async () => {
	const response = await fetch(`${built!.origin}/`);
	expect(response.status).toBe(200);
	expect(await response.text()).toContain('<h1>Home</h1>');
});

test('dev: the error itself shows, with its file', async () => {
	const response = await fetch(`${dev!.origin}/broken`, { headers: { accept: 'text/html' } });
	expect(response.status).toBe(500);
	const html = await response.text();
	expect(html).toContain(SECRET);
	expect(html).toContain('2-guard.ts');
});

test('an endpoint that throws gives the same answer on a dev server and in a build, which leaves its message out', async () => {
	const answers = await Promise.all(
		[built!, dev!].map(async ({ origin }) => {
			const response = await fetch(`${origin}/api/throws`, { method: 'POST' });
			return { status: response.status, statusText: response.statusText, body: (await response.json()) as Record<string, unknown> };
		}),
	);
	const [inBuild, { body: { stack, ...inDev }, ...rest }] = answers as [(typeof answers)[0], (typeof answers)[0]];
	expect(inBuild.body).toEqual({ error: true, status: 500, unhandled: true });
	expect({ ...rest, body: inDev }).toEqual(inBuild);
	expect(String(stack)).toContain('throws.ts');
	await built!.waitForOutput(SECRET);
});
