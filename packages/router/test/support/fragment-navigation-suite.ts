import { cp, mkdir, mkdtemp, readFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { clientAssetsManifestPath } from '../../src/vite/client-assets-manifest.ts';
import { type Browser, type BrowserType, type Page, type Route } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import {
	FRAGMENT_REGION_END,
	fragmentPageUrl,
	fragmentRequestUrl,
} from '../../src/vite/fragment-navigation.ts';
import { isLinkBridgeModulePath } from '../../src/vite/runtime/link-bridge-module.ts';
import { MARKLESS_NAV_SETTLE_DEADLINE_MS } from '../../src/navigation-timing.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { urlKeyedCache } from './url-keyed-cache.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { fetchedAhead } from './fetched-ahead.ts';
import { buildFixture } from './fixture-build.ts';

// A built router app served by its real Nitro server and driven in real browsers:
// every route change here is a fragment swap, and each case pins one thing the
// outgoing page must not carry into the incoming one.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
type ServedFixture = {
	readonly origin: string;
	readonly navigationEntry: string;
	readonly fragmentEntry: string;
	readonly landing: Record<string, readonly string[]>;
	readonly close: () => Promise<void>;
};

let origin = '';
let navigationEntry = '';
let fragmentEntry = '';
let landing: Record<string, readonly string[]> = {};
let docOrigin = '';
let productionOrigin = '';
const served: ServedFixture[] = [];

async function serveFixture(name: string, production = false): Promise<ServedFixture> {
	const root = await mkdtemp(join(tmpdir(), `markless-${name}-`));
	await cp(resolve(import.meta.dirname, '../fixtures', name), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	const nodeEnv = process.env.NODE_ENV;
	// Vitest's NODE_ENV=test leaves import.meta.env.DEV true in a build.
	if (production) process.env.NODE_ENV = 'production';
	try {
		await buildFixture({
			root,
			markless: { experimentalNativePacking: true },
		});
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	const manifest = JSON.parse(
		await readFile(clientAssetsManifestPath(join(root, '.output/public')), 'utf8'),
	) as {
		entries: { navigation: string; fragment: string };
		routes: { ssr: Record<string, readonly string[]> };
	};
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	}).catch(async (error: unknown) => {
		await rm(root, { recursive: true, force: true });
		throw error;
	});
	const close = async () => {
		await server.close();
		await rm(root, { recursive: true, force: true });
	};
	return {
		origin: server.origin,
		navigationEntry: manifest.entries.navigation,
		fragmentEntry: manifest.entries.fragment,
		landing: manifest.routes.ssr,
		close,
	};
}

type Session = {
	readonly page: Page;
	readonly errors: string[];
	readonly requests: string[];
};

async function open(
	browser: Browser,
	path = '/',
	base = origin,
	headers?: Record<string, string>,
	beforeLoad?: (page: Page) => Promise<void>,
): Promise<Session> {
	const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
	if (headers) await page.setExtraHTTPHeaders(headers);
	await beforeLoad?.(page);
	const errors: string[] = [];
	const requests: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	page.on('request', (request) => {
		const url = new URL(request.url());
		const page = fragmentPageUrl(url);
		requests.push(`${(page ?? url).pathname}${page ? ' fragment' : ''}`);
	});
	await page.goto(base + path);
	return { page, errors, requests };
}

type RecordedWrites = { __historyWrites?: string[] };

async function recordHistoryWrites(page: Page): Promise<void> {
	await page.evaluate(() => {
		const writes: string[] = ((window as RecordedWrites).__historyWrites = []);
		for (const name of ['pushState', 'replaceState'] as const) {
			const write = history[name].bind(history);
			history[name] = (...args: Parameters<History['pushState']>) => {
				writes.push(name);
				write(...args);
			};
		}
	});
}

const historyWrites = (page: Page) => page.evaluate(() => (window as RecordedWrites).__historyWrites);

// Lands on `path` with the idle tier off, holds the destination page's answer, presses the link with no hover
// before it, and returns, for each stylesheet the destination adds, whether it was requested before the page arrived.
async function stylesheetsBeforePage(
	browser: Browser,
	base: string,
	path: string,
	selector: string,
	destination: string,
): Promise<boolean[]> {
	// A slow connection turns the idle tier off, so nothing reaches the destination before the press.
	const context = await browser.newContext({ viewport: { width: 800, height: 600 } });
	await context.addInitScript(() =>
		Object.defineProperty(navigator, 'connection', {
			value: { effectiveType: '3g', saveData: false },
		}),
	);
	const page = await context.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	await page.goto(base + path);
	const own = await page.evaluate(async (destination) => {
		const text = await (await fetch(`/_markless/fragment${destination}`)).text();
		const doc = new DOMParser().parseFromString(text, 'text/html');
		const have = new Set([
			...[...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map(
				(l) => l.href,
			),
			...[...document.querySelectorAll('[data-markless-css]')].map(
				(node) => new URL(node.getAttribute('data-markless-css')!, location.href).href,
			),
		]);
		return [...doc.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')]
			.map((l) => new URL(l.getAttribute('href')!, location.href))
			.filter((url) => !have.has(url.href))
			.map((url) => url.pathname);
	}, destination);
	let released = Infinity;
	await page.route(
		(url) => url.pathname === `/_markless/fragment${destination}`,
		async (route) => {
			await new Promise((resolve) => setTimeout(resolve, 400));
			released = Date.now();
			await route.continue();
		},
	);
	const requested = new Map<string, number>();
	page.on('request', (request) => {
		const pathname = new URL(request.url()).pathname;
		if (own.includes(pathname) && !requested.has(pathname)) requested.set(pathname, Date.now());
	});
	await page.locator(selector).scrollIntoViewIfNeeded();
	const box = (await page.locator(selector).boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.mouse.up();
	await page.waitForFunction((destination) => location.pathname === destination, destination);
	await expect.poll(() => released).toBeLessThan(Infinity);
	await context.close();
	expect(errors).toEqual([]);
	return own.length
		? own.map((pathname) => (requested.get(pathname) ?? Infinity) < released)
		: [];
}

async function landedOn(page: Page, name: string): Promise<void> {
	await page.waitForFunction(
		(expected) => document.querySelector('[data-page]')?.getAttribute('data-page') === expected,
		name,
	);
}

async function text(page: Page, selector: string): Promise<string | null> {
	return page.locator(selector).first().textContent();
}

// The file the resume entry imports for the home route: the chunk a deploy removes before this tab fetched it.
async function homeRouteModule(): Promise<string> {
	const html = await (await fetch(productionOrigin)).text();
	const route = /<script type="@markless\/core\/route">([^<]*)<\/script>/.exec(html)?.[1];
	const path = route && (JSON.parse(route) as { resume?: readonly string[] }).resume?.[0];
	if (!path) throw new Error('home route module not found in the route script');
	return new URL(path, productionOrigin).pathname;
}

// The tab never got the home route chunk and the origin now 404s it. With `redeploy`, the next
// document names the route under a new URL, as the next deploy's content hash does: in its route script and preloads.
async function openAfterDeploy(browser: Browser, redeploy: boolean) {
	const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
	const documents: string[] = [];
	page.on('request', (request) => {
		if (request.resourceType() === 'document') documents.push(new URL(request.url()).pathname);
	});
	const routeModule = await homeRouteModule();
	await page.route(`**${routeModule}`, (route) => route.fulfill({ status: 404, body: '' }));
	await page.route(`${productionOrigin}/`, async (route) => {
		if (!redeploy || documents.length < 2) return route.continue();
		const response = await route.fetch();
		const body = (await response.text()).replaceAll(routeModule, `${routeModule}?deploy=b`);
		return route.fulfill({ response, body });
	});
	await page.goto(productionOrigin);
	await page.locator('[data-increment]').waitFor();
	return { page, documents };
}

/** Registers the fragment navigation suite against each engine, over one build of its apps. */
export function fragmentNavigationSuite(engines: Readonly<Record<string, BrowserType>>): void {
	beforeAll(async () => {
		const app = await serveFixture('fragment-app');
		served.push(app);
		origin = app.origin;
		navigationEntry = app.navigationEntry;
		fragmentEntry = app.fragmentEntry;
		landing = app.landing;
		const doc = await serveFixture('fragment-doc-app');
		served.push(doc);
		docOrigin = doc.origin;
		const production = await serveFixture('fragment-app', true);
		served.push(production);
		productionOrigin = production.origin;
	}, 240_000);

	afterAll(async () => {
		for (const app of served.splice(0)) await app.close();
	});

	for (const [name, browserType] of Object.entries(engines)) engineSuite(name, browserType);
}

function engineSuite(name: string, browserType: BrowserType): void {
	describe(`fragment navigation (${name})`, () => {
		let browser: Browser;
		beforeAll(async () => {
			browser = await launchBrowser(browserType);
		});
		afterAll(async () => {
			await browser?.close();
		});

		test('a <style> inside <noscript> is served there as written and never joins the page sheets, in both builds', async () => {
			for (const base of [origin, productionOrigin]) {
				const { page } = await open(browser, '/other', base);
				await landedOn(page, 'other');
				const served = await page.evaluate(() => ({
					noscript: document.querySelector('[data-noscript]')?.textContent ?? '',
					sheets: [...document.styleSheets].flatMap((sheet) =>
						[...sheet.cssRules].map((rule) => rule.cssText),
					),
				}));
				await page.close();
				expect(served.noscript).toContain('<style>.watch-only { display: block; }</style>');
				expect(served.sheets.filter((rule) => rule.includes('watch-only'))).toEqual([]);
			}
		});

		test('a swapped-in <noscript> holds its markup as text, as a fresh load does, and later handlers still resume', async () => {
			const noscript = (page: Page) =>
				page.evaluate(() => {
					const element = document.querySelector('[data-noscript]');
					return {
						children: [...(element?.childNodes ?? [])].map((node) => node.nodeName),
						text: element?.textContent ?? null,
					};
				});
			const fresh = await open(browser, '/other');
			await landedOn(fresh.page, 'other');
			const loaded = await noscript(fresh.page);
			await fresh.page.close();
			expect(loaded.children).toEqual(['#text']);

			const { page, errors } = await open(browser);
			await page.locator('[data-nav="other"]').click();
			await landedOn(page, 'other');
			expect(await noscript(page)).toEqual(loaded);
			await page.locator('[data-tap]').click();
			await expect.poll(() => text(page, '[data-taps]')).toBe('1');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a module a handler imports with import() is fetched when pressed, not preloaded at landing', async () => {
			const page = await browser.newPage();
			const lazyLoads: string[] = [];
			page.on('response', async (response) => {
				if (
					response.request().resourceType() !== 'script' &&
					!response.url().endsWith('.js')
				)
					return;
				const body = await response.text().catch(() => '');
				if (body.includes('tools ready')) lazyLoads.push(new URL(response.url()).pathname);
			});
			await page.goto(`${origin}/other`, { waitUntil: 'networkidle' });
			await landedOn(page, 'other');
			expect(lazyLoads).toEqual([]);
			await page.locator('[data-tools]').click();
			await expect.poll(() => text(page, '[data-tools-text]')).toBe('tools ready');
			await expect.poll(() => lazyLoads.length).toBe(1);
			await page.close();
		});

		test('a link click swaps in the server region with no destination render code, and it resumes', async () => {
			const { page, errors, requests } = await open(browser);
			await recordHistoryWrites(page);
			await page.locator('[data-nav="other"]').hover();
			await fetchedAhead(page, '/other');
			await page.locator('[data-nav="other"]').click();
			await landedOn(page, 'other');
			// One history entry write per navigation: an extra same-URL write reads as a second navigation to CDP.
			expect(await historyWrites(page)).toEqual(['pushState']);
			expect(page.url()).toBe(`${origin}/other`);
			expect(await page.title()).toBe('Other page');
			expect(await page.locator('[data-async-container]').count()).toBe(1);
			await page.locator('[data-tap]').click();
			await expect.poll(() => text(page, '[data-taps]')).toBe('1');
			expect(requests.filter((request) => request === '/other fragment')).toHaveLength(1);
			expect(requests.some((request) => request === '/other')).toBe(false);
			expect(requests).not.toContain(navigationEntry);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a link clicked while its page is still arriving writes the entry at the click and its address when the page lands', async () => {
			let answer = () => {};
			const answered = new Promise<void>((done) => (answer = done));
			let held = 0;
			const { page, errors, requests } = await open(browser, '/', origin, undefined, (page) =>
				page.route(
					(url) => fragmentPageUrl(url)?.pathname === '/other',
					async (route) => {
						held += 1;
						await answered;
						await route.continue();
					},
				),
			);
			await recordHistoryWrites(page);
			const entries = await page.evaluate(() => history.length);
			await page.locator('[data-nav="other"]').hover();
			await expect.poll(() => held).toBe(1);
			await page.locator('[data-nav="other"]').click();
			await expect.poll(() => historyWrites(page)).toEqual(['pushState']);
			expect(page.url()).toBe(`${origin}/`);
			answer();
			await landedOn(page, 'other');
			expect(await historyWrites(page)).toEqual(['pushState', 'replaceState']);
			expect(page.url()).toBe(`${origin}/other`);
			expect(await page.evaluate(() => history.length)).toBe(entries + 1);
			expect(requests.filter((request) => request === '/other fragment')).toHaveLength(1);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a link pressed before its click swaps the page before the next task runs', async () => {
			const { page, errors } = await open(browser);
			const link = page.locator('[data-nav="form"]');
			await link.dispatchEvent('pointerdown');
			await page.waitForTimeout(500);
			const seen = await page.evaluate(
				() =>
					new Promise<string | null | undefined>((resolve) => {
						(document.querySelector('[data-nav="form"]') as HTMLElement).click();
						setTimeout(() =>
							resolve(
								document.querySelector('[data-page]')?.getAttribute('data-page'),
							),
						);
					}),
			);
			expect(seen).toBe('form');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a click with no press or hover before it, ahead of the idle tier, still swaps in place', async () => {
			const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
			const errors: string[] = [];
			const requests: string[] = [];
			page.on('pageerror', (error) => errors.push(String(error)));
			page.on('request', (request) => {
				const url = new URL(request.url());
				const fragment = fragmentPageUrl(url);
				requests.push(`${(fragment ?? url).pathname}${fragment ? ' fragment' : ''}`);
			});
			// Held idle: the page has loaded only its listening bridge when the click lands.
			await page.addInitScript(() => {
				(window as { requestIdleCallback?: unknown }).requestIdleCallback = () => 0;
			});
			// The production build serves the bridge as static files; dev inlines both halves.
			await page.goto(productionOrigin + '/');
			const bridgeFiles = () =>
				requests.filter((request) => request.startsWith('/_markless/links/'));
			// On this fast link both come with the page; the half that acts on a click has not run.
			await expect.poll(bridgeFiles).toHaveLength(2);
			expect(await page.evaluate(() => '__marklessFragmentNav' in document)).toBe(false);
			await page.evaluate(() =>
				(document.querySelector('[data-nav="other"]') as HTMLElement).click(),
			);
			await landedOn(page, 'other');
			expect(bridgeFiles()).toHaveLength(2);
			expect(requests).toContain('/other fragment');
			expect(requests).not.toContain('/other');
			await page.locator('[data-tap]').click();
			await expect.poll(() => text(page, '[data-taps]')).toBe('1');
			expect(errors).toEqual([]);
			await page.close();
		});

		// Lands after another document, holds the run half's file, and clicks a link before it arrives.
		const clickBeforeRunHalf = async () => {
			const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
			const errors: string[] = [];
			const documents: string[] = [];
			page.on('pageerror', (error) => errors.push(String(error)));
			page.on('request', (request) => {
				if (request.resourceType() === 'document') documents.push(request.url());
			});
			await page.addInitScript(() => {
				(window as { requestIdleCallback?: unknown }).requestIdleCallback = () => 0;
			});
			const away = productionOrigin + '/away-document';
			const awayAnswers: Array<() => Promise<void>> = [];
			let holdAway = false;
			await page.route(away, (route) => {
				const answer = () =>
					route.fulfill({ contentType: 'text/html', body: '<!doctype html><p>away' });
				if (holdAway) awayAnswers.push(answer);
				else return answer();
			});
			await page.goto(away);
			const landing = await (await fetch(productionOrigin + '/')).text();
			const listener = /data-markless-router-link-resumer>import b from"([^"]+)"/.exec(landing)![1];
			let run: Route | undefined;
			await page.route(
				(url) => isLinkBridgeModulePath(url.pathname) && url.pathname !== listener,
				(route) => void (run = route),
			);
			// WebKit's load event waits for the held file too.
			await page.goto(productionOrigin + '/', { waitUntil: 'domcontentloaded' });
			await page.waitForFunction(() => '__marklessFragmentTables' in document);
			await page.evaluate(() =>
				(document.querySelector('[data-nav="other"]') as HTMLElement).click(),
			);
			await expect.poll(() => run !== undefined).toBe(true);
			const holdBack = () => (holdAway = true);
			return { page, errors, documents, away, awayAnswers, holdBack, run: run! };
		};

		test('leaving for another document while the run half is still loading leaves, and never loads the clicked page', async () => {
			const { page, errors, documents, away, awayAnswers, holdBack, run } =
				await clickBeforeRunHalf();
			const landing = documents.length;
			// The fallback's deadline never passes here, so only pagehide can decide it.
			await page.evaluate((deadline) => {
				const later = window.setTimeout;
				window.setTimeout = ((callback: () => void, ms?: number) =>
					ms === deadline
						? 0
						: later.call(window, callback, ms)) as typeof window.setTimeout;
			}, MARKLESS_NAV_SETTLE_DEADLINE_MS);
			const failed = page.waitForEvent(
				'requestfailed',
				(request) => request === run.request(),
			);
			holdBack();
			// One step back is the page shown; two leave it.
			await page.evaluate(() => history.go(-2));
			await expect.poll(() => awayAnswers.length, { timeout: 10_000 }).toBe(1);
			// As WebKit does on leaving: the import in flight fails while the document is still shown.
			void run.abort('aborted').catch(() => {});
			await failed;
			await awayAnswers[0]!();
			await expect.poll(() => page.url()).toBe(away);
			expect(documents.slice(landing)).toEqual([away]);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a run half that fails to load while the page stays loads the clicked page as a document', async () => {
			const { page, documents, run } = await clickBeforeRunHalf();
			const landing = documents.length;
			await run.abort('failed');
			await landedOn(page, 'other');
			expect(documents.slice(landing)).toEqual([productionOrigin + '/other']);
			await page.close();
		});

		test('a plain anchor clicked ahead of the idle tier swaps by fragment, and one to an unknown path still loads', async () => {
			const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
			const errors: string[] = [];
			const requests: string[] = [];
			page.on('pageerror', (error) => errors.push(String(error)));
			page.on('request', (request) => {
				const url = new URL(request.url());
				const fragment = fragmentPageUrl(url);
				requests.push(`${(fragment ?? url).pathname}${fragment ? ' fragment' : ''}`);
			});
			await page.addInitScript(() => {
				(window as { requestIdleCallback?: unknown }).requestIdleCallback = () => 0;
			});
			await page.goto(productionOrigin + '/other');
			await page.evaluate(() =>
				(document.querySelector('[data-plain-home]') as HTMLElement).click(),
			);
			await landedOn(page, 'home');
			expect(requests).toContain('/ fragment');
			expect(requests).not.toContain('/');
			await page.goto(productionOrigin + '/other');
			await Promise.all([
				page.waitForURL(`${productionOrigin}/nowhere`),
				page.evaluate(() =>
					(document.querySelector('[data-plain-unknown]') as HTMLElement).click(),
				),
			]);
			expect(requests).not.toContain('/nowhere fragment');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a class token, declaration and attribute a script added to a container body survive the swap beside the served class', async () => {
			const { page, errors } = await open(browser);
			await page.evaluate(() => {
				document.body.classList.add('menu-open');
				document.body.style.overflow = 'hidden';
				document.body.dataset.scrollLocked = 'yes';
			});
			await page.locator('[data-nav="other"]').click();
			await landedOn(page, 'other');
			expect(
				await page.evaluate(() => ({
					classes: [...document.body.classList].sort(),
					overflow: document.body.style.overflow,
					locked: document.body.dataset.scrollLocked,
				})),
			).toEqual({ classes: ['app', 'menu-open'], overflow: 'hidden', locked: 'yes' });
			expect(errors).toEqual([]);
			await page.close();
		});

		// A destination's own route CSS rides inside its fragment, so neither the prefetch nor the swap waits on a stylesheet file.
		test('a prefetched page brings its route CSS inside its fragment, so the swap fetches no stylesheet', async () => {
			const { page, errors } = await open(browser);
			const styles: string[] = [];
			page.on('request', (request) => {
				if (request.resourceType() === 'stylesheet')
					styles.push(new URL(request.url()).pathname);
			});
			const carried = await page.evaluate(async () => {
				const text = await (await fetch('/_markless/fragment/other')).text();
				const doc = new DOMParser().parseFromString(text, 'text/html');
				return doc.querySelectorAll('style[data-markless-css]').length;
			});
			expect(carried).toBeGreaterThan(0);
			await page.locator('[data-nav="other"]').hover();
			await fetchedAhead(page, '/other');
			await page.locator('[data-nav="other"]').click();
			await landedOn(page, 'other');
			expect(
				await page
					.locator('[data-mark]')
					.evaluate((element) => getComputedStyle(element).color),
			).toBe('rgb(200, 100, 50)');
			expect(styles).toEqual([]);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a press with no hover before it has no destination stylesheet left to request, its route CSS rides the page', async () => {
			expect(
				await stylesheetsBeforePage(browser, origin, '/', '[data-nav="other"]', '/other'),
			).toEqual([]);
		});

		test('a press requests the stylesheets the document adds for the destination URL with its page', async () => {
			expect(
				await stylesheetsBeforePage(browser, docOrigin, '/', '[data-pager-next]', '/alpha'),
			).toEqual([true]);
		});

		test('a stylesheet the document adds for a page fetched before any press is prefetched, never preloaded', async () => {
			const { page, errors } = await open(browser, '/', docOrigin);
			const hints = () =>
				page.evaluate(() => [
					...new Set(
						[...document.querySelectorAll<HTMLLinkElement>('link[as="style"]')].map(
							(link) => `${link.rel} ${new URL(link.href).pathname}`,
						),
					),
				]);
			await page.locator('[data-pager-next]').hover();
			await expect.poll(hints).toEqual(['prefetch /guide.css']);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('route stylesheets and the title follow the destination', async () => {
			const { page, errors } = await open(browser);
			const color = () =>
				page.locator('[data-mark]').evaluate((element) => getComputedStyle(element).color);
			expect(await color()).toBe('rgb(10, 20, 30)');
			await page.locator('[data-nav="other"]').click();
			await landedOn(page, 'other');
			expect(await color()).toBe('rgb(200, 100, 50)');
			expect(await page.title()).toBe('Other page');
			await page.locator('[data-nav="home"]').click();
			await landedOn(page, 'home');
			expect(await color()).toBe('rgb(10, 20, 30)');
			expect(await page.title()).toBe('Home page');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('an in-place navigation announces the new page title in one alert region a landing never creates', async () => {
			const { page, errors } = await open(browser);
			const region = () =>
				page.evaluate(() => {
					const hosts = document.querySelectorAll('markless-route-announcer');
					const alert = hosts[0]?.shadowRoot?.querySelector('[role="alert"]') as
						| HTMLElement
						| null
						| undefined;
					if (!alert) return { count: hosts.length };
					const box = alert.getBoundingClientRect();
					return {
						count: hosts.length,
						text: alert.textContent,
						live: alert.getAttribute('aria-live'),
						size: [box.width, box.height],
						hostPosition: getComputedStyle(hosts[0]!).position,
					};
				});
			expect(await region()).toEqual({ count: 0 });
			await page.locator('[data-nav="other"]').click();
			await landedOn(page, 'other');
			await expect.poll(region).toEqual({
				count: 1,
				text: 'Other page',
				live: 'assertive',
				size: [1, 1],
				hostPosition: 'absolute',
			});
			await page.evaluate(() => {
				const alert = document
					.querySelector('markless-route-announcer')!
					.shadowRoot!.querySelector('[role="alert"]')!;
				alert.textContent = '';
				const anchor = document.createElement('a');
				anchor.href = '#section';
				anchor.dataset.hashLink = '';
				anchor.textContent = 'Section';
				document.querySelector('main')!.append(anchor);
			});
			await page.locator('[data-hash-link]').click();
			const rendered = page.evaluate(
				() =>
					new Promise<void>((done) =>
						document.addEventListener('marklessrouterrendered', () => done(), {
							once: true,
						}),
					),
			);
			await page.locator('[data-nav="other"]').click();
			await rendered;
			expect((await region()).text).toBe('');
			await page.locator('[data-nav="home"]').click();
			await landedOn(page, 'home');
			await expect.poll(async () => (await region()).text).toBe('Home page');
			expect((await region()).count).toBe(1);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('async work of the old page never writes into the new page or storage', async () => {
			const { page, errors } = await open(browser);
			await page.locator('[data-late-write]').click();
			await expect.poll(() => text(page, '[data-late]')).toBe('waiting');
			await page.locator('[data-nav="other"]').click();
			await landedOn(page, 'other');
			await page.evaluate(() =>
				(window as unknown as Record<string, () => void>).__releaseLateWrite(),
			);
			await page.waitForFunction(
				() => (window as unknown as Record<string, unknown>).__lateWriteRan === true,
			);
			// A storage write that did land would persist through a module it loads first.
			await page.waitForLoadState('networkidle');
			expect(await page.evaluate(() => localStorage.getItem('fragment-theme'))).not.toBe(
				'late',
			);
			expect(
				await page.evaluate(() =>
					document.documentElement.getAttribute('data-fragment-theme'),
				),
			).not.toBe('late');
			expect(await text(page, '[data-theme]')).toBe('light');
			expect(await text(page, '[data-taps]')).toBe('0');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('storage cells carry to the next page exactly as a landing reads them', async () => {
			const { page, errors } = await open(browser);
			await page.locator('[data-theme-toggle]').click();
			await expect.poll(() => text(page, '[data-theme]')).toBe('dark');
			await page.locator('[data-nav="other"]').click();
			await landedOn(page, 'other');
			expect(
				await page.evaluate(() =>
					document.documentElement.getAttribute('data-fragment-theme'),
				),
			).toBe('dark');
			await page.locator('[data-tap]').click();
			await expect.poll(() => text(page, '[data-theme]')).toBe('dark');
			await page.evaluate(() => localStorage.clear());
			expect(errors).toEqual([]);
			await page.close();
		});

		test('app-scoped shared state keeps its live value on the new page', async () => {
			const { page, errors } = await open(browser);
			await page.locator('[data-hit]').click();
			await page.locator('[data-hit]').click();
			await expect.poll(() => text(page, '[data-hits]')).toBe('2');
			await page.locator('[data-nav="other"]').click();
			await landedOn(page, 'other');
			expect(await text(page, '[data-hits]')).toBe('2');
			await page.locator('[data-hit]').click();
			await expect.poll(() => text(page, '[data-hits]')).toBe('3');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('an open modal releases its scroll lock, inert background and document listeners', async () => {
			const { page, errors } = await open(browser);
			await page.locator('[data-open]').click();
			await expect
				.poll(() => page.evaluate(() => document.body.style.overflow))
				.toBe('hidden');
			await page.locator('[data-dialog-link]').click();
			await landedOn(page, 'other');
			expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
			expect(
				await page.evaluate(
					() => document.querySelectorAll('[inert], [aria-hidden="true"]').length,
				),
			).toBe(0);
			await page.keyboard.press('Escape');
			await page.mouse.click(5, 5);
			await page.locator('[data-tap]').click();
			await expect.poll(() => text(page, '[data-taps]')).toBe('1');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('focus leaves the removed page and keyboard navigation works', async () => {
			const { page, errors } = await open(browser);
			await page.locator('[data-nav="other"]').focus();
			await page.keyboard.press('Enter');
			await landedOn(page, 'other');
			const active = await page.evaluate(() => {
				const element = document.activeElement;
				return element === document.body || element === null ? 'body' : element.isConnected;
			});
			expect(active === 'body' || active === true).toBe(true);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('the next Tab after a navigation goes where it goes after a full load, with no focus or scroll in between', async () => {
			// The stops are text fields: with its default settings Safari's Tab passes over buttons and links.
			const tabbed = async (page: Page) => {
				await page.keyboard.press('Tab');
				return page.evaluate(() => {
					const element = document.activeElement as HTMLElement;
					return element.dataset.stop ?? element.localName;
				});
			};
			for (const [path, focused, next] of [
				['/places', 'body', 'first'],
				['/places#part', 'body', 'in-part'],
				['/asks', 'asked', 'after'],
			] as const) {
				const loaded = await open(browser, path);
				// A browser may fire load before it focuses the field or scrolls to the fragment.
				await loaded.page.waitForFunction(
					([focused, fragment]) => {
						const element = document.activeElement as HTMLElement;
						return (
							(element.dataset.stop ?? element.localName) === focused &&
							(!fragment || Math.abs(document.querySelector(fragment)!.getBoundingClientRect().top) < 1)
						);
					},
					[focused, new URL(path, origin).hash],
				);
				const y = await loaded.page.evaluate(() => window.scrollY);
				expect(await tabbed(loaded.page), `${path} after a full load`).toBe(next);
				await loaded.page.close();

				const { page, errors } = await open(browser);
				await page.evaluate((href) => {
					const link = document.createElement('a');
					link.href = href;
					link.dataset.placeLink = '';
					link.textContent = 'Go';
					document.querySelector('[data-bottom-link]')!.after(link);
					const focused: string[] = ((window as { __focused?: string[] }).__focused = []);
					document.addEventListener('marklessrouterrendered', () => {
						const element = document.activeElement as HTMLElement;
						focused.push(element.dataset.stop ?? element.localName);
					});
				}, path);
				await page.locator('[data-place-link]').focus();
				await page.keyboard.press('Enter');
				await landedOn(page, path.slice(1).split('#')[0]!);
				await expect
					.poll(() => page.evaluate(() => (window as { __focused?: string[] }).__focused))
					.toEqual([focused]);
				expect(await page.evaluate(() => window.scrollY)).toBe(y);
				expect(await tabbed(page), `${path} after a navigation`).toBe(next);
				expect(errors).toEqual([]);
				await page.close();
			}
		});

		test('an autofocus field takes the focus once, and not back from where it has moved', async () => {
			const { page, errors } = await open(browser);
			await page.evaluate(() => {
				const link = document.createElement('a');
				link.href = '/asks';
				link.dataset.asksLink = '';
				link.textContent = 'Go';
				document.querySelector('[data-bottom-link]')!.after(link);
				const focused: string[] = ((window as { __focused?: string[] }).__focused = []);
				document.addEventListener('focusin', ({ target }) =>
					focused.push((target as HTMLElement).dataset.stop ?? (target as HTMLElement).localName),
				);
				document.addEventListener('marklessrouterrendered', () => {
					document.querySelector<HTMLElement>('[data-stop="after"]')!.focus();
					requestAnimationFrame(() => requestAnimationFrame(() => focused.push('two frames later')));
				});
			});
			await page.locator('[data-asks-link]').evaluate((link) => (link as HTMLElement).click());
			await landedOn(page, 'asks');
			await expect
				.poll(() => page.evaluate(() => (window as { __focused?: string[] }).__focused))
				.toEqual(['asked', 'after', 'two frames later']);
			expect(await page.locator('[data-stop="asked"]').getAttribute('autofocus')).toBe('');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a link without a # looks up no element by an empty id', async () => {
			const { page, errors } = await open(browser);
			await page.evaluate(() => {
				const ids: string[] = ((window as { __ids?: string[] }).__ids = []);
				const lookUp = document.getElementById.bind(document);
				document.getElementById = (id: string) => {
					ids.push(id);
					return lookUp(id);
				};
			});
			await page.locator('[data-bottom-link]').evaluate((link) => (link as HTMLElement).click());
			await landedOn(page, 'other');
			expect(await page.evaluate(() => (window as { __ids?: string[] }).__ids)).not.toContain('');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('back and forward restore the page and its scroll position', async () => {
			const { page, errors } = await open(browser);
			await page.evaluate(() => window.scrollTo(0, 1500));
			await page.waitForTimeout(250);
			await page
				.locator('[data-bottom-link]')
				.evaluate((link) => (link as HTMLElement).click());
			await landedOn(page, 'other');
			expect(await page.evaluate(() => window.scrollY)).toBe(0);
			await page.goBack();
			await landedOn(page, 'home');
			await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(1500);
			await page.locator('[data-increment]').click();
			await expect.poll(() => text(page, '[data-count]')).toBe('1');
			await page.goForward();
			await landedOn(page, 'other');
			expect(await page.title()).toBe('Other page');
			await page.locator('[data-tap]').click();
			await expect.poll(() => text(page, '[data-taps]')).toBe('1');
			expect(await page.locator('[data-async-container]').count()).toBe(1);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('the page a clicked link lands on is not fetched again, and Back to it needs no request', async () => {
			const { page, requests, errors } = await open(browser);
			await page.locator('[data-nav="other"]').click();
			await landedOn(page, 'other');
			await page.waitForTimeout(300);
			expect(requests.filter((request) => request === '/other fragment')).toHaveLength(1);
			await page.locator('[data-nav="form"]').click();
			await landedOn(page, 'form');
			await page.waitForTimeout(300);
			const beforeBack = requests.length;
			await page.goBack();
			await landedOn(page, 'other');
			expect(requests.slice(beforeBack)).not.toContain('/other fragment');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('Back restores the page it left even while a hover prefetch of it is still in flight', async () => {
			// Answered no-store, the first visit to /other is not held afterwards, so the hover below fetches it again.
			const { page, errors } = await open(browser, '/', origin, undefined, (page) =>
				page.route(
					(url) => fragmentPageUrl(url)?.pathname === '/other',
					async (route) => {
						const response = await route.fetch();
						await route.fulfill({
							response,
							headers: { ...response.headers(), 'cache-control': 'no-store' },
						});
					},
				),
			);
			await page.locator('[data-nav="other"]').click();
			await landedOn(page, 'other');
			let held = 0;
			await page.route(
				(url) => (fragmentPageUrl(url) ?? url).pathname === '/other',
				async (route) => {
					held += 1;
					await new Promise((resolveHold) => setTimeout(resolveHold, 5000));
					await route.continue().catch(() => {});
				},
			);
			await page.locator('[data-nav="form"]').click();
			await landedOn(page, 'form');
			await page.locator('[data-nav="other"]').hover();
			await expect.poll(() => held).toBeGreaterThan(0);
			const started = Date.now();
			await page.goBack();
			await landedOn(page, 'other');
			expect(Date.now() - started).toBeLessThan(2500);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a streamed @pending region settles after the swap and resumes', async () => {
			const { page, errors } = await open(browser);
			await page.locator('[data-nav="slow"]').click();
			await landedOn(page, 'slow');
			await page.locator('[data-settled]').waitFor();
			expect(await page.locator('[data-pending]').count()).toBe(0);
			await page.locator('[data-settled-tap]').click();
			await expect.poll(() => text(page, '[data-settled-tap]')).toBe('Taps 1');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('leaving a page mid-stream retires its executor without touching the next page', async () => {
			const { page, errors } = await open(browser);
			await page.locator('[data-nav="slow"]').click();
			await landedOn(page, 'slow');
			await page.locator('[data-nav="other"]').click();
			await landedOn(page, 'other');
			await page.waitForTimeout(800);
			expect(await page.locator('[data-settled], [data-pending]').count()).toBe(0);
			await page.locator('[data-tap]').click();
			await expect.poll(() => text(page, '[data-taps]')).toBe('1');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('forms on a swapped-in page submit through their handlers', async () => {
			const { page, errors } = await open(browser);
			await page.locator('[data-nav="form"]').click();
			await landedOn(page, 'form');
			await page.locator('[data-name]').fill('ada');
			await page.locator('[data-submit]').click();
			await expect.poll(() => text(page, '[data-sent]')).toBe('sent ada');
			expect(page.url()).toBe(`${origin}/form`);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a Link to a path that names no page loads it with one document request', async () => {
			const { page, requests } = await open(browser);
			await page.locator('[data-nav="missing"]').click();
			await page.waitForURL(`${origin}/missing`);
			await page.waitForLoadState('load');
			expect(requests.filter((request) => request.startsWith('/missing'))).toEqual([
				'/missing',
			]);
			expect(await page.locator('main').count()).toBe(0);
			await page.close();
		});

		test('prefetch={false} fetches nothing on hover and still navigates on click', async () => {
			const { page, requests, errors } = await open(browser);
			await page.mouse.move(400, 500);
			await page.waitForTimeout(3500);
			const settled = requests.length;
			await page.locator('[data-nav="quiet"]').hover();
			await page.waitForTimeout(300);
			expect(
				requests.slice(settled).filter((request) => request.endsWith('fragment')),
			).toEqual([]);
			await page.locator('[data-nav="quiet"]').click();
			await landedOn(page, 'other');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a plain anchor to a page navigates by fragment; one to an unknown path loads normally', async () => {
			const { page, errors, requests } = await open(browser, '/other');
			// Every runtime start on the container from the press on, while the leaving page shows: an idle wake before
			// the press is the page's own. The swap removes this recorder with the leaving page's state.
			await page.evaluate(() => {
				const container = document.querySelector('[data-async-container]')!;
				const log: string[] = [];
				(window as unknown as Record<string, unknown>).__starts = log;
				let pressed = false;
				addEventListener('pointerdown', () => (pressed = true), {
					capture: true,
					once: true,
				});
				let value = (container as unknown as Record<string, unknown>)
					.__marklessDelegatedDispatch;
				Object.defineProperty(container, '__marklessDelegatedDispatch', {
					configurable: true,
					enumerable: true,
					get: () => value,
					set: (next) => {
						value = next;
						if (pressed)
							log.push(
								document.querySelector('[data-page]')?.getAttribute('data-page') ??
									'',
							);
					},
				});
			});
			await page.locator('[data-plain-home]').click();
			await landedOn(page, 'home');
			const starts = await page.evaluate(
				() => (window as unknown as Record<string, unknown>).__starts as string[],
			);
			expect(requests).toContain('/ fragment');
			expect(requests).not.toContain('/');
			// The page being left never starts its runtime for the click that leaves it; the swap drops the flag with the
			// leaving page's state, so only a set made before it counts (the arriving page may start its own at idle).
			expect(starts).toEqual([]);
			await page.locator('[data-nav="other"]').click();
			await landedOn(page, 'other');
			await Promise.all([
				page.waitForURL(`${origin}/nowhere`),
				page.locator('[data-plain-unknown]').click(),
			]);
			expect(requests).toContain('/nowhere');
			expect(requests).not.toContain('/nowhere fragment');
			// The unknown path's own document answers 404; nothing else may fail.
			expect(errors.filter((error) => !error.includes('status of 404'))).toEqual([]);
			await page.close();
		});

		test('a plain anchor whose click the page prevented stays put', async () => {
			const { page, errors } = await open(browser, '/other');
			await page
				.locator('[data-plain-home]')
				.evaluate((link) =>
					link.addEventListener('click', (event) => event.preventDefault()),
				);
			await page.locator('[data-plain-home]').click();
			await page.waitForTimeout(400);
			expect(page.url()).toBe(`${origin}/other`);
			expect(await page.locator('[data-page]').getAttribute('data-page')).toBe('other');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('plain shell anchors (pager, breadcrumb) navigate without a document load', async () => {
			const { page, errors, requests } = await open(browser, '/', docOrigin);
			await page.evaluate(() => {
				(window as unknown as Record<string, unknown>).__sameDocument = true;
			});
			await page.locator('[data-pager-next]').click();
			await landedOn(page, 'alpha');
			expect(await page.title()).toBe('Alpha guide');
			await page.locator('[data-crumb-home]').click();
			await landedOn(page, 'index');
			expect(await page.title()).toBe('Guide home');
			expect(
				await page.evaluate(
					() => (window as unknown as Record<string, unknown>).__sameDocument,
				),
			).toBe(true);
			expect(requests.filter((request) => request === '/' || request === '/alpha')).toEqual([
				'/',
			]);
			await Promise.all([
				page.waitForURL(`${docOrigin}/notes.txt`),
				page.locator('[data-pager-asset]').click(),
			]);
			expect(requests).toContain('/notes.txt');
			expect(requests).not.toContain('/notes.txt fragment');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('the first swap from a landing drops an html attribute only the landing page was served with, and keeps what a script set', async () => {
			const { page, errors } = await open(browser, '/', docOrigin);
			const html = () =>
				page.evaluate(() => ({
					landing: document.documentElement.getAttribute('data-landing-only'),
					shell: document.documentElement.getAttribute('data-page-shell'),
					scripted: document.documentElement.getAttribute('data-scripted'),
				}));
			expect(await html()).toEqual({ landing: 'home', shell: '/', scripted: 'yes' });
			await page.locator('[data-pager-next]').click();
			await landedOn(page, 'alpha');
			expect(await html()).toEqual({ landing: null, shell: '/alpha', scripted: 'yes' });
			await page.locator('[data-crumb-home]').click();
			await landedOn(page, 'index');
			expect(await html()).toEqual({ landing: 'home', shell: '/', scripted: 'yes' });
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a theme a script set on html survives every swap, in every frame, while the server still owns its own class tokens and declarations', async () => {
			const { page, errors } = await open(browser, '/', docOrigin);
			await page.evaluate(() => {
				const root = document.documentElement;
				const lost: string[] = [];
				(window as unknown as Record<string, unknown>).__themeLost = lost;
				const check = (when: string) => {
					if (!root.classList.contains('dark'))
						lost.push(`${when}: class ${root.className}`);
					if (root.style.colorScheme !== 'dark')
						lost.push(`${when}: style ${root.style.cssText}`);
					if (root.dataset.mode !== 'dark')
						lost.push(`${when}: data-mode ${root.dataset.mode}`);
				};
				new MutationObserver(() => check('mutation')).observe(root, { attributes: true });
				const frame = () => {
					check('frame');
					requestAnimationFrame(frame);
				};
				requestAnimationFrame(frame);
			});
			const html = () =>
				page.evaluate(() => ({
					home: document.documentElement.classList.contains('shell-home'),
					shell: document.documentElement.classList.contains('shell'),
					homeVar: document.documentElement.style.getPropertyValue('--home'),
					scroll: document.documentElement.style.scrollBehavior,
				}));
			expect(await html()).toEqual({
				home: true,
				shell: true,
				homeVar: '1',
				scroll: 'smooth',
			});
			await page.locator('[data-pager-next]').click();
			await landedOn(page, 'alpha');
			expect(await html()).toEqual({
				home: false,
				shell: true,
				homeVar: '',
				scroll: 'smooth',
			});
			await page.locator('[data-pager-next]').click();
			await landedOn(page, 'beta');
			await page.locator('[data-crumb-home]').click();
			await landedOn(page, 'index');
			expect(await html()).toEqual({
				home: true,
				shell: true,
				homeVar: '1',
				scroll: 'smooth',
			});
			expect(
				await page.evaluate(
					() => (window as unknown as Record<string, unknown>).__themeLost,
				),
			).toEqual([]);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('what a script set on a shell body survives every swap, in every frame, while the server still owns its own body class tokens, declarations and attributes', async () => {
			const { page, errors } = await open(browser, '/', docOrigin);
			await page.evaluate(() => {
				const body = document.body;
				const lost: string[] = [];
				(window as unknown as Record<string, unknown>).__bodyLost = lost;
				const check = (when: string) => {
					if (!document.body.classList.contains('menu-open'))
						lost.push(`${when}: class ${document.body.className}`);
					if (document.body.style.overflow !== 'hidden')
						lost.push(`${when}: style ${document.body.style.cssText}`);
					if (document.body.dataset.scrollLocked !== 'yes')
						lost.push(
							`${when}: data-scroll-locked ${document.body.dataset.scrollLocked}`,
						);
				};
				new MutationObserver(() => check('mutation')).observe(body, { attributes: true });
				const frame = () => {
					check('frame');
					requestAnimationFrame(frame);
				};
				requestAnimationFrame(frame);
			});
			const body = () =>
				page.evaluate(() => ({
					home: document.body.classList.contains('page-home'),
					page: document.body.classList.contains('page'),
					homeVar: document.body.style.getPropertyValue('--body-home'),
					margin: document.body.style.margin,
					shown: document.body.dataset.bodyPage,
				}));
			expect(await body()).toEqual({
				home: true,
				page: true,
				homeVar: '1',
				margin: '0px',
				shown: '/',
			});
			await page.locator('[data-pager-next]').click();
			await landedOn(page, 'alpha');
			expect(await body()).toEqual({
				home: false,
				page: true,
				homeVar: '',
				margin: '0px',
				shown: '/alpha',
			});
			await page.locator('[data-pager-next]').click();
			await landedOn(page, 'beta');
			await page.locator('[data-crumb-home]').click();
			await landedOn(page, 'index');
			expect(await body()).toEqual({
				home: true,
				page: true,
				homeVar: '1',
				margin: '0px',
				shown: '/',
			});
			expect(
				await page.evaluate(
					() => (window as unknown as Record<string, unknown>).__bodyLost,
				),
			).toEqual([]);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a URL-dependent document keeps its chrome, updates its head, and never reloads', async () => {
			const { page, errors, requests } = await open(browser, '/', docOrigin);
			await page.evaluate(() => {
				(window as unknown as Record<string, unknown>).__sameDocument = true;
				(
					document.querySelector('.shell-header') as unknown as Record<string, unknown>
				).__kept = true;
				document.querySelector('[data-side]')!.scrollTop = 900;
			});
			await page.waitForTimeout(100);
			const shifts = await page.evaluate(() => {
				const seen: number[] = [];
				new PerformanceObserver((list) => {
					for (const entry of list.getEntries())
						seen.push((entry as unknown as { value: number }).value);
				}).observe({ type: 'layout-shift', buffered: false });
				(window as unknown as Record<string, unknown>).__shifts = seen;
				return PerformanceObserver.supportedEntryTypes.includes('layout-shift');
			});
			await page
				.locator('[data-side-link="beta"]')
				.evaluate((link) => (link as HTMLElement).click());
			await landedOn(page, 'beta');
			expect(
				await page.evaluate(
					() => (window as unknown as Record<string, unknown>).__sameDocument,
				),
			).toBe(true);
			expect(requests.filter((request) => request === '/beta')).toEqual([]);
			expect(
				await page.evaluate(
					() =>
						(
							document.querySelector('.shell-header') as unknown as Record<
								string,
								unknown
							>
						).__kept,
				),
			).toBe(true);
			expect(await text(page, '.crumb')).toBe('Beta guide');
			expect(await text(page, '[data-pager]')).toBe('after /beta');
			expect(await page.title()).toBe('Beta guide');
			expect(await page.locator('meta[name="description"]').getAttribute('content')).toBe(
				'About Beta guide',
			);
			expect(await page.locator('link[rel="canonical"]').getAttribute('href')).toBe(
				'https://guide.test/beta',
			);
			expect(await page.locator('meta[name="description"]').count()).toBe(1);
			expect(
				await page.evaluate(() => document.documentElement.getAttribute('data-page-shell')),
			).toBe('/beta');
			expect(
				await page.evaluate(() => document.querySelector('[data-side]')!.scrollTop),
			).toBe(900);
			expect(await page.locator('[data-side-link="beta"]').getAttribute('aria-current')).toBe(
				'page',
			);
			if (shifts)
				expect(
					await page.evaluate(() =>
						(window as unknown as Record<string, number[]>).__shifts.reduce(
							(sum, value) => sum + value,
							0,
						),
					),
				).toBe(0);
			await page.locator('[data-tap]').click();
			await expect.poll(() => text(page, '[data-taps]')).toBe('1');
			await page.goBack();
			await landedOn(page, 'index');
			expect(await page.title()).toBe('Guide home');
			expect(await text(page, '[data-pager]')).toBe('after /');
			await page.goForward();
			await landedOn(page, 'beta');
			expect(
				await page.evaluate(
					() => (window as unknown as Record<string, unknown>).__sameDocument,
				),
			).toBe(true);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a navigation cancelled while its stylesheet loads leaves the head of the page shown', async () => {
			const { page, errors } = await open(browser, '/', docOrigin);
			await page.evaluate(() => {
				// The arriving page's stylesheet goes into the head, unapplied, ahead of the swap: cancel right then.
				new MutationObserver((records, observer) => {
					const added = records.flatMap((record) => [...record.addedNodes]);
					if (!added.some((node) => (node as HTMLLinkElement).rel === 'stylesheet'))
						return;
					observer.disconnect();
					(document.querySelector('[data-crumb-home]') as HTMLElement).click();
				}).observe(document.head, { childList: true });
				(document.querySelector('[data-pager-next]') as HTMLElement).click();
			});
			await page.waitForTimeout(1000);
			expect(new URL(page.url()).pathname).toBe('/');
			expect(await page.title()).toBe('Guide home');
			const head = () =>
				page.evaluate(() =>
					[
						...document.head.querySelectorAll(
							'title, meta[name], link[rel="canonical"]',
						),
					].map((element) =>
						element.localName === 'title'
							? element.textContent
							: (element.getAttribute('content') ?? element.getAttribute('href')),
					),
				);
			expect(await head()).toEqual(['Guide home', 'About Guide home', 'https://guide.test/']);
			expect(
				await page.evaluate(() =>
					[...document.head.querySelectorAll('link[rel="stylesheet"]')].map((link) =>
						link.getAttribute('media'),
					),
				),
			).toEqual([]);
			await page.locator('[data-pager-next]').click();
			await landedOn(page, 'alpha');
			expect(await head()).toEqual([
				'Alpha guide',
				'About Alpha guide',
				'https://guide.test/alpha',
			]);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a scrolled box the next page wraps differently keeps its offset, and the page lands without a smooth scroll', async () => {
			const { page, errors } = await open(browser, '/', docOrigin);
			// The router learns a box scrolled from its scroll event, which fires a frame after the write.
			await page.evaluate(
				() =>
					new Promise<void>((settled) => {
						const side = document.querySelector('[data-side]')!;
						const pending = new Set<EventTarget>([side, document]);
						const heard = (event: Event) => {
							pending.delete(event.target!);
							if (pending.size) return;
							window.removeEventListener('scroll', heard, true);
							settled();
						};
						window.addEventListener('scroll', heard, true);
						side.scrollTop = 900;
						window.scrollTo({ top: 1200, behavior: 'instant' });
						const seen: Array<{ y: number; side: number }> = [];
						(window as unknown as Record<string, unknown>).__landed = seen;
						document.addEventListener('marklessrouterrendered', () =>
							seen.push({
								y: window.scrollY,
								side: document.querySelector('[data-side]')!.scrollTop,
							}),
						);
					}),
			);
			await page
				.locator('[data-side-link="gamma"]')
				.evaluate((link) => (link as HTMLElement).click());
			await landedOn(page, 'gamma');
			// A long page fills in over frames; the rendered event marks the whole page in place.
			const rendered = (count: number) =>
				page.waitForFunction(
					(expected) =>
						((window as unknown as Record<string, unknown[]>).__landed ?? []).length ===
						expected,
					count,
				);
			await rendered(1);
			await page.goBack();
			await landedOn(page, 'index');
			await rendered(2);
			expect(
				await page.evaluate(() => (window as unknown as Record<string, unknown>).__landed),
			).toEqual([
				{ y: 0, side: 900 },
				{ y: 1200, side: 900 },
			]);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a box the router placed or kept is still known as scrolled when the next navigation runs before its scroll event', async () => {
			const { page, errors } = await open(browser, '/', docOrigin);
			// Holds back the box's scroll events after the first landing, as a busy frame does before a quick next click or Back.
			await page.addInitScript(() => {
				window.addEventListener(
					'scroll',
					(event) => {
						const held = (window as unknown as Record<string, unknown>).__holdBoxScroll;
						if (held && (event.target as Element).id === 'side')
							event.stopImmediatePropagation();
					},
					true,
				);
			});
			await page.reload();
			await page.evaluate(
				() =>
					new Promise<void>((settled) => {
						const side = document.querySelector('[data-side]')!;
						const heard = (event: Event) => {
							if (event.target !== side) return;
							window.removeEventListener('scroll', heard, true);
							settled();
						};
						window.addEventListener('scroll', heard, true);
						side.scrollTop = 900;
						const seen: number[] = [];
						(window as unknown as Record<string, unknown>).__landed = seen;
						document.addEventListener('marklessrouterrendered', () => {
							(window as unknown as Record<string, unknown>).__holdBoxScroll = true;
							seen.push(document.querySelector('[data-side]')!.scrollTop);
						});
					}),
			);
			const rendered = (count: number) =>
				page.waitForFunction(
					(expected) =>
						((window as unknown as Record<string, unknown[]>).__landed ?? []).length ===
						expected,
					count,
				);
			const follow = async (link: string, name: string, count: number) => {
				await page
					.locator(`[data-side-link="${link}"]`)
					.evaluate((anchor) => (anchor as HTMLElement).click());
				await landedOn(page, name);
				await rendered(count);
			};
			await follow('beta', 'beta', 1);
			await follow('gamma', 'gamma', 2);
			await page.goBack();
			await landedOn(page, 'beta');
			await rendered(3);
			expect(
				await page.evaluate(() => (window as unknown as Record<string, unknown>).__landed),
			).toEqual([900, 900, 900]);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('at idle, every page link in view fetches its fragment once, none cancelled, never a dead link', async () => {
			const { page, requests, errors } = await open(browser);
			const cancelled: string[] = [];
			page.on('requestfailed', (request) => cancelled.push(new URL(request.url()).pathname));
			await page.waitForTimeout(3500);
			const fetched = requests.filter((request) => request.endsWith(' fragment'));
			expect(fetched.toSorted()).toEqual([
				'/form fragment',
				'/other fragment',
				'/slow fragment',
			]);
			expect(cancelled).toEqual([]);
			expect(errors).toEqual([]);
			await page.close();
		});

		// Its five idle windows take about 14 s, inside the 30 s a page fetched ahead is held.
		test('the idle tier never fetches again a page it still holds, the page just left included', async () => {
			const { page, errors } = await open(browser);
			// Page fetches, one list per page shown: its idle tier may start as soon as the swap lands, so a list opens at the press.
			const windows: string[][] = [[]];
			let pressedTo = '';
			page.on('request', (request) => {
				const url = fragmentPageUrl(new URL(request.url()));
				if (url && url.pathname !== pressedTo) windows.at(-1)!.push(url.pathname);
			});
			await page.waitForTimeout(3500);
			const steps = [
				['other', 'other', '/', '/other'],
				['home', 'home', '/other', '/'],
				['other', 'other', '/', '/other'],
				['home', 'home', '/other', '/'],
			] as const;
			for (const [at, [link, name, left, to]] of steps.entries()) {
				windows.push([]);
				pressedTo = to;
				await page.locator(`[data-nav="${link}"]`).first().click();
				await landedOn(page, name);
				// The pointer leaves the links, so no hover fetch lands in the idle window.
				await page.mouse.move(790, 590);
				if (at === 0)
					await expect
						.poll(() => windows.at(-1)!.includes(left), { timeout: 10_000 })
						.toBe(true);
				await page.waitForTimeout(2500);
			}
			const [first, ...after] = windows;
			expect(first!.toSorted()).toEqual([...new Set(first)].toSorted());
			// The landing page was never fetched as a fragment, so the first page shown after it fetches it, once.
			expect(after[0]!.filter((path) => path === '/')).toEqual(['/']);
			// Every later page just left was fetched ahead and shown inside its 30 s, so it is still held.
			for (const [at, [, , left]] of steps.entries())
				if (at > 0) expect(after[at]!.filter((path) => path === left)).toEqual([]);
			// Pages still held from the first window (well inside their 30 s) are not fetched again.
			const all = windows.flat();
			for (const held of first!.filter((path) => path !== '/' && path !== '/other'))
				expect(all.filter((path) => path === held)).toEqual([held]);
			expect(errors).toEqual([]);
			await page.close();
		}, 60_000);

		test('the idle tier stops a page whose region passes its byte budget, and a hover fetches that page whole', async () => {
			const whole = await (await fetch(`${origin}/_markless/fragment/large`)).arrayBuffer();
			expect(whole.byteLength).toBeGreaterThan(256 * 1024);
			// Sent uncompressed, so the page's bytes on the wire pass the budget the tier counts.
			const { page, errors, requests } = await open(browser, '/form', origin, {
				'accept-encoding': 'identity',
			});
			const largeFetches = () =>
				requests.filter((request) => request === '/large fragment').length;
			await page.waitForTimeout(3500);
			expect(largeFetches()).toBe(1);
			await page.locator('[data-large-link]').hover();
			await expect.poll(largeFetches).toBe(2);
			await page.locator('[data-large-link]').click();
			await landedOn(page, 'large');
			expect(await page.locator('[data-row="3999"]').count()).toBe(1);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('an instant click on a page the idle tier is still fetching adopts that fetch past its byte budget', async () => {
			const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
			// Uncompressed, so the large page's bytes on the wire pass the idle budget.
			await page.setExtraHTTPHeaders({ 'accept-encoding': 'identity' });
			const errors: string[] = [];
			page.on('pageerror', (error) => errors.push(String(error)));
			const largeFragments: string[] = [];
			const documents: string[] = [];
			page.on('request', (request) => {
				const url = new URL(request.url());
				if (fragmentPageUrl(url)?.pathname === '/large')
					largeFragments.push(request.headers().purpose ?? 'click');
				if (request.resourceType() === 'document') documents.push(url.pathname);
			});
			let idleFetching = () => {};
			const idleFetch = new Promise<void>((done) => (idleFetching = done));
			// The idle fetch is held until the click has adopted it.
			await page.route(
				(url) => fragmentPageUrl(url)?.pathname === '/large',
				async (route) => {
					idleFetching();
					await new Promise((resolve) => setTimeout(resolve, 1000));
					await route.continue();
				},
			);
			await page.goto(origin + '/form');
			await idleFetch;
			await page.locator('[data-large-link]').click();
			await landedOn(page, 'large');
			expect(await page.locator('[data-row="3999"]').count()).toBe(1);
			expect(largeFragments).toEqual(['prefetch']);
			expect(documents).toEqual(['/form']);
			expect(errors).toEqual([]);
			await page.close();
		});

		test.runIf(name === 'chromium')(
			'the idle tier fetches pages at low priority, after the load event',
			async () => {
				const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
				const cdp = await page.context().newCDPSession(page);
				await cdp.send('Network.enable');
				const fetched: { path: string; priority: string; at: number }[] = [];
				cdp.on('Network.requestWillBeSent', (event) => {
					const url = new URL(event.request.url);
					if (fragmentPageUrl(url))
						fetched.push({
							path: url.pathname,
							priority: event.request.initialPriority,
							at: event.timestamp,
						});
				});
				let loaded = 0;
				cdp.on('Page.loadEventFired', (event) => (loaded = event.timestamp));
				await cdp.send('Page.enable');
				await page.goto(origin + '/');
				await expect.poll(() => fetched.length, { timeout: 5000 }).toBeGreaterThan(0);
				for (const request of fetched) {
					expect(request.priority).toBe('Low');
					expect(request.at).toBeGreaterThanOrEqual(loaded);
				}
				await page.close();
			},
		);

		test('the idle tier starts only once the code the page landed with has arrived', async () => {
			const held = new URL(landing['pages/index.tsui']!.at(-1)!, origin).pathname;
			const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
			// The page reads its link as fast whatever this machine's load: transfers that took 300 ms on a busy runner read slow and the tier never ran.
			await page.addInitScript(() => {
				const entries = performance.getEntriesByType.bind(performance);
				performance.getEntriesByType = (type: string) =>
					entries(type).map(
						(entry) =>
							new Proxy(entry, {
								get: (target, key) =>
									key === 'responseEnd'
										? (target as PerformanceResourceTiming).responseStart
										: Reflect.get(target, key, target),
							}),
					);
			});
			await page.route(
				(url) => url.pathname === held,
				async (route) => {
					await new Promise((resolve) => setTimeout(resolve, 1500));
					await route.continue();
				},
			);
			const arrival = page.waitForEvent(
				'requestfinished',
				(request) => new URL(request.url()).pathname === held,
			);
			const fragment = page.waitForRequest((request) =>
				Boolean(fragmentPageUrl(new URL(request.url()))),
			);
			let arrived = Infinity;
			let fetched = -Infinity;
			void arrival.then(() => (arrived = Date.now()));
			void fragment.then(() => (fetched = Date.now()));
			await page.goto(origin + '/');
			await Promise.all([arrival, fragment]);
			expect(fetched).toBeGreaterThanOrEqual(arrived);
			await page.close();
		});

		test.runIf(name === 'chromium')(
			'the idle tier fetches nothing on a link the page measured slow, whatever the browser reports',
			async () => {
				const context = await browser.newContext({ viewport: { width: 800, height: 600 } });
				await context.addInitScript(() =>
					Object.defineProperty(navigator, 'connection', {
						value: { effectiveType: '4g', saveData: false },
					}),
				);
				const page = await context.newPage();
				const cdp = await context.newCDPSession(page);
				await cdp.send('Network.enable');
				// Lighthouse's Slow 4G: 1.6 Mbit/s down, 150 ms round trips.
				await cdp.send('Network.emulateNetworkConditions', {
					offline: false,
					latency: 150,
					downloadThroughput: (1638 * 1024) / 8,
					uploadThroughput: (750 * 1024) / 8,
				});
				// The long page sent uncompressed: its own download is plenty to measure the link by.
				await cdp.send('Network.setExtraHTTPHeaders', {
					headers: { 'accept-encoding': 'identity' },
				});
				const fragments: string[] = [];
				page.on('request', (request) => {
					const url = fragmentPageUrl(new URL(request.url()));
					if (url) fragments.push(url.pathname);
				});
				await page.goto(origin + '/large');
				await page.waitForTimeout(4000);
				expect(fragments).toEqual([]);
				await context.close();
			},
		);

		test('at idle on a fast connection, the swap module and the code of each page in view download', async () => {
			const { page, errors } = await open(browser);
			const scripts: string[] = [];
			page.on('request', (request) => {
				if (request.resourceType() === 'script')
					scripts.push(new URL(request.url()).pathname);
			});
			await page.waitForTimeout(3500);
			const destinations = ['pages/other.tsui', 'pages/form.tsui', 'pages/slow.tsui'];
			const own = new Set(landing['pages/index.tsui'] ?? []);
			const expected = [
				fragmentEntry,
				...destinations
					.flatMap((route) => landing[route] ?? [])
					.filter((href) => !own.has(href)),
			];
			expect(expected.length).toBeGreaterThan(1);
			for (const href of expected) expect(scripts).toContain(new URL(href, origin).pathname);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('navigate() swaps the page in place like a Link click and resolves once it is in', async () => {
			const { page, errors, requests } = await open(browser);
			const documents: string[] = [];
			page.on('request', (request) => {
				if (request.resourceType() === 'document') documents.push(request.url());
			});
			const before = await page.evaluate(() => history.length);
			await page.locator('[data-navigate]').click();
			await landedOn(page, 'other');
			await expect
				.poll(() => page.evaluate(() => document.documentElement.dataset.navigated))
				.toBe('/other');
			expect(page.url()).toBe(`${origin}/other`);
			expect(await page.evaluate(() => history.length)).toBe(before + 1);
			expect(documents).toEqual([]);
			expect(requests).toContain('/other fragment');
			await page.locator('[data-tap]').click();
			await expect.poll(() => text(page, '[data-taps]')).toBe('1');
			await page.goBack();
			await landedOn(page, 'home');
			expect(documents).toEqual([]);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('navigate() with replace swaps in place and replaces the history entry', async () => {
			const { page, errors } = await open(browser);
			const documents: string[] = [];
			page.on('request', (request) => {
				if (request.resourceType() === 'document') documents.push(request.url());
			});
			const before = await page.evaluate(() => history.length);
			await page.locator('[data-navigate-replace]').click();
			await landedOn(page, 'other');
			expect(page.url()).toBe(`${origin}/other`);
			expect(await page.evaluate(() => history.length)).toBe(before);
			expect(documents).toEqual([]);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('navigate() to a path that names no page loads it as a document', async () => {
			const { page } = await open(browser);
			const loaded = page.waitForEvent('load');
			await page.locator('[data-navigate-unknown]').click();
			await loaded;
			expect(new URL(page.url()).pathname).toBe('/nowhere');
			await page.close();
		});

		test('a fragment fetch names its own URL; the page URL always answers the document', async () => {
			const fragment = await fetch(fragmentRequestUrl(`${origin}/other`));
			expect(await fragment.text()).toContain(FRAGMENT_REGION_END);
			const document = await fetch(`${origin}/other`);
			expect(await document.text()).not.toContain(FRAGMENT_REGION_END);
		});

		test('a cache keyed on the URL alone never serves a navigation fetch as a page load, or the reverse', async () => {
			const cdn = await urlKeyedCache(origin);
			try {
				const { page, errors, requests } = await open(browser, '/', cdn.origin);
				await page.locator('[data-nav="other"]').click();
				await landedOn(page, 'other');
				expect(page.url()).toBe(`${cdn.origin}/other`);
				expect(requests).toContain('/other fragment');
				const load = await page.goto(`${cdn.origin}/other`);
				expect(await load?.text()).not.toContain(FRAGMENT_REGION_END);
				await page.locator('[data-tap]').click();
				await expect.poll(() => text(page, '[data-taps]')).toBe('1');
				expect(errors).toEqual([]);
				await page.close();

				cdn.clear();
				const reverse = await open(browser, '/other', cdn.origin);
				const documents: string[] = [];
				reverse.page.on('request', (request) => {
					if (request.resourceType() === 'document')
						documents.push(new URL(request.url()).pathname);
				});
				await reverse.page.goto(`${cdn.origin}/`);
				await reverse.page.locator('[data-nav="other"]').click();
				await landedOn(reverse.page, 'other');
				expect(documents).toEqual(['/']);
				expect(reverse.page.url()).toBe(`${cdn.origin}/other`);
				expect(await reverse.page.locator('[data-async-container]').count()).toBe(1);
				await reverse.page.locator('[data-tap]').click();
				await expect.poll(() => text(reverse.page, '[data-taps]')).toBe('1');
				expect(reverse.errors).toEqual([]);
				await reverse.page.close();
			} finally {
				await cdn.close();
			}
		});

		test('a click whose route chunk a deploy removed loads the page again once, then clicks work', async () => {
			const { page, documents } = await openAfterDeploy(browser, true);
			const reloaded = page.waitForEvent('load');
			await page.locator('[data-increment]').click();
			await reloaded;
			await page.locator('[data-increment]').click();
			await expect.poll(() => text(page, '[data-count]')).toBe('1');
			expect(documents).toEqual(['/', '/']);
			await page.close();
		});

		test('a route chunk that stays missing reloads the page at most once', async () => {
			const { page, documents } = await openAfterDeploy(browser, false);
			const reloaded = page.waitForEvent('load');
			await page.locator('[data-increment]').click();
			await reloaded;
			await page.locator('[data-increment]').click();
			await page.waitForTimeout(500);
			expect(documents).toEqual(['/', '/']);
			expect(await text(page, '[data-count]')).toBe('0');
			await page.close();
		});
	});
}
