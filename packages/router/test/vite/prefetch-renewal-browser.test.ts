import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { type Browser } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import type { FragmentNavigationConfig } from '../../src/vite/entries/fragment-entry.ts';
import {
	FRAGMENT_HELD_CHARS,
	FRAGMENT_IDLE_FRAGMENT_BYTES,
	FRAGMENT_IDLE_FRAGMENT_DECODED_BYTES,
	FRAGMENT_PATH_PREFIX,
	FRAGMENT_REGION_END,
	PREFETCH_MARKS,
	fragmentPageUrl,
	runFragmentNavigation,
} from '../../src/vite/fragment-navigation.ts';
import { prefetchPolicy } from '../../src/vite/prefetch-policy.ts';
import { PREFETCH_ATTRIBUTE } from '../../src/link-attributes.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';

// A link in view since the page loaded answers its press from a page fetched ahead, however long the visitor waited,
// after a write, and when it leads back to the page just left: the press itself starts no fragment fetch.

vi.setConfig({ testTimeout: 30_000 });

const LINK = 'data-link';
const ANSWER_MS = 400;

let browser: Browser;
const servers: Server[] = [];
beforeAll(async () => {
	browser = await launchBrowser();
});
afterAll(async () => {
	await browser?.close();
	for (const server of servers) server.close();
});

type Setup = {
	readonly ttlMs: number;
	readonly links?: number;
	readonly landingBytes?: number;
	/** What the answer for the page the visit began on waits for. */
	readonly landingAnswer?: Promise<void>;
};

function config(setup: Setup): FragmentNavigationConfig {
	const policy = prefetchPolicy({ idle: 'all' });
	return {
		entry: '/entry.js',
		entryImports: [],
		swapModulesAttribute: 'data-swap-modules',
		linkAttribute: LINK,
		prefetchAttribute: PREFETCH_ATTRIBUTE,
		replaceAttribute: 'data-replace',
		scrollAttribute: 'data-scroll',
		routeScriptType: 'x',
		servedHtmlAttributesProperty: 'x',
		servedBodyAttributesProperty: 'x',
		stylesheetKeyAttribute: 'data-css',
		retireProperty: 'x',
		handlingProperty: 'x',
		reaskProperty: 'x',
		editedProperty: '__edited',
		sharedInstances: ['x', 'x'],
		streamExecutorGlobal: 'x',
		streamedArmSelector: 'x',
		streamOpenProperty: 'x',
		pendingDeadlineMs: 5000,
		swapDeadlineMs: 5000,
		renderedEvent: 'rendered',
		requestPrefix: FRAGMENT_PATH_PREFIX,
		heldTexts: ['data-texts', 'x-texts'],
		heldHead: ['data-head-text', 'x-head-texts', 100],
		heldReferences: ['data-refers', 0, '|'],
		regionEndMarker: FRAGMENT_REGION_END,
		appendMarker: '<!--append-->',
		pageEndComment: 'end',
		pageStartComment: 'start',
		containerAttributes: ['x', 'x'],
		keepAttributes: ['', '', '', '', ''],
		documentLoads: false,
		hoverDwellMs: 20,
		prefetchTtlMs: setup.ttlMs,
		heldChars: FRAGMENT_HELD_CHARS,
		prefetchConnections: policy.concurrency,
		pressHoldMs: 1000,
		guessBudget: policy.budget,
		prefetchMarks: PREFETCH_MARKS,
		strictMoves: true,
		prefetchOn: policy.levels,
		endpointPrefixes: ['/api'],
		idleFragments: 6,
		idleFragmentBytes: FRAGMENT_IDLE_FRAGMENT_BYTES,
		idleFragmentDecodedBytes: FRAGMENT_IDLE_FRAGMENT_DECODED_BYTES,
		idleWithoutConnectionInfo: true,
		prefetch: true,
		pages: ['/', '/p/:'],
	};
}

// Four links in view; the swap stub takes the page fetched ahead as the real swap does, then shows the destination.
function landing(setup: Setup): string {
	const count = setup.links ?? 4;
	const links = Array.from(
		{ length: count },
		(_, index) =>
			`<a ${LINK} href="/p/${index}" style="position:absolute;left:20px;top:${index * 40 + 45}px;height:30px;width:200px">page ${index}</a>`,
	).join('');
	const routes = Object.fromEntries([
		['/', []],
		...Array.from({ length: count }, (_, i) => [`/p/${i}`, []]),
	]);
	return `<!doctype html><html><head></head><body style="margin:0">${links}<p>no links here</p><!--${'x'.repeat(setup.landingBytes ?? 0)}--><script>
const d = document;
d.__marklessFragmentIdle = Promise.resolve(true);
const navigate = async (_d, url) => {
	const state = d.__marklessFragmentNav;
	state.prefetches.delete(url.pathname + url.search);
	state.shown = url.pathname;
	history.pushState(null, '', url.href);
	state.rescan();
};
const run = (${runFragmentNavigation.toString()});
run(d, ${JSON.stringify(config(setup))}, ${JSON.stringify(routes)}, async () => ({ navigate }), new Set(), new Map(), undefined, new URL(location.href), () => false, (href) => location.assign(href));
</script></body></html>`;
}

