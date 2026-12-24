import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page, type Route } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { FRAGMENT_PATH_PREFIX } from '../../src/vite/fragment-navigation.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A click on a link whose page was fetched ahead fetches no code, and its address changes at the click, so Back
// pressed just after it stays on the site. Both pages keep a shared() value and a kept part, so leaving either needs
// the swap's lazy modules.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let origin = '';
let close: (() => Promise<void>) | undefined;
let browser: Browser;

beforeAll(async () => {
	const root = await mkdtemp(join(tmpdir(), 'markless-nav-click-app-'));
	await cp(resolve(import.meta.dirname, '../fixtures/nav-click-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	await buildFixture({ root, router: { prefetch: { intent: 'all', idle: 'all' } } });
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	origin = server.origin;
	browser = await launchBrowser(chromium);
	close = async () => {
		await browser?.close();
		server.close();
		await rm(root, { recursive: true, force: true });
	};
}, 240_000);

afterAll(async () => {
	await close?.();
});

type Session = {
	readonly page: Page;
	readonly errors: string[];
	// Requests other than document loads made while holding, by path; each waits until release.
	readonly held: string[];
	readonly hold: () => void;
	readonly release: () => Promise<void>;
};

// A fresh tab (history: about:blank, then /a) with a shared() value picked, so a runtime has bound it.
async function openA(holdFragments = false): Promise<Session> {
	const page = await browser.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	let holding = holdFragments;
	const waiting: Route[] = [];
	const held: string[] = [];
	await page.route('**/*', async (route) => {
		const path = new URL(route.request().url()).pathname;
		const fragment = path.startsWith(`${FRAGMENT_PATH_PREFIX}/`);
		if (
			!holding ||
			route.request().resourceType() === 'document' ||
			(holdFragments && !fragment)
		)
			return route.continue();
		held.push(path);
		waiting.push(route);
	});
	await page.goto(`${origin}/a`);
	await page.locator('[data-pick]').click();
	await expect.poll(() => page.locator('[data-style]').textContent()).toBe('default');
	return {
		page,
		errors,
		held,
		hold: () => (holding = true),
		release: async () => {
			holding = false;
			await Promise.all(waiting.splice(0).map((route) => route.continue()));
		},
	};
}

type HeldPages = Document & {
	__marklessFragmentNav?: {
		readonly prefetches: Map<string, { readonly phase: number }>;
		readonly routes: Record<string, readonly (string | { readonly href: string })[]>;
	};
};

// The router holds the whole answer for `path`. A performance entry does not say so: a fetch a press cut short leaves one too.
const kept = (page: Page, path: string) =>
	page.waitForFunction(
		(path) => (document as HeldPages).__marklessFragmentNav?.prefetches.get(path)?.phase === 2,
		path,
		{ timeout: 10_000 },
	);

// The page /b is kept, and its code and the swap modules leaving /a needs have landed.
async function fetchedAhead(page: Page): Promise<void> {
	await kept(page, '/b');
	await page.waitForFunction(
		() => {
			const code = (document as HeldPages).__marklessFragmentNav!.routes['/b']!;
			const swap = JSON.parse(
				document.querySelector('script[data-markless-swap-modules]')!.textContent!,
			) as string[];
			return [...code.map((file) => (typeof file === 'string' ? file : file.href)), ...swap].every(
				(href) => performance.getEntriesByName(new URL(href, location.href).href).length > 0,
			);
		},
		undefined,
		{ timeout: 10_000 },
	);
}

// The swap modules leaving /a needs, as the page lists them, and those the page has asked for so far.
async function swapModules(page: Page): Promise<{ listed: string[]; requested: string[] }> {
	return page.evaluate(() => {
		const listed = JSON.parse(
			document.querySelector('script[data-markless-swap-modules]')!.textContent!,
		) as string[];
		const requested = performance
			.getEntriesByType('resource')
			.map((entry) => new URL(entry.name).pathname);
		return { listed, requested: listed.filter((path) => requested.includes(path)) };
	});
}

async function clickThenBack(
	{ page, errors, held, hold, release }: Session,
	codeAtClick: readonly string[] = [],
): Promise<void> {
	hold();
	await page.locator('[data-to-b]').click();
	await page.evaluate(() => new Promise((done) => setTimeout(done, 60)));
	// What the click asked for; Back then fetches the page it returns to.
	const heldAtClick = [...held];
	await page.evaluate(() => void setTimeout(() => history.back()));
	await page.waitForTimeout(300);
	await release();
	await page.waitForTimeout(300);
	// /b, once shown, may guess its own links; the click itself fetched no other code and not /b again.
	expect(
		heldAtClick.filter((path) => !path.startsWith(`${FRAGMENT_PATH_PREFIX}/`)).toSorted(),
	).toEqual([...codeAtClick].toSorted());
	expect(heldAtClick).not.toContain(`${FRAGMENT_PATH_PREFIX}/b`);
	expect(page.url()).toBe(`${origin}/a`);
	expect(await page.locator('[data-page]').getAttribute('data-page')).toBe('a');
	expect(errors).toEqual([]);
	await page.close();
}

describe('a click on a link whose page was fetched ahead (chromium)', () => {
	test('leaving /a needs both of the swap lazy modules, shared-swap and kept-swap', async () => {
		const page = await browser.newPage();
		await page.goto(`${origin}/a`);
		const record = await page.locator('script[data-markless-swap-modules]').textContent();
		expect(JSON.parse(record!)).toHaveLength(2);
		await page.close();
	});

	test('fetched at idle: the swap modules come with the page, once, so the click asks for nothing and Back stays on the site', async () => {
		const session = await openA();
		await fetchedAhead(session.page);
		const { listed, requested } = await swapModules(session.page);
		expect(requested).toEqual(listed);
		await clickThenBack(session);
	});

	test('a press that cuts the fetch of the next page short costs one more request for it, and the click then asks for nothing', async () => {
		const page = await browser.newPage();
		const asked: string[] = [];
		const cut: string[] = [];
		page.on('request', (request) => asked.push(new URL(request.url()).pathname));
		page.on('requestfailed', (request) => cut.push(new URL(request.url()).pathname));
		const next = `${FRAGMENT_PATH_PREFIX}/b`;
		const toNext = (paths: readonly string[]) => paths.filter((path) => path === next);
		let pressed = () => {};
		const press = new Promise<void>((done) => (pressed = done));
		await page.route(`**${next}`, async (route) => {
			await press;
			await route.continue().catch(() => {});
		});
		await page.goto(`${origin}/a`);
		await expect.poll(() => toNext(asked), { timeout: 10_000 }).toEqual([next]);
		await page.locator('[data-pick]').click();
		await expect.poll(() => toNext(cut)).toEqual([next]);
		pressed();
		await fetchedAhead(page);
		expect(toNext(asked)).toEqual([next, next]);
		await page.locator('[data-to-b]').click();
		await page.waitForFunction(() => document.querySelector('[data-page="b"]'));
		expect(toNext(asked)).toEqual([next, next]);
		await page.close();
	});

	test('the first Back, to the page the visit began on, asks the server for no page, and its values are the live ones', async () => {
		const { page, errors } = await openA();
		await fetchedAhead(page);
		// /b without its link to /a, so nothing but the rule for Back can fetch /a ahead.
		await page.evaluate(() =>
			new MutationObserver(() => document.querySelector('[data-to-a]')?.remove()).observe(document, {
				childList: true,
				subtree: true,
			}),
		);
		await page.locator('[data-to-b]').click();
		await page.waitForFunction(() => document.querySelector('[data-page="b"]') && !document.querySelector('[data-to-a]'));
		const landing = `${FRAGMENT_PATH_PREFIX}/a`;
		await kept(page, '/a');
		const asked: string[] = [];
		page.on('request', (request) => asked.push(new URL(request.url()).pathname));
		await page.evaluate(() => history.back());
		await page.waitForFunction(() => document.querySelector('[data-page="a"]'));
		expect(asked.filter((path) => path === landing)).toEqual([]);
		expect(await page.locator('[data-style]').textContent()).toBe('default');
		expect(errors).toEqual([]);
		await page.close();
	});

	test('fetched on hover: the hover brings the swap modules, so the click fetches no code, and Back stays on the site', async () => {
		const session = await openA();
		await session.page.locator('[data-to-b]').hover();
		await expect
			.poll(async () => {
				const { listed, requested } = await swapModules(session.page);
				return requested.length === listed.length;
			})
			.toBe(true);
		await fetchedAhead(session.page);
		await clickThenBack(session);
	});

	test('the address names the destination before the click returns, and Back returns to the page left', async () => {
		const { page, errors } = await openA();
		await fetchedAhead(page);
		const during = await page.evaluate(() => {
			document.querySelector<HTMLAnchorElement>('[data-to-b]')!.click();
			return location.pathname;
		});
		expect(during).toBe('/b');
		await page.waitForFunction(() => document.querySelector('[data-page="b"]'));
		expect(await page.locator('[data-style]').textContent()).toBe('default');
		await page.goBack();
		await page.waitForFunction(() => document.querySelector('[data-page="a"]'));
		expect(new URL(page.url()).pathname).toBe('/a');
		await page.goForward();
		await page.waitForFunction(() => document.querySelector('[data-page="b"]'));
		expect(new URL(page.url()).pathname).toBe('/b');
		expect(errors).toEqual([]);
		await page.close();
	});

	test('a page still on its way changes the address only when it swaps in, as Next.js does', async () => {
		const session = await openA(true);
		const { page, errors, held, release } = session;
		await page.locator('[data-to-b]').click();
		await expect.poll(() => held.includes(`${FRAGMENT_PATH_PREFIX}/b`)).toBe(true);
		expect(new URL(page.url()).pathname).toBe('/a');
		await release();
		await page.waitForFunction(() => document.querySelector('[data-page="b"]'));
		expect(new URL(page.url()).pathname).toBe('/b');
		await page.goBack();
		await page.waitForFunction(() => document.querySelector('[data-page="a"]'));
		expect(errors).toEqual([]);
		await page.close();
	});
});
