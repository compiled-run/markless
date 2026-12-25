import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, webkit, type Browser, type BrowserType, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { HELD_SCRIPT_ATTRIBUTE, HELD_TEXTS_ATTRIBUTE, HELD_TEXTS_HEADER } from '@markless/web/held-script';
import { fragmentPageUrl, fragmentRequestUrl, headTextName } from '../../src/vite/fragment-navigation.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A page swapped in place runs its scripts as a fresh load of it would: head additions first,
// classic scripts in document order, then deferred and module scripts, then its load listeners.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let origin = '';
let close: (() => Promise<void>) | undefined;

beforeAll(async () => {
	const root = await mkdtemp(join(tmpdir(), 'markless-fragment-scripts-app-'));
	await cp(resolve(import.meta.dirname, '../fixtures/fragment-scripts-app'), root, {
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
	await buildFixture({
		root,
	});
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	origin = server.origin;
	close = async () => {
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
	readonly documents: string[];
	// Every page asked for in place since the landing, with the texts its request says the document holds.
	readonly asked: { readonly path: string; readonly held: string }[];
};

async function open(browser: Browser, path: string, prepare?: (page: Page) => Promise<unknown>): Promise<Session> {
	const page = await browser.newPage();
	const errors: string[] = [];
	const documents: string[] = [];
	const asked: { path: string; held: string }[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	page.on('request', (request) => {
		const url = new URL(request.url());
		const fragment = fragmentPageUrl(url);
		if (fragment) asked.push({ path: fragment.pathname, held: request.headers()[HELD_TEXTS_HEADER] ?? '' });
		if (request.resourceType() === 'document' && !fragment)
			documents.push(url.pathname);
	});
	await prepare?.(page);
	await page.goto(origin + path, { waitUntil: 'load' });
	return { page, errors, documents, asked };
}

const read = (page: Page, name: string) =>
	page.evaluate((key) => (window as unknown as Record<string, unknown>)[key], name);

const landedOn = (page: Page, name: string) =>
	page.waitForFunction(
		(expected) => document.querySelector('[data-page]')?.getAttribute('data-page') === expected,
		name,
	);

const freshLoadOrder = [
	'head-inline',
	'library',
	'inline:Hello reader',
	'late',
	'after-late:late ready',
	'define',
	'deferred',
	'module-inline',
	'module-src',
	'DOMContentLoaded',
	'load',
];

async function settled(page: Page): Promise<unknown> {
	await expect.poll(() => read(page, '__order')).toContain('load');
	await expect.poll(() => read(page, '__asyncRuns')).toBe(1);
	return read(page, '__order');
}

test('an answer names only the head texts its request does, and is the full answer once they are back', async () => {
	const url = fragmentRequestUrl(`${origin}/library`);
	const plain = await fetch(url);
	const whole = await plain.text();
	expect(plain.headers.get('x-markless-head-texts')).toBeNull();
	const texts = new Map(
		[...whole.slice(0, whole.indexOf('</head>')).matchAll(/<(script|style)[^>]*>([^]*?)<\/\1>/g)]
			.filter(([, , text]) => text!.length >= 100)
			.map(([, , text]) => [headTextName(text!), text!]),
	);
	expect(texts.size).toBeGreaterThanOrEqual(2);
	const answer = await fetch(url, { headers: { 'x-markless-head-texts': [...texts.keys(), 'unknown'].join() } });
	expect(answer.headers.get('vary')).toContain('x-markless-head-texts');
	const left = answer.headers.get('x-markless-head-texts')!.split(',');
	expect(left.toSorted()).toEqual([...texts.keys()].toSorted());
	const lean = await answer.text();
	expect(lean.length).toBeLessThan(whole.length - 100);
	expect(
		left.reduce((page, name) => page.replaceAll(` data-markless-head-text="${name}">`, () => `>${texts.get(name)}`), lean),
	).toBe(whole);
	const document = await fetch(`${origin}/library`, { headers: { 'x-markless-head-texts': [...texts.keys()].join() } });
	expect(document.headers.get('x-markless-head-texts')).toBeNull();
});

for (const [name, browserType] of [
	['chromium', chromium],
	['webkit', webkit],
] as ReadonlyArray<readonly [string, BrowserType]>) {
	describe(`scripts on a page swapped in place (${name})`, () => {
		let browser: Browser;
		beforeAll(async () => {
			browser = await launchBrowser(browserType);
		});
		afterAll(async () => {
			await browser?.close();
		});

		test('a full load of the page runs its scripts in the order the swap must match', async () => {
			const { page, errors } = await open(browser, '/library');
			expect(await settled(page)).toEqual(freshLoadOrder);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('the head library, body scripts and inline handlers work after an in-place swap', async () => {
			const { page, errors, documents } = await open(browser, '/');
			expect(await read(page, '__sharedRuns')).toBe(1);
			await page.locator('[data-go="library"]').click();
			await landedOn(page, 'library');
			expect(await settled(page)).toEqual(freshLoadOrder);
			expect(documents).toEqual(['/']);
			expect(await page.title()).toBe('Library page');
			expect(await page.locator('[data-greeting]').textContent()).toBe('Hello reader');
			await page.locator('[data-onclick]').click();
			expect(await page.locator('[data-tapped]').textContent()).toBe('tapped Hello button');
			await page.locator('[data-tap]').click();
			await expect.poll(() => page.locator('[data-taps]').textContent()).toBe('1');
			// The same external file on both pages, and the shell's own, already ran on this document.
			expect(await read(page, '__sharedRuns')).toBe(1);
			expect(await read(page, '__shellRuns')).toBe(1);
			expect(await read(page, '__libraryRuns')).toBe(1);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a page boots from the scripts the landing held, without waiting for their file', async () => {
			let answering = true;
			// Routed from the start: Playwright misses a request made while a route is being added.
			const { page, errors, asked } = await open(browser, '/library', (opened) =>
				opened.route('**/page-scripts-*.js', (route) => (answering ? route.continue() : undefined)),
			);
			await settled(page);
			const held = page.locator(`script[${HELD_TEXTS_ATTRIBUTE}]`).first();
			const file = (await held.getAttribute(HELD_TEXTS_ATTRIBUTE))!.split('#')[0]!;
			expect((await fetch(origin + file)).headers.get('cache-control')).toContain('immutable');
			// Never answered: whatever waits for it never happens.
			answering = false;
			await page.locator('[data-go="plain"]').click();
			await landedOn(page, 'plain');
			await page.locator('[data-go="library"]').click();
			await landedOn(page, 'library');
			// The landing's own scripts are gone by now: the page swapped in holds them instead.
			expect(await page.locator(`script[${HELD_TEXTS_ATTRIBUTE}^="${file}#"]`).count()).toBeGreaterThan(0);
			// Asked ahead of the click or by it, always from the landing.
			expect(asked.find(({ path }) => path === '/')!.held).toContain(`${file}#`);
			await page.locator('[data-tap]').click();
			await expect.poll(() => page.locator('[data-taps]').textContent()).toBe('1');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a page comes without the head scripts and styles its document holds, and shows them as a full answer would', async () => {
			const answers: { left: string | undefined; text: string }[] = [];
			const { page, errors, documents } = await open(browser, '/', (opened) =>
				opened.route(`${origin}/_markless/fragment/library`, async (route) => {
					const response = await route.fetch();
					answers.push({ left: response.headers()['x-markless-head-texts'], text: await response.text() });
					await route.fulfill({ response });
				}),
			);
			const head = () =>
				page.evaluate(() =>
					[...document.head.querySelectorAll('script:not([src]),style')].map(({ outerHTML }) => outerHTML),
				);
			const site = (await head()).filter((html) => html.includes('site'));
			expect(site.length).toBe(2);
			// The first press may be answered before the code that names them is here.
			await page.locator('[data-go="library"]').hover();
			await landedOn(page, 'plain');
			await page.locator('[data-go="library"]').click();
			await landedOn(page, 'library');
			await settled(page);
			expect(await head()).toEqual(expect.arrayContaining(site));
			expect(await read(page, '__siteRuns')).toBe(1);
			const lean = answers.filter(({ left }) => left);
			expect(lean.length).toBeGreaterThan(0);
			expect(lean.length).toBe(answers.length);
			for (const { left, text } of lean) {
				expect(left!.split(',').length).toBe(2);
				expect(text).not.toContain('word for word');
				expect(text).not.toContain('carried-by-every-page');
			}
			expect(documents).toEqual(['/']);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('an answer that leaves out a text this document does not hold loads the page as a document', async () => {
			const { page, errors, documents } = await open(browser, '/', (opened) =>
				opened.route(`${origin}/_markless/fragment/library`, async (route) => {
					const response = await route.fetch();
					await route.fulfill({ response, headers: { ...response.headers(), 'x-markless-head-texts': 'another' } });
				}),
			);
			await page.locator('[data-go="library"]').click();
			await landedOn(page, 'library');
			await settled(page);
			expect(documents).toEqual(['/', '/library']);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a page whose document holds no scripts yet comes with its own', async () => {
			const { page, errors } = await open(browser, '/');
			await page.route('**/page-scripts-*.js', () => {});
			await page.locator('[data-go="library"]').click();
			await landedOn(page, 'library');
			await page.locator('[data-tap]').click();
			await expect.poll(() => page.locator('[data-taps]').textContent()).toBe('1');
			expect(errors).toEqual([]);
			await page.close();
		});

		test('a page names the build\'s inline scripts, and boots whichever build\'s file it names', async () => {
			const landing = await (await fetch(`${origin}/library`)).text();
			const [held] = new RegExp(` ${HELD_TEXTS_ATTRIBUTE}="([^"#]+)#`).exec(landing)!.slice(1);
			// A cache may answer with a page made for a tab that holds every text.
			const holding = { [HELD_TEXTS_HEADER]: `${held}#${Array.from({ length: 64 }, (_, at) => `${at}.0.0`).join()}` };
			const answer = await (await fetch(fragmentRequestUrl(`${origin}/library`), { headers: holding })).text();
			const named = [...answer.matchAll(new RegExp(` ${HELD_SCRIPT_ATTRIBUTE}="([^"]+)"`, 'g'))];
			expect(named.length).toBeGreaterThan(0);
			const file = named[0]![1]!;
			// An older tab's swap code does not know the attribute, so it runs the script as it was served.
			for (const olderTab of [false, true]) {
				const asked: string[] = [];
				const newer = file.replace('.js', '-newer.js');
				// All in place before the page loads: it fetches the library page ahead on its own.
				const { page, errors, documents } = await open(browser, '/', async (opened) => {
					opened.on('request', (request) => asked.push(new URL(request.url()).pathname));
					await opened.route(`${origin}/_markless/fragment/**`, async (route) => {
						await route.continue({ headers: { ...route.request().headers(), ...holding } });
					});
					await opened.route(origin + newer, async (route) =>
						route.fulfill({ response: await route.fetch({ url: origin + file }) }),
					);
					await opened.addInitScript(
						([from, to, unknown]) => {
							const parse = DOMParser.prototype.parseFromString;
							DOMParser.prototype.parseFromString = function (text, type) {
								const next = parse.call(this, text.replaceAll(from!, to!), type);
								const query = next.querySelectorAll.bind(next);
								if (unknown)
									next.querySelectorAll = ((selector: string) =>
										query(selector.includes(unknown) ? 'no-such' : selector)) as never;
								return next;
							};
						},
						[file, newer, olderTab ? HELD_SCRIPT_ATTRIBUTE : ''],
					);
				});
				await page.locator('[data-go="library"]').click();
				await landedOn(page, 'library');
				await expect.poll(() => asked).toContain(newer);
				expect(await page.locator(`script[${HELD_SCRIPT_ATTRIBUTE}]`).count()).toBe(olderTab ? 1 : 0);
				await page.locator('[data-tap]').click();
				await expect.poll(() => page.locator('[data-taps]').textContent()).toBe('1');
				expect(documents).toEqual(['/']);
				expect(errors).toEqual([]);
				await page.close();
			}
		});

		// A chart script reads the markup at the end of the page: whether it runs now or watches from an earlier visit,
		// it never finds a figure only part of whose marks are in.
		test('a long page swapped in over frames shows its scripts each figure whole', async () => {
			const { page, errors } = await open(browser, '/');
			await page.locator('[data-go="tail"]').click();
			await landedOn(page, 'tail');
			await expect
				.poll(() => read(page, '__tailAtReady'))
				.toEqual({ figures: 4, unfinished: 0 });
			expect(await read(page, '__tailAtRun')).toEqual({ figures: 4, unfinished: 0 });
			await page.locator('[data-go="plain"]').click();
			await landedOn(page, 'plain');
			await page.evaluate(
				() => ((window as unknown as Record<string, unknown[]>).__tailSeen.length = 0),
			);
			await page.locator('[data-go="tail"]').click();
			await landedOn(page, 'tail');
			await expect.poll(() => page.locator('[data-tail]').count()).toBe(4);
			await page.evaluate(
				() => new Promise((done) => requestAnimationFrame(() => setTimeout(done))),
			);
			const seen = (await read(page, '__tailSeen')) as number[];
			expect(seen.length).toBeGreaterThan(0);
			expect(seen.filter((unfinished) => unfinished > 0)).toEqual([]);
			expect(await read(page, '__tailRuns')).toBe(1);
			expect(errors).toEqual([]);
			await page.close();
		});

		test('coming back to the page reruns its inline scripts, never a file this document already ran', async () => {
			const { page, errors, documents } = await open(browser, '/');
			await page.locator('[data-go="library"]').click();
			await landedOn(page, 'library');
			await settled(page);
			await page.locator('[data-go="plain"]').click();
			await landedOn(page, 'plain');
			await page.locator('[data-go="library"]').click();
			await landedOn(page, 'library');
			await expect.poll(() => read(page, '__inlineRuns')).toBe(2);
			expect(await page.locator('[data-greeting]').textContent()).toBe('Hello reader');
			await page.locator('[data-onclick]').click();
			expect(await page.locator('[data-tapped]').textContent()).toBe('tapped Hello button');
			await page.locator('[data-tap]').click();
			await expect.poll(() => page.locator('[data-taps]').textContent()).toBe('1');
			for (const counter of [
				'__libraryRuns',
				'__sharedRuns',
				'__shellRuns',
				'__moduleRuns',
				'__asyncRuns',
			])
				expect([counter, await read(page, counter)]).toEqual([counter, 1]);
			expect(documents).toEqual(['/']);
			expect(errors).toEqual([]);
			await page.close();
		});
	});
}