async function open(setup: Setup) {
	const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
	await page.addInitScript((prefix) => {
		const w = window as unknown as Record<string, unknown>;
		const idle: (() => void)[] = [];
		w.requestIdleCallback = (callback: () => void) => idle.push(callback);
		w.__idle = () => idle.splice(0).map((callback) => callback()).length;
		let hidden = false;
		Object.defineProperty(document, 'visibilityState', {
			configurable: true,
			get: () => (hidden ? 'hidden' : 'visible'),
		});
		w.__hide = (value: boolean) => {
			hidden = value;
			document.dispatchEvent(new Event('visibilitychange'));
		};
		const fetches: { path: string; at: number }[] = [];
		w.__fetches = fetches;
		const send = window.fetch;
		window.fetch = function (input: RequestInfo | URL, init?: RequestInit) {
			const url = new URL(String(input), location.href);
			if (url.pathname.startsWith(`${prefix}/`))
				fetches.push({ path: url.pathname.slice(prefix.length), at: performance.now() });
			return send.call(this, input, init);
		};
	}, FRAGMENT_PATH_PREFIX);
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	const server = createServer(async (request, response) => {
		const url = new URL(request.url!, 'http://localhost');
		const destination = fragmentPageUrl(url);
		if (!destination) {
			const document = url.pathname === '/';
			response.writeHead(200, { 'content-type': document ? 'text/html' : 'text/javascript' });
			return response.end(document ? landing(setup) : '');
		}
		await new Promise((done) => setTimeout(done, ANSWER_MS));
		if (destination.pathname === '/') await setup.landingAnswer;
		response.writeHead(200, { 'content-type': 'text/html;charset=utf-8' });
		response.end(`<main>${destination.pathname}</main>${FRAGMENT_REGION_END}`);
	});
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	servers.push(server);
	await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
	const fetches = () =>
		page.evaluate(() =>
			(window as unknown as { __fetches: { path: string; at: number }[] }).__fetches.slice(),
		);
	const idle = () =>
		page.evaluate(() => (window as unknown as { __idle: () => number }).__idle());
	const s = {
		page,
		errors,
		fetches,
		idle,
		// Waits ms of wall time, running the idle callbacks the page queues as a browser at rest would.
		rest: async (ms: number) => {
			const until = Date.now() + ms;
			while (Date.now() < until) {
				await idle();
				await page.waitForTimeout(50);
			}
		},
		hide: (hidden: boolean) =>
			page.evaluate(
				(hidden) => (window as unknown as { __hide: (v: boolean) => void }).__hide(hidden),
				hidden,
			),
		// Whether the page fetched ahead for path is held and still usable now.
		onHand: (path: string) =>
			page.evaluate((path) => {
				const state = (
					document as unknown as {
						__marklessFragmentNav: {
							prefetches: Map<string, { phase: number }>;
							fresh: (entry: unknown, now: number) => boolean;
						};
					}
				).__marklessFragmentNav;
				const entry = state.prefetches.get(path);
				return !!entry && entry.phase === 2 && state.fresh(entry, performance.now());
			}, path),
		// Presses the link to path and returns the fragment fetches of path that started at or after the press.
		press: async (path: string) => {
			const box = (await page.locator(`a[href="${path}"]`).boundingBox())!;
			const before = (await fetches()).length;
			await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
			await expect.poll(() => page.evaluate(() => location.pathname)).toBe(path);
			return (await fetches()).slice(before).filter((fetch) => fetch.path === path).length;
		},
	};
	// The page's first idle moment arms guessing; the idle scan's fetches arrive one answer later.
	await s.rest(ANSWER_MS * 2 + 300);
	return s;
}

