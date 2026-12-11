import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Route } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

// One write with four readers, each in its own component file. A dev server serves each reader as its own module,
// and the first click asks for all four before any of them has arrived rather than one after another.

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const READER_FILES = ['score', 'meter', 'badge', 'hint'];
let root = '';
let server: FixtureDevServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-many-readers-app-')));
	await cp(resolve(import.meta.dirname, '../fixtures/many-readers-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	server = await startFixtureDev(root);
	browser = await launchBrowser(chromium);
});

afterAll(async () => {
	await browser?.close();
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

// The file a reader's update module was compiled from, when the URL is one.
function readerFile(url: string): string | undefined {
	const id = decodeURIComponent(new URL(url).pathname);
	if (!id.includes('virtual:markless:symbol:')) return undefined;
	return READER_FILES.find((file) => id.includes(`/src/${file}.tsrx:`));
}

test('the first click asks for every reader of its write before any reader arrives', async () => {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	const held: Route[] = [];
	const askedWhileHeld = new Set<string>();
	await page.route(
		(url) => readerFile(url.href) !== undefined,
		(route) => {
			askedWhileHeld.add(readerFile(route.request().url())!);
			held.push(route);
		},
	);
	try {
		await page.goto(`${server!.origin}/`);
		await page.click('[data-add]');
		await expect
			.poll(() => [...askedWhileHeld].sort(), { timeout: 10_000 })
			.toEqual([...READER_FILES].sort());
	} finally {
		await page.unroute('**');
		for (const route of held.splice(0)) await route.continue();
	}
	await page.waitForFunction(
		() =>
			document.querySelector('[data-score]')?.textContent === '1' &&
			(document.querySelector('[data-meter]') as HTMLProgressElement).value === 1 &&
			document.querySelector('[data-badge]')?.getAttribute('title') === '1' &&
			document.querySelector('[data-hint]')?.textContent === '1',
	);
	expect(errors).toEqual([]);
	await page.close();
});
