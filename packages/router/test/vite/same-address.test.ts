import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, firefox, webkit, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { fragmentPageUrl } from '../../src/vite/fragment-navigation.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A link, a form or navigate() to the address shown does what a browser does with a plain page, in place.

vi.setConfig({ testTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-same-address-app-'));
	await cp(resolve(import.meta.dirname, '../fixtures/same-address-app'), root, {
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
	// The idle tier off, so every page the server renders below was asked for by the press under test.
	await buildFixture({
		root,
		router: { prefetch: { idle: 'none' } },
		nitro: {
			routeRules: {
				'/built': { prerender: true },
				'/_markless/fragment/built': { prerender: true },
			},
		},
	});
}, 240_000);

afterAll(async () => {
	if (root) await rm(root, { recursive: true, force: true });
});

// `expect.poll` finds its test through a global, which a test ending in another browser clears.
const poll = <T>(read: () => T | Promise<T>, { timeout = 5000 } = {}) => {
	const until = (check: (value: T) => void) =>
		vi.waitFor(async () => check(await read()), { timeout });
	return {
		toBe: (wanted: T) => until((value) => expect(value).toBe(wanted)),
		toEqual: (wanted: T) => until((value) => expect(value).toEqual(wanted)),
		toBeGreaterThan: (least: number) => until((value) => expect(value).toBeGreaterThan(least)),
		not: { toBe: (unwanted: T) => until((value) => expect(value).not.toBe(unwanted)) },
	};
};

// The browsers run beside one another, each against its own server; its tests one by one.
describe.concurrent.each([
	['chromium', chromium],
	...(existsSync(firefox.executablePath()) ? [['firefox', firefox] as const] : []),
	['webkit', webkit],
] as const)('%s', (name, type) =>
	describe('the address shown', { concurrent: false }, () => {
		let browser: Browser | undefined;
		let server: BuiltServer | undefined;
		beforeAll(async () => {
			// Its own counts, so another browser's visits never show in them.
			server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
				env: {
					PATH: process.env.PATH,
					HOST: '127.0.0.1',
					SERVED_FILE: join(root, `served-${name}-`),
				},
			});
			browser = await launchBrowser(type);
		}, 60_000);
		afterAll(async () => {
			await browser?.close();
			await server?.close();
		});

		async function open(path = '/') {
			const page = await browser!.newPage({ viewport: { width: 900, height: 600 } });
			const errors: string[] = [];
			const asked: string[] = [];
			page.on('pageerror', (error) => errors.push(error.message));
			page.on('request', (request) => {
				const url = fragmentPageUrl(new URL(request.url()));
				if (url) asked.push(url.pathname + url.search);
			});
			await page.goto(server!.origin + path);
			// Lost by a document load, so a page still carrying it moved in place.
			await page.evaluate(() => void ((window as { kept?: true }).kept = true));
			return { page, errors, asked };
		}
		const text = (page: Page, selector: string) => page.locator(selector).textContent();
		const press = (page: Page, selector: string) =>
			page.locator(selector).evaluate((element) => (element as HTMLElement).click());
		const inPlace = (page: Page) =>
			page.evaluate(() => (window as { kept?: true }).kept === true);
		const entries = (page: Page) => page.evaluate(() => history.length);
		const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
		const served = async (key: 'home' | 'built' | 'late') =>
			(
				(await (await fetch(`${server!.origin}/api/served`)).json()) as Record<
					string,
					number
				>
			)[key]!;
		const wake = async (page: Page) => {
			await page.locator('[data-other], [data-link]').first().focus();
			await page.waitForFunction(() => '__marklessFragmentNav' in document);
		};
		// The page's own state, moved off what the server renders.
		const use = async (page: Page) => {
			await press(page, '[data-tap]');
			await poll(() => text(page, '[data-tap]')).toBe('taps 1');
			await page.fill('[data-field]', 'mine');
			// Firefox scrolls to the caret a frame after the fill, on any page.
			await page.evaluate(
				() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
			);
			await page.evaluate(() => {
				document.querySelector('details')!.open = true;
				window.scrollTo(0, 500);
			});
		};
		const nextServed = (page: Page, before: string | null) =>
			poll(() => text(page, '[data-served]')).not.toBe(before);

		test.each([
			['Link', '[data-link]'],
			['a plain anchor', '[data-plain]'],
			['an anchor with an empty href', '[data-empty-href]'],
			['navigate()', '[data-go]'],
		])(
			'%s to the address shown reads the page again: new values, fresh state, the top, no history entry',
			async (_, selector) => {
				const { page, errors, asked } = await open();
				const before = await entries(page);
				// The first press lands before the router code has woken, the second after.
				for (let turn = 1; turn <= 2; turn++) {
					await use(page);
					const shown = await text(page, '[data-served]');
					await press(page, selector);
					await nextServed(page, shown);
					expect(asked).toHaveLength(turn);
					expect(await text(page, '[data-tap]')).toBe('taps 0');
					expect(await page.inputValue('[data-field]')).toBe('served');
					expect(await page.evaluate(() => document.querySelector('details')!.open)).toBe(
						false,
					);
					expect(await scrollY(page)).toBe(0);
					expect(await entries(page)).toBe(before);
					expect(await inPlace(page)).toBe(true);
					expect(page.url()).toBe(`${server!.origin}/`);
				}
				expect(errors).toEqual([]);
				await page.close();
			},
		);

		test('a page the browser may keep for a while is still asked for at every press', async () => {
			const { page, asked, errors } = await open('/?q=kept');
			for (let turn = 1; turn <= 3; turn++) {
				const shown = await text(page, '[data-served]');
				await press(page, '[data-empty-href]');
				await nextServed(page, shown);
				expect(asked).toHaveLength(turn);
			}
			expect(errors).toEqual([]);
			await page.close();
		});

		test('scroll: false keeps the scroll position while the values are read again', async () => {
			const { page, errors } = await open();
			// Nothing typed first: browsers scroll to a focused field by themselves.
			await page.evaluate(() => window.scrollTo(0, 500));
			const shown = await text(page, '[data-served]');
			await press(page, '[data-stay]');
			await nextServed(page, shown);
			expect(await scrollY(page)).toBe(500);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a shared layout keeps its own state and what is typed in it', async () => {
			const { page, errors } = await open();
			await press(page, '[data-shell-press]');
			await poll(() => text(page, '[data-shell-press]')).toBe('shell 1');
			await page.focus('[data-shell-field]');
			await page.keyboard.type('half a wo');
			const shown = await text(page, '[data-served]');
			await press(page, '[data-link]');
			await nextServed(page, shown);
			expect(await text(page, '[data-shell-press]')).toBe('shell 1');
			expect(await page.inputValue('[data-shell-field]')).toBe('half a wo');
			await page.keyboard.type('rd');
			expect(await page.inputValue('[data-shell-field]')).toBe('half a word');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a hash of this page is the browser’s: nothing is read again; without it the page is, in a new entry', async () => {
			const { page, errors, asked } = await open();
			await use(page);
			const before = await entries(page);
			await press(page, '[data-hash]');
			await poll(() => scrollY(page)).toBeGreaterThan(1000);
			await page.evaluate(() => window.scrollTo(0, 500));
			await press(page, '[data-hash]');
			await poll(() => scrollY(page)).toBeGreaterThan(1000);
			expect(await entries(page)).toBe(before + 1);
			for (const selector of ['[data-hash-top]', '[data-hash-empty]']) {
				await page.evaluate(() => window.scrollTo(0, 500));
				await press(page, selector);
				await poll(() => scrollY(page)).toBe(0);
			}
			expect(await entries(page)).toBe(before + 3);
			expect(await text(page, '[data-tap]')).toBe('taps 1');
			expect(asked).toEqual([]);
			await press(page, '[data-hash]');
			const shown = await text(page, '[data-served]');
			await press(page, '[data-link]');
			await nextServed(page, shown);
			expect(await entries(page)).toBe(before + 5);
			expect(new URL(page.url()).hash).toBe('');
			expect(await scrollY(page)).toBe(0);
			expect(await inPlace(page)).toBe(true);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a GET form to the address shown reads the page again', async () => {
			const { page, errors, asked } = await open('/?q=1');
			const before = await entries(page);
			const shown = await text(page, '[data-served]');
			await press(page, '[data-find]');
			await nextServed(page, shown);
			expect(asked).toEqual(['/?q=1']);
			expect(await entries(page)).toBe(before);
			expect(await inPlace(page)).toBe(true);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('pressed twice quickly, the newest answer shows, once, and Back leaves the page', async () => {
			const { page, errors } = await open('/other');
			await press(page, '[data-home]');
			await page.waitForSelector('[data-page="home"]');
			await wake(page);
			await page.evaluate(() => {
				const seen: string[] = ((window as { seen?: string[] }).seen = []);
				new MutationObserver(() => {
					const now = document.querySelector('[data-served]')?.textContent ?? 'empty';
					if (seen.at(-1) !== now) seen.push(now);
				}).observe(document.body, { childList: true, subtree: true, characterData: true });
			});
			// The first answer is held back past the second.
			let first = true;
			await page.route(
				(url) => fragmentPageUrl(url)?.pathname === '/',
				async (route) => {
					if (!first) return route.continue();
					first = false;
					const answer = await route.fetch().catch(() => undefined);
					await new Promise((done) => setTimeout(done, 600));
					await (answer ? route.fulfill({ response: answer }) : route.abort()).catch(
						() => {},
					);
				},
			);
			await page.evaluate(() => {
				const link = document.querySelector<HTMLElement>('[data-link]')!;
				link.click();
				setTimeout(() => link.click(), 100);
			});
			await page.waitForTimeout(1200);
			const newest = String(await served('home'));
			expect(await text(page, '[data-served]')).toBe(newest);
			const seen = await page.evaluate(() => (window as { seen?: string[] }).seen!);
			expect(seen).toEqual([newest]);
			await page.goBack();
			await page.waitForSelector('[data-page="other"]');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a page whose values take long stays as it is until they are all here', async () => {
			const { page, errors } = await open('/slow');
			await page.waitForSelector('[data-late]');
			const shown = await text(page, '[data-late]');
			await page.evaluate(() => {
				const seen: string[] = ((window as { seen?: string[] }).seen = []);
				// Every painted frame.
				const look = () => {
					const late = document.querySelector<HTMLElement>('[data-late]');
					const now = late?.checkVisibility() ? late.textContent! : 'nothing';
					if (seen.at(-1) !== now) seen.push(now);
					requestAnimationFrame(look);
				};
				look();
			});
			await press(page, '[data-link]');
			await page.waitForTimeout(800);
			expect(await text(page, '[data-late]')).toBe(shown);
			await poll(() => text(page, '[data-late]'), { timeout: 5000 }).not.toBe(shown);
			await poll(() => page.evaluate(() => (window as { seen?: (string | null)[] }).seen!)).toEqual([
				shown,
				await text(page, '[data-late]'),
			]);
			expect(errors).toEqual([]);
			await page.close();
		});

		test.each([
			['with links, once the router code loaded', '/'],
			['without links, before it', '/alone'],
		])(
			'a save on its way lands first: the page is never shown without it (%s)',
			async (_, path) => {
				const { page, errors, asked } = await open(path);
				if (path === '/') await wake(page);
				else
					expect(await page.evaluate(() => '__marklessFragmentNav' in document)).toBe(
						false,
					);
				const saved = Number(await text(page, '[data-saved]'));
				await press(page, '[data-save]');
				await poll(() => text(page, '[data-sent]')).toBe('1');
				await press(page, '[data-go]');
				await page.waitForTimeout(400);
				expect(await text(page, '[data-sent]')).toBe('1');
				await poll(() => text(page, '[data-saved]'), { timeout: 5000 }).toBe(
					String(saved + 1),
				);
				expect(asked).toHaveLength(1);
				expect(errors).toEqual([]);
				await page.close();
			},
		);

		test('pressed while another page is on its way, it cancels that page, stays, and leaves no entry behind', async () => {
			const { page, errors } = await open('/other');
			await press(page, '[data-home]');
			await page.waitForSelector('[data-page="home"]');
			await wake(page);
			const shown = await text(page, '[data-served]');
			await page.evaluate(() => {
				document.querySelector<HTMLElement>('[data-slow]')!.click();
				setTimeout(() => document.querySelector<HTMLElement>('[data-link]')!.click(), 150);
			});
			await nextServed(page, shown);
			await page.waitForTimeout(1800);
			expect(await page.locator('[data-page]').getAttribute('data-page')).toBe('home');
			expect(page.url()).toBe(`${server!.origin}/`);
			expect(
				await page.evaluate(
					() =>
						(history.state as { __marklessFragment?: { waiting?: unknown } })
							.__marklessFragment?.waiting,
				),
			).toBeUndefined();
			await page.goBack();
			await page.waitForSelector('[data-page="other"]');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a link pressed right after it wins, before the router code has loaded and after', async () => {
			for (const woken of [false, true]) {
				const { page, errors } = await open();
				if (woken) await wake(page);
				await page.evaluate(() => {
					document.querySelector<HTMLElement>('[data-link]')!.click();
					document.querySelector<HTMLElement>('[data-other]')!.click();
				});
				await page.waitForSelector('[data-page="other"]');
				await page.waitForTimeout(500);
				expect(new URL(page.url()).pathname).toBe('/other');
				await page.goBack();
				await page.waitForSelector('[data-page="home"]');
				expect(errors).toEqual([]);
				await page.close();
			}
		});

		test('a page written at build time starts afresh from the browser’s copy, without the server', async () => {
			for (const arrive of ['load', 'link'] as const) {
				const { page, errors, asked } = await open(arrive === 'load' ? '/built' : '/');
				if (arrive === 'link') {
					await press(page, '[data-built]');
					await page.waitForSelector('[data-page="built"]');
				}
				const [askedBefore, before] = [asked.length, await served('built')];
				for (let turn = 0; turn < 2; turn++) {
					await press(page, '[data-tap]');
					await poll(() => text(page, '[data-tap]')).toBe('taps 1');
					await page.evaluate(() => window.scrollTo(0, 500));
					await press(page, '[data-link]');
					await poll(() => text(page, '[data-tap]')).toBe('taps 0');
					expect(await scrollY(page)).toBe(0);
					expect(await text(page, '[data-served]')).toBe('0');
				}
				expect(asked).toHaveLength(askedBefore);
				expect(await served('built')).toBe(before);
				expect(await inPlace(page)).toBe(true);
				await press(page, '[data-other]');
				await page.waitForSelector('[data-page="other"]');
				expect(errors).toEqual([]);
				await page.close();
			}
		});
	}),
);
