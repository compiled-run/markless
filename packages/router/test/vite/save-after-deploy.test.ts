import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { PAGE_BUILD_ATTRIBUTE, PAGE_VALUES_HEADER } from '../../../web/src/fns/page-values-protocol.ts';
import { buildFixture } from '../support/fixture-build.ts';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const fixture = resolve(import.meta.dirname, '../fixtures/server-boundary-app');
const env = { PATH: process.env.PATH, HOST: '127.0.0.1', VENDOR_API_KEY: 'key' };
const roots: string[] = [];

/** The page as it was built, with `edit` made to its source first. */
async function build(edit: (source: string) => string) {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-save-after-deploy-')));
	roots.push(root);
	await cp(fixture, root, { recursive: true, filter: (source) => !source.startsWith(join(fixture, 'cases')) });
	const source = await readFile(join(fixture, 'cases/server-read-with-save.tsrx'), 'utf8');
	await writeFile(join(root, 'pages/orders.tsrx'), edit(source));
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(join(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	await writeFile(
		join(root, 'vendor/fake-pool/package.json'),
		JSON.stringify({ name: 'fake-pool', type: 'module', exports: './index.js' }),
	);
	await symlink(join(root, 'vendor/fake-pool'), join(root, 'node_modules/fake-pool'), 'dir');
	await buildFixture({ root });
	return join(root, '.output/server/index.mjs');
}
const changed = (from: string, to: string) => (source: string) => {
	if (!source.includes(from)) throw new Error(`the page no longer says ${from}`);
	return source.replace(from, to);
};

let builds: { readonly old: string; readonly text: string; readonly wiring: string };
beforeAll(async () => {
	const [old, text, wiring] = await Promise.all([
		build((source) => source),
		build(changed("{'Add'}", "{'Add a row'}")),
		build(changed('<p data-count>{rows.length}</p>', '<p data-first>{rows[0]}</p><p data-count>{rows.length}</p>')),
	]);
	builds = { old, text, wiring };
});
afterAll(() => Promise.all(roots.map((root) => rm(root, { recursive: true, force: true }))));

/** One address whose build is replaced by `deploy`; `cached` documents keep coming from the first build, as from a cache. */
async function site({ cached = false } = {}) {
	const first = await startBuiltServer(builds.old, { env });
	let current = first;
	const running = [first];
	const front: Server = createServer((asked, answer) => {
		const page = asked.method === 'GET' && asked.url === '/orders';
		const { port } = new URL(cached && page ? first.origin : current.origin);
		asked.pipe(
			request({ host: '127.0.0.1', port, method: asked.method, path: asked.url, headers: asked.headers }, (served) => {
				answer.writeHead(served.statusCode!, served.headers);
				served.pipe(answer);
			}),
		);
	});
	await new Promise<void>((ready) => front.listen(0, '127.0.0.1', ready));
	return {
		origin: `http://127.0.0.1:${(front.address() as AddressInfo).port}`,
		async deploy(entry: string) {
			current = await startBuiltServer(entry, { env });
			running.push(current);
		},
		async close() {
			front.closeAllConnections();
			front.close();
			await Promise.all(running.map((server) => server.close('SIGKILL')));
		},
	};
}

async function openThenDeploy(entry: string, options?: { cached: boolean }) {
	const served = await site(options);
	const browser = await launchBrowser(chromium);
	const tab = await browser.newPage();
	const errors: string[] = [];
	tab.on('pageerror', (error) => errors.push(error.message));
	await tab.goto(`${served.origin}/orders`);
	await tab.waitForLoadState('networkidle');
	await served.deploy(entry);
	const requests: string[] = [];
	tab.on('request', (sent) => {
		if (!['fetch', 'document'].includes(sent.resourceType())) return;
		const values = sent.headers()[PAGE_VALUES_HEADER] !== undefined;
		requests.push(`${sent.method()} ${values ? 'values' : sent.resourceType()}`);
	});
	return {
		tab,
		errors,
		requests,
		async close() {
			await browser.close();
			await served.close();
		},
	};
}

test('a save after a deploy that changed the page is sent once, and the new page is loaded once to show it', async () => {
	const page = await openThenDeploy(builds.wiring);
	try {
		await page.tab.click('[data-save]');
		await expect.poll(() => page.tab.textContent('[data-first]', { timeout: 5000 })).toContain('row 1');
		expect(await page.tab.textContent('[data-count]')).toBe('1');
		await page.tab.waitForLoadState('networkidle');
		expect(page.requests).toEqual(['POST fetch', 'GET values', 'GET document']);
		page.requests.length = 0;
		await page.tab.click('[data-save]');
		await expect.poll(() => page.tab.textContent('[data-count]')).toBe('2');
		expect(page.requests).toEqual(['POST fetch', 'GET values']);
		expect(page.errors).toEqual([]);
	} finally {
		await page.close();
	}
});

test('a save after a deploy that changed only text updates the page in place', async () => {
	const page = await openThenDeploy(builds.text);
	try {
		await page.tab.click('[data-save]');
		await expect.poll(() => page.tab.textContent('[data-count]')).toBe('1');
		expect(page.requests).toEqual(['POST fetch', 'GET values']);
		expect(page.errors).toEqual([]);
	} finally {
		await page.close();
	}
});

test('a cache that still holds the old page is asked for it once, not at every save', async () => {
	const page = await openThenDeploy(builds.wiring, { cached: true });
	try {
		await page.tab.click('[data-save]');
		await expect.poll(() => page.requests).toEqual(['POST fetch', 'GET values', 'GET document']);
		await page.tab.waitForLoadState('networkidle');
		page.requests.length = 0;
		await page.tab.click('[data-save]');
		await expect.poll(() => page.tab.textContent('[data-count]')).toBe('2');
		expect(page.requests).toEqual(['POST fetch', 'GET values']);
		expect(page.errors).toEqual([]);
	} finally {
		await page.close();
	}
});

test('a page moved to in place names its build, and a page that asks for nothing names none', async () => {
	const served = await site();
	try {
		const html = async (path: string) => (await fetch(served.origin + path)).text();
		expect(await html('/orders')).toContain(` ${PAGE_BUILD_ATTRIBUTE}="`);
		expect(await html('/_markless/fragment/orders')).toContain(` ${PAGE_BUILD_ATTRIBUTE}="`);
		expect(await html('/')).not.toContain(PAGE_BUILD_ATTRIBUTE);
	} finally {
		await served.close();
	}
});