describe('a link in view answers its press from a page fetched ahead', () => {
	test('after the visitor waited past the time a page fetched ahead stays usable', async () => {
		const ttlMs = 1500;
		const s = await open({ ttlMs });
		expect(await s.onHand('/p/2')).toBe(true);
		await s.rest(ttlMs * 3);
		expect(await s.onHand('/p/2')).toBe(true);
		expect(await s.press('/p/2')).toBe(0);
		expect(s.errors).toEqual([]);
		await s.page.close();
	});

	test('after a write the page sent has finished', async () => {
		const s = await open({ ttlMs: 30_000 });
		expect(await s.onHand('/p/2')).toBe(true);
		await s.page.evaluate(() =>
			fetch('/api/save', { method: 'POST' }).then((response) => response.text()),
		);
		await s.rest(ANSWER_MS * 2 + 300);
		expect(await s.onHand('/p/2')).toBe(true);
		expect(await s.press('/p/2')).toBe(0);
		expect(s.errors).toEqual([]);
		await s.page.close();
	});

	test('when it leads back to the page just left', async () => {
		const s = await open({ ttlMs: 30_000 });
		expect(await s.press('/p/0')).toBe(0);
		await s.rest(ANSWER_MS * 2 + 300);
		expect(await s.press('/p/1')).toBe(0);
		await s.rest(ANSWER_MS * 2 + 300);
		expect(await s.onHand('/p/0')).toBe(true);
		expect(await s.press('/p/0')).toBe(0);
		expect(s.errors).toEqual([]);
		await s.page.close();
	});
});

describe('the page the visit began on, once left', () => {
	const held = (s: { page: Page }) =>
		s.page.evaluate(() => {
			const state = (
				document as unknown as {
					__marklessFragmentNav: {
						prefetches: Map<string, { phase: number; writes: number }>;
						landing?: readonly [string, { phase: number; writes: number }];
						writes: number;
					};
				}
			).__marklessFragmentNav;
			const entry = state.prefetches.get('/') ?? (state.landing?.[0] === '/' ? state.landing[1] : undefined);
			return !!entry && entry.phase === 2 && entry.writes === state.writes;
		});
	const asked = async (s: { fetches: () => Promise<{ path: string }[]> }) =>
		(await s.fetches()).filter((fetch) => fetch.path === '/').length;

	test('is fetched once at idle and kept for Back however long the visitor stays', async () => {
		const ttlMs = 1200;
		const s = await open({ ttlMs });
		expect(await asked(s)).toBe(0);
		await s.press('/p/0');
		await s.rest(ttlMs * 3);
		expect(await held(s)).toBe(true);
		expect(await asked(s)).toBe(1);
		await s.press('/p/1');
		await s.rest(ANSWER_MS * 2 + 300);
		expect(await asked(s)).toBe(1);
		expect(s.errors).toEqual([]);
		await s.page.close();
	});

	test('a click while it is still arriving does not cancel it, so it is asked for once', async () => {
		const { promise: landingAnswer, resolve: answerLanding } = Promise.withResolvers<void>();
		const s = await open({ ttlMs: 30_000, landingAnswer });
		await s.press('/p/0');
		await s.idle();
		expect(await asked(s)).toBe(1);
		expect(await held(s)).toBe(false);
		await s.press('/p/1');
		expect(await held(s)).toBe(false);
		answerLanding();
		await s.rest(ANSWER_MS * 2 + 300);
		expect(await held(s)).toBe(true);
		expect(await asked(s)).toBe(1);
		expect(s.errors).toEqual([]);
		await s.page.close();
	});

	test('is never asked for when it is over the size a guess may read', async () => {
		const s = await open({ ttlMs: 30_000, landingBytes: FRAGMENT_IDLE_FRAGMENT_BYTES });
		await s.press('/p/0');
		await s.rest(ANSWER_MS * 2 + 300);
		expect(await asked(s)).toBe(0);
		expect(s.errors).toEqual([]);
		await s.page.close();
	});

	test('is fetched again after a write', async () => {
		const s = await open({ ttlMs: 30_000 });
		await s.press('/p/0');
		await s.rest(ANSWER_MS * 2 + 300);
		await s.page.evaluate(() => fetch('/api/save', { method: 'POST' }).then((response) => response.text()));
		await s.rest(ANSWER_MS * 2 + 300);
		expect(await held(s)).toBe(true);
		expect(await asked(s)).toBe(2);
		expect(s.errors).toEqual([]);
		await s.page.close();
	});
});

describe('renewing costs nothing where it is not needed', () => {
	test('a page with no page links fetches nothing however long it stays', async () => {
		const ttlMs = 300;
		const s = await open({ ttlMs, links: 0 });
		await s.rest(ttlMs * 6);
		expect(await s.fetches()).toEqual([]);
		await s.page.close();
	});

	test('a hidden tab fetches nothing again while it stays hidden', async () => {
		const ttlMs = 600;
		const s = await open({ ttlMs });
		expect((await s.fetches()).length).toBeGreaterThanOrEqual(4);
		await s.hide(true);
		const fetched = (await s.fetches()).length;
		await s.rest(ttlMs * 4);
		expect((await s.fetches()).length).toBe(fetched);
		await s.hide(false);
		await s.rest(ttlMs / 2);
		const renewed = (await s.fetches()).length - fetched;
		expect(renewed).toBeGreaterThan(0);
		expect(renewed).toBeLessThanOrEqual(4);
		await s.page.close();
	});
});
