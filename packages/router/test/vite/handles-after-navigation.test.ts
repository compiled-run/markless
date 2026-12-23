import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { marklessBuildManifestPath } from '../../../bundler/src/build/build-manifests.ts';
import {
	MARKLESS_BUNDLE_GRAPH,
	MARKLESS_BYTE_ATTRIBUTION,
} from '../../../bundler/src/build/chunking.ts';
import { parseBundleGraph } from '../../../bundler/src/build/preload-plan.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';

// Rows bind an app-scoped element<T[]>() handle; a handler awaits a same-path navigate() that renders the rows anew,
// then reads the handle to give focus back to the row it was opened from.

vi.setConfig({ testTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let browser: Browser | undefined;
let server: BuiltServer | undefined;

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-handles-after-navigation-')));
	await cp(resolve(import.meta.dirname, '../fixtures/handles-after-navigation-app'), root, {
		recursive: true,
	});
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
}, 240_000);

afterAll(async () => {
	await browser?.close();
	server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

async function open(path: string): Promise<{ page: Page; errors: string[]; files: string[] }> {
	const page = await browser!.newPage();
	const errors: string[] = [];
	const files: string[] = [];
	page.on('request', (request) => {
		const pathname = new URL(request.url()).pathname;
		if (pathname.endsWith('.js')) files.push(pathname.split('/').pop()!);
	});
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	await page.goto(`${server!.origin}${path}`);
	await page.waitForLoadState('networkidle');
	return { page, errors, files };
}

const OUTLIVING_HANDLES_MODULE = 'web/fns/outliving-handles';

async function modulesOf(files: readonly string[]): Promise<string[]> {
	const attribution = JSON.parse(
		await readFile(
			marklessBuildManifestPath(join(root, '.output/public'), MARKLESS_BYTE_ATTRIBUTION),
			'utf8',
		),
	) as {
		readonly chunks: Record<
			string,
			{ readonly modules: ReadonlyArray<readonly [string, string, number]> }
		>;
	};
	return files.flatMap((file) => attribution.chunks[file]?.modules.map(([, id]) => id) ?? []);
}

test('a page with no shared() that outlives it never downloads the handle forwarding, even when a handler awaits navigate()', async () => {
	const { page, errors, files } = await open('/plain');
	await page.evaluate(() => {
		document.addEventListener('marklessrouterrendered', () => document.body.toggleAttribute('data-read-again', true));
	});
	await page.click('[data-bump]');
	await page.waitForSelector('body[data-read-again]');
	// The page the handler named is the one shown: read again, its own state starts afresh.
	expect(await page.textContent('[data-count]')).toBe('0');
	await page.waitForLoadState('networkidle');
	const modules = await modulesOf(files);
	expect(modules.length).toBeGreaterThan(0);
	expect(modules).not.toContain(OUTLIVING_HANDLES_MODULE);
	expect(errors).toEqual([]);
	await page.close();
});

test('a handler that awaits navigate() and reads a handle downloads the handle forwarding when it runs', async () => {
	const { page, files } = await open('/?open=b');
	await closeAndExpectFocus(page, '/', 'b');
	expect(await modulesOf(files)).toContain(OUTLIVING_HANDLES_MODULE);
	await page.close();
});

test('the router and the resume runtime neither carry the handle forwarding nor statically import the file that does', async () => {
	const publicDir = join(root, '.output/public');
	const attribution = JSON.parse(
		await readFile(marklessBuildManifestPath(publicDir, MARKLESS_BYTE_ATTRIBUTION), 'utf8'),
	) as {
		readonly chunks: Record<
			string,
			{ readonly modules: ReadonlyArray<readonly [string, string, number]> }
		>;
	};
	const graph = parseBundleGraph(
		JSON.parse(
			await readFile(marklessBuildManifestPath(publicDir, MARKLESS_BUNDLE_GRAPH), 'utf8'),
		),
	);
	const chunksWith = (moduleId: string) =>
		Object.keys(attribution.chunks).filter((chunk) =>
			attribution.chunks[chunk]!.modules.some(([, id]) => id === moduleId),
		);
	const forwarding = new Set(chunksWith(OUTLIVING_HANDLES_MODULE));
	expect(forwarding.size).toBeGreaterThan(0);
	const always = [
		'router/vite/entries/fragment-entry',
		'router/navigate',
		'web/resume',
		'web/payload-resume',
		'web/resume-runtime',
	].flatMap(chunksWith);
	expect(always.length).toBeGreaterThan(0);
	for (const chunk of always) expect(forwarding.has(chunk)).toBe(false);
	for (const chunk of always)
		expect(
			graph
				.get(chunk)
				?.deps.filter((dep) => dep.kind === 'static' && forwarding.has(dep.name)) ?? [],
		).toEqual([]);
});

const focusedKey = (page: Page) =>
	page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.key ?? null);
const rowsAfter = (page: Page) =>
	page.evaluate(() => (globalThis as { __rowsAfter?: number }).__rowsAfter);

async function closeAndExpectFocus(page: Page, path: string, key: string) {
	await page.click('[data-close]');
	await page.waitForFunction((want) => location.pathname + location.search === want, path);
	await expect.poll(() => rowsAfter(page), { timeout: 3_000 }).toBe(3);
	await expect.poll(() => focusedKey(page), { timeout: 3_000 }).toBe(key);
}

for (const path of ['/', '/async']) {
	test(`after a same-path navigate() the handler's handle names the new rows (${path}, opened by the address)`, async () => {
		const { page, errors } = await open(`${path}?open=b`);
		await closeAndExpectFocus(page, path, 'b');
		expect(errors).toEqual([]);
		await page.close();
	});

	test(`a row opened by a click gets focus back after the closing navigate(), every time (${path})`, async () => {
		const { page, errors } = await open(path);
		for (let run = 0; run < 10; run++) {
			const key = ['a', 'b', 'c'][run % 3]!;
			await page.evaluate(() => delete (globalThis as { __rowsAfter?: number }).__rowsAfter);
			await page.click(`a[data-key="${key}"]`);
			await page.waitForSelector('[data-close]:not([hidden])');
			await closeAndExpectFocus(page, path, key);
		}
		expect(errors).toEqual([]);
		await page.close();
	});
}
