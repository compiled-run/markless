import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, firefox, webkit, type Browser, type Page, type Route } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { FRAGMENT_PATH_PREFIX } from '../../src/vite/fragment-navigation.ts';

// What a person changes while a page they asked for is on its way stays; what they did not touch follows the server.

vi.setConfig({ testTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let server: BuiltServer | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-typed-stays-app-'));
	await cp(resolve(import.meta.dirname, '../fixtures/typed-stays-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	await buildFixture({ root });
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}, 240_000);

afterAll(async () => {
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

describe.each([
	['chromium', chromium],
	...(existsSync(firefox.executablePath()) ? [['firefox', firefox] as const] : []),
	['webkit', webkit],
] as const)('%s', (name, type) => {
	let browser: Browser | undefined;
	beforeAll(async () => {
		browser = await launchBrowser(type);
	});
	afterAll(async () => {
		await browser?.close();
	});

	async function open(path = '/') {
		const page = await browser!.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.goto(server!.origin + path);
		await page.waitForLoadState('networkidle');
		return { page, errors };
	}
	// Holds every answer whose address `matches`, until the returned function lets them go.
	async function hold(page: Page, matches: (url: URL) => boolean) {
		const held: Route[] = [];
		let open = false;
		await page.route(matches, (route) => (open ? route.continue() : void held.push(route)));
		return {
			asked: () => expect.poll(() => held.length).toBeGreaterThan(0),
			release: async () => {
				open = true;
				await Promise.all(held.splice(0).map((route) => route.continue()));
			},
		};
	}
	const pages = (url: URL) => url.pathname.startsWith(FRAGMENT_PATH_PREFIX);
	const results = (page: Page, asked: string) =>
		page.waitForFunction(
			(text) => document.querySelector('[data-results]')?.textContent === text,
			`results for ${asked}`,
		);
	const fields = (page: Page) =>
		page.evaluate(() => {
			const get = <T extends Element>(name: string) => document.querySelector<T>(`[data-${name}]`)!;
			const q = get<HTMLInputElement>('q');
			return {
				q: q.value,
				caret: [q.selectionStart, q.selectionEnd],
				focused: document.activeElement === q,
				remark: get<HTMLTextAreaElement>('remark').value,
				sort: get<HTMLSelectElement>('sort').value,
				size: document.querySelector<HTMLInputElement>('[name="size"]:checked')?.value,
				open: get<HTMLInputElement>('open').checked,
				echo: get<HTMLInputElement>('echo').value,
				extra: get<HTMLInputElement>('extra').value,
			};
		});

	test('letters typed while the results load stay, with the cursor; the fields left alone follow the server', async () => {
		const { page, errors } = await open();
		const answers = await hold(page, pages);
		await page.focus('[data-q]');
		await page.keyboard.type('an');
		await answers.asked();
		await page.keyboard.type('nabel');
		await page.evaluate(() => document.querySelector<HTMLInputElement>('[data-q]')!.setSelectionRange(2, 5));
		await answers.release();
		await results(page, 'annabel');
		expect(await fields(page)).toMatchObject({
			q: 'annabel',
			caret: [2, 5],
			focused: true,
			remark: 'about annabel',
			echo: 'echo annabel',
			sort: 'name',
			size: 'any',
			open: false,
		});
		expect(errors).toEqual([]);
		await page.close();
	});

	test('every kind of field changed while the page is on its way keeps the change', async () => {
		const { page, errors } = await open();
		await page.fill('[data-echo]', 'changed before');
		const answers = await hold(page, pages);
		await page.evaluate(() => {
			document.querySelector<HTMLInputElement>('[data-q]')!.value = 'mug';
		});
		await page.click('[data-send]');
		await answers.asked();
		await page.fill('[data-remark]', 'my own words');
		await page.selectOption('[data-sort]', 'date');
		await page.check('[data-size="small"]');
		await page.check('[data-open]');
		await page.fill('[data-extra]', 'moved along');
		await answers.release();
		await results(page, 'mug');
		expect(await fields(page)).toMatchObject({
			q: 'mug',
			remark: 'my own words',
			sort: 'date',
			size: 'small',
			open: true,
			extra: 'moved along',
			// Changed before the request was sent, so the answer decides.
			echo: 'echo mug',
		});
		expect(errors).toEqual([]);
		await page.close();
	});

	test('the first request of a visit, sent before the router’s code is there, keeps what is typed after it', async () => {
		const page = await browser!.newPage();
		const scripts = await hold(page, (url) => url.pathname.endsWith('.js'));
		await page.goto(server!.origin, { waitUntil: 'commit' });
		await page.waitForSelector('[data-send]');
		await page.focus('[data-q]');
		await page.keyboard.type('an');
		await page.click('[data-send]');
		await page.focus('[data-remark]');
		await page.keyboard.type('late ');
		await scripts.release();
		await results(page, 'an');
		expect((await fields(page)).remark).toContain('late ');
		await page.close();
	});

	test('another page starts fresh', async () => {
		const page = await browser!.newPage();
		const answers = await hold(page, pages);
		await page.goto(`${server!.origin}/?q=mug`);
		await page.click('[data-to-two]');
		await answers.asked();
		await page.fill('[data-q]', 'typed late');
		await answers.release();
		await page.waitForSelector('[data-page="two"]');
		expect(await page.inputValue('[data-q]')).toBe('fresh');
		await page.close();
	});

	const shop = (page: Page) =>
		page.evaluate(() => {
			const get = (name: string) => document.querySelector<HTMLInputElement>(`[data-${name}]`)!;
			const find = get('layout-find');
			return {
				find: find.value,
				caret: [find.selectionStart, find.selectionEnd],
				focused: document.activeElement === find,
				stock: get('layout-stock').checked,
				card: get('card-field').value,
				own: get('own-field').value,
			};
		});
	const shows = (page: Page, title: string) =>
		page.waitForFunction((text) => document.querySelector('[data-shop]')?.textContent === text, title);

	test('a field of the layout both pages share keeps what was typed since the press, also on another page; the page’s own start fresh', async () => {
		const page = await browser!.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		const answers = await hold(page, pages);
		await page.goto(`${server!.origin}/shop-one`);
		await page.waitForLoadState('load');
		await page.click('[data-to-shop-two]');
		await answers.asked();
		await page.fill('[data-card-field]', 'my amount');
		await page.fill('[data-own-field]', 'my own');
		await page.check('[data-layout-stock]');
		await page.fill('[data-layout-find]', '');
		await page.focus('[data-layout-find]');
		await page.keyboard.type('annabel');
		await page.evaluate(() => document.querySelector<HTMLInputElement>('[data-layout-find]')!.setSelectionRange(2, 5));
		await answers.release();
		await shows(page, 'Two');
		expect(await shop(page)).toEqual({ find: 'annabel', caret: [2, 5], focused: true, stock: true, card: 'two', own: 'two' });
		// Typed before the next press, so that answer decides.
		await page.click('[data-to-one]');
		await shows(page, 'One');
		expect(await shop(page)).toMatchObject({ find: 'one', stock: false, card: 'one', own: 'one' });
		expect(errors).toEqual([]);
		await page.close();
	});

	test('a page without that layout starts fresh', async () => {
		const page = await browser!.newPage();
		const answers = await hold(page, pages);
		await page.goto(`${server!.origin}/shop-one`);
		await page.waitForLoadState('load');
		await page.click('[data-to-bare]');
		await answers.asked();
		await page.fill('[data-layout-find]', 'typed late');
		await answers.release();
		await page.waitForSelector('[data-page="two"]');
		expect(await page.inputValue('[data-q]')).toBe('fresh');
		await page.close();
	});

	test('typing at random moments loses no letter', async () => {
		const text = 'annabel lee';
		for (let seed = 1; seed <= 8; seed++) {
			// A fixed sequence per seed, so a failure can be run again.
			let next = seed * 7919;
			const random = (most: number) => (next = (next * 48271) % 2147483647) % most;
			const { page, errors } = await open();
			await page.route(pages, async (route) => {
				await new Promise((done) => setTimeout(done, random(200)));
				await route.continue().catch(() => {});
			});
			await page.focus('[data-q]');
			for (const letter of text) {
				await page.keyboard.type(letter);
				await page.waitForTimeout(random(160));
			}
			await results(page, text);
			expect({ seed, q: await page.inputValue('[data-q]'), errors }).toEqual({ seed, q: text, errors: [] });
			await page.close();
		}
	});

	test('a field changed while a save redraws its part keeps the change; the rest shows what was saved', async () => {
		const { page, errors } = await open('/note');
		const answers = await hold(page, (url) => url.pathname === '/api/note');
		await page.fill('[data-title]', 'second');
		await page.click('[data-save]');
		await answers.asked();
		await page.focus('[data-title]');
		await page.keyboard.press('End');
		await page.keyboard.type(' and more');
		await page.selectOption('[data-kind]', 'c');
		const saves = Number(await page.textContent('[data-saves]'));
		await answers.release();
		await expect.poll(() => page.textContent('[data-saves]')).toBe(String(saves + 1));
		expect(await page.inputValue('[data-title]')).toBe('second and more');
		expect(await page.inputValue('[data-kind]')).toBe('c');
		expect(await page.inputValue('[data-remark]')).toBe(`second (${saves + 1})`);
		expect(errors).toEqual([]);
		await page.close();
	});

	test('a field in a block the save rebuilds whole, and in a list row, keeps what was typed and its cursor', async () => {
		const { page, errors } = await open('/note');
		const answers = await hold(page, (url) => url.pathname === '/api/note');
		await page.fill('[data-title]', 'rebuilt');
		await page.click('[data-save]');
		await answers.asked();
		await page.locator('[data-row]').first().fill('row words');
		await page.focus('[data-loose]');
		await page.keyboard.type('loose words');
		await page.evaluate(() => document.querySelector<HTMLInputElement>('[data-loose]')!.setSelectionRange(2, 4));
		const saves = Number(await page.textContent('[data-saves]'));
		await answers.release();
		await expect.poll(() => page.textContent('[data-saves]')).toBe(String(saves + 1));
		await page.waitForTimeout(100);
		expect(await page.inputValue('[data-row]')).toBe('row words');
		expect(
			await page.evaluate(() => {
				const loose = document.querySelector<HTMLInputElement>('[data-loose]')!;
				return [loose.value, loose.selectionStart, loose.selectionEnd, document.activeElement === loose];
			}),
		).toEqual(['loose words', 2, 4, true]);
		expect(errors).toEqual([]);
		await page.close();
	});

	test('a refused save changes no field, in its own part or beside it', async () => {
		const { page, errors } = await open('/note');
		const answers = await hold(page, (url) => url.pathname === '/api/note');
		await page.fill('[data-title]', 'refused');
		await page.click('[data-save]');
		await answers.asked();
		await page.fill('[data-beside]', 'typed meanwhile');
		await answers.release();
		await page.waitForSelector('[data-error]');
		await page.waitForTimeout(100);
		expect(await page.inputValue('[data-beside]')).toBe('typed meanwhile');
		expect(errors).toEqual([]);
		await page.close();
	});

	test('a save that leads back to its page with another query keeps what was typed since the press', async () => {
		const { page, errors } = await open('/note');
		const answers = await hold(page, (url) => url.pathname === '/api/note');
		await page.fill('[data-title]', 'third');
		await page.click('[data-save-said]');
		await answers.asked();
		await page.focus('[data-title]');
		await page.keyboard.press('End');
		await page.keyboard.type(' and more');
		await answers.release();
		await expect.poll(() => page.textContent('[data-said]')).toBe('saved');
		await expect.poll(() => page.locator('[data-title]').count()).toBe(1);
		await page.waitForLoadState('networkidle');
		expect(await page.inputValue('[data-title]')).toBe('third and more');
		expect(errors).toEqual([]);
		await page.close();
	});

	if (name === 'chromium') {
		test('a word being composed in the layout goes on being composed on another page', async () => {
			const page = await browser!.newPage();
			const answers = await hold(page, pages);
			await page.goto(`${server!.origin}/shop-one`);
			await page.waitForLoadState('load');
			await page.click('[data-to-shop-two]');
			await answers.asked();
			await page.focus('[data-layout-find]');
			await page.keyboard.press('End');
			const cdp = await page.context().newCDPSession(page);
			await cdp.send('Input.imeSetComposition', { text: 'に', selectionStart: 1, selectionEnd: 1 });
			await answers.release();
			await shows(page, 'Two');
			await cdp.send('Input.imeSetComposition', { text: 'にほ', selectionStart: 2, selectionEnd: 2 });
			await cdp.send('Input.insertText', { text: '日本' });
			expect(await page.inputValue('[data-layout-find]')).toBe('one日本');
			await page.close();
		});

		test('a word being composed goes on being composed', async () => {
			const { page, errors } = await open();
			const answers = await hold(page, pages);
			await page.evaluate(() => {
				document.querySelector<HTMLInputElement>('[data-q]')!.value = 'mug';
			});
			await page.click('[data-send]');
			await answers.asked();
			await page.focus('[data-echo]');
			await page.keyboard.press('End');
			const ends = page.evaluate(
				() =>
					new Promise<string>((done) =>
						document.addEventListener('compositionend', (event) => done(event.data), { once: true }),
					),
			);
			const cdp = await page.context().newCDPSession(page);
			await cdp.send('Input.imeSetComposition', { text: 'に', selectionStart: 1, selectionEnd: 1 });
			await answers.release();
			await results(page, 'mug');
			await cdp.send('Input.imeSetComposition', { text: 'にほ', selectionStart: 2, selectionEnd: 2 });
			await cdp.send('Input.insertText', { text: '日本' });
			expect(await ends).toBe('日本');
			expect(await page.inputValue('[data-echo]')).toBe('echo 日本');
			expect(errors).toEqual([]);
			await page.close();
		});
	}
});
