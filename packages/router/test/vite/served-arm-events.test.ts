import { access, copyFile, cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A handler inside an @if arm that was already open when the page was rendered runs on its first press.

vi.setConfig({ testTimeout: 30_000, hookTimeout: 240_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const counters = [
	'/async-inline',
	'/async-child',
	'/async-nested',
	'/async-beside-child',
	'/async-streamed',
	'/async-streamed-list',
	'/prop-inline',
	'/prop-child',
	'/shared-inline',
	'/shared-child',
];
const prerendered = [...counters, '/async-confirm'];

// One build serves each page as rendered per request and, under a pre- copy, as prerendered at build.
const prerenderedPath = (path: string) => `/pre-${path.slice(1)}`;

let root = '';
let server: BuiltServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-served-arm-events-'));
	await cp(resolve(import.meta.dirname, '../fixtures/served-arm-events-app'), root, {
		recursive: true,
	});
	for (const path of prerendered)
		await copyFile(
			join(root, 'pages', `${path.slice(1)}.tsui`),
			join(root, 'pages', `${prerenderedPath(path).slice(1)}.tsui`),
		);
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await buildFixture({
		root,
		nitro: {
			routeRules: Object.fromEntries(
				prerendered.map((path) => [prerenderedPath(path), { prerender: true }]),
			),
		},
	});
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

async function open(path: string): Promise<{ page: Page; errors: string[] }> {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(`${server!.origin}${path}`);
	return { page, errors };
}

async function navigateTo(path: string, shows = '[data-press]'): Promise<{ page: Page; errors: string[] }> {
	const { page, errors } = await open('/');
	await page.click(`[data-to="${path}"]`);
	await page.waitForFunction((target) => location.pathname === target, path);
	await page.waitForSelector(shows);
	return { page, errors };
}

const ways = {
	'rendered on the server': open,
	prerendered: (path: string) => open(prerenderedPath(path)),
	'rendered in the browser after a link': navigateTo,
};

test('the prerendered pages were written at build', async () => {
	for (const path of prerendered)
		await access(join(root, '.output/public', prerenderedPath(path), 'index.html'));
});

for (const [way, load] of Object.entries(ways))
	describe(way, () => {
		for (const path of counters)
			test(`${path}: a press in the open @if arm runs its handler`, async () => {
				const { page, errors } = await load(path);
				for (let press = 0; press < 3; press++) await page.click('[data-press]');
				await expect.poll(() => page.textContent('[data-presses]')).toBe('3');
				expect(errors).toEqual([]);
				await page.close();
			});

		test('/async-confirm: the first press asks, the second submits', async () => {
			const { page, errors } = await load('/async-confirm');
			await page.click('[data-press]');
			const shown = new URL(page.url()).pathname;
			await expect.poll(() => page.textContent('[data-press]')).toBe('Are you sure?');
			expect(new URL(page.url()).pathname).toBe(shown);
			await page.click('[data-press]');
			await page.waitForSelector('[data-done]');
			expect(errors).toEqual([]);
			await page.close();
		});
	});

async function openBeforeScripts(path: string) {
	const page = await browser!.newPage();
	let release = () => {};
	const scripts = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/*.js', async (route) => {
		await scripts;
		await route.continue();
	});
	await page.goto(`${server!.origin}${path}`, { waitUntil: 'commit' });
	return { page, release };
}

test('a press on a row of a streamed list runs its handler when it lands before any script', async () => {
	const { page, release } = await openBeforeScripts('/async-streamed-list');
	await page.click('[data-press]', { noWaitAfter: true });
	release();
	await expect.poll(() => page.textContent('[data-presses]')).toBe('1');
	await page.close();
});

test.each([
	['a link', 'held-bob', 'stayed', ''],
	['an element inside a link', 'inside-bob', 'stayed', ''],
	['a link in an @if of the row', 'chosen-bob', 'stayed', ''],
	['a form', 'skip-bob', 'skipped', ''],
	['a link without a handler', 'free-bob', '', '#free-bob'],
])(
	'%s in a row of a streamed list does what its handler says when pressed before any script',
	async (_what, target, last, hash) => {
		const { page, release } = await openBeforeScripts('/async-streamed-row-cancels');
		await page.getByTestId(target).click({ noWaitAfter: true });
		release();
		await expect.poll(() => page.textContent('[data-last]')).toBe(last);
		expect([new URL(page.url()).pathname, new URL(page.url()).hash]).toEqual([
			'/async-streamed-row-cancels',
			hash,
		]);
		await page.close();
	},
);

test('Enter in a field of a streamed row is kept from sending the form before any script', async () => {
	const { page, release } = await openBeforeScripts('/async-streamed-row-cancels');
	await page.getByTestId('enter-bob').press('Enter', { noWaitAfter: true });
	release();
	await expect.poll(() => page.textContent('[data-last]')).toBe('entered');
	expect(new URL(page.url()).pathname).toBe('/async-streamed-row-cancels');
	await page.close();
});

// The browser reads whether a press was cancelled the moment it returns, long before a handler's file has loaded.
const rowWays = {
	'rendered on the server': open,
	'rendered in the browser after a link': (path: string) => navigateTo(path, 'main button'),
};
for (const [way, load] of Object.entries(rowWays))
	describe(`a list row, ${way}`, () => {
		const last = (page: Page) => page.textContent('[data-last]');
		const formsSent = (page: Page) => {
			const sent: string[] = [];
			page.on('request', (request) => {
				if (request.method() === 'POST' && request.isNavigationRequest())
					sent.push(new URL(request.url()).pathname);
			});
			return sent;
		};

		test('the first press on a form in its open @if is cancelled by its handler', async () => {
			const { page } = await load('/row-open');
			const sent = formsSent(page);
			await page.getByTestId('skip-b').click();
			await expect.poll(() => last(page)).toBe('skipped');
			expect(sent).toEqual([]);
			await page.close();
		});

		test('the first press on a link in its open @if is cancelled by its handler', async () => {
			const { page } = await load('/row-open');
			await page.getByTestId('held-b').click();
			await expect.poll(() => last(page)).toBe('stayed');
			expect(new URL(page.url()).hash).toBe('');
			await page.close();
		});

		test('a link beside its @if is followed', async () => {
			const { page } = await load('/row-open');
			await page.getByTestId('free-b').click();
			expect(new URL(page.url()).hash).toBe('#free-b');
			await page.close();
		});

		test.each([
			['a row whose @if opened later', '/row-closed', 'open-a', 'skip-a'],
			['a component row added later', '/row-added', 'add', 'added'],
		])('a form in %s is cancelled when code sends it', async (_when, path, opener, form) => {
			const { page } = await load(path);
			const sent = formsSent(page);
			await page.getByTestId(opener).click();
			await page.getByTestId(form).waitFor();
			await page.waitForLoadState('networkidle');
			await page
				.getByTestId(form)
				.evaluate((button: HTMLButtonElement) => button.form!.requestSubmit());
			await expect.poll(() => last(page)).toBe('skipped');
			expect(sent).toEqual([]);
			await page.close();
		});
	});
