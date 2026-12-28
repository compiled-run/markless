import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, firefox, webkit, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

// A browser takes a drag's data only while `dragstart` runs, so the first drag on a served page must already have its handler.

vi.setConfig({ testTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let server: BuiltServer | undefined;
let dev: FixtureDevServer | undefined;

beforeAll(async () => {
	// The dev server serves files by their real path, and macOS reaches its temporary folder through a link.
	root = await mkdtemp(join(await realpath(tmpdir()), 'markless-drag-data-'));
	await cp(resolve(import.meta.dirname, '../fixtures/drag-app'), root, { recursive: true });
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
	dev = await startFixtureDev(root);
}, 240_000);

afterAll(async () => {
	await dev?.close();
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

test('a dev server compiles the handlers of the page it sent, and of no other page, before the browser asks for them', async () => {
	const fresh = await startFixtureDev(root, { env: { DEBUG: 'vite:transform' } });
	try {
		const compiled = (page: string) => fresh.output().includes(`%2Fpages%2F${page}.tsui:symbol%3A`);
		expect(await (await fetch(fresh.origin)).text()).toContain('id="hat"');
		await fetch(`${fresh.origin}/@vite/client`, { headers: { 'sec-fetch-dest': 'script' } });
		await expect.poll(() => compiled('index'), { timeout: 20_000 }).toBe(true);
		expect(compiled('rows')).toBe(false);
	} finally {
		await fresh.close();
	}
});

// The files each page still waits for, and how many it has asked for in all.
const asked = new WeakMap<Page, { open: Set<unknown>; count: number; runtime: string[] }>();

async function openIn(browser: Browser, origin: string, path: string): Promise<Page> {
	const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
	const files = { open: new Set<unknown>(), count: 0, runtime: [] as string[] };
	asked.set(page, files);
	page.on('request', (request) => {
		files.count++;
		files.open.add(request);
		const runtimeFile = /\/packages\/(web|runtime|serializer)\/src\/.*/.exec(request.url());
		if (runtimeFile) files.runtime.push(runtimeFile[0]);
	});
	page.on('requestfinished', (request) => files.open.delete(request));
	page.on('requestfailed', (request) => files.open.delete(request));
	await page.goto(origin + path, { waitUntil: 'networkidle' });
	return page;
}
// Rests on the card until what its hover asked for is here, then drags it the way a hand does.
async function drag(page: Page, from: string, to: string) {
	const card = (await page.locator(from).boundingBox())!;
	const box = (await page.locator(to).boundingBox())!;
	await page.mouse.move(card.x + 10, card.y + 10);
	await page.evaluate(async () => {
		await (document.querySelector('[data-async-container]') as { __mResume?: Promise<unknown> } | null)?.__mResume;
	});
	// A dev server compiles each file at its first request, so the rest lasts until none is open and none was asked for in 300 ms.
	const files = asked.get(page)!;
	for (let seen = -1; seen !== files.count || files.open.size > 0; ) {
		seen = files.count;
		await page.waitForTimeout(300);
	}
	files.runtime.length = 0;
	await page.mouse.down();
	await page.mouse.move(card.x + 24, card.y + 14, { steps: 4 });
	await page.mouse.move(box.x + 250, box.y + 90, { steps: 5 });
	// WebKit sends `dragover` on a timer, and drops nothing before the first one.
	await page.waitForTimeout(200);
	await page.mouse.move(box.x + 252, box.y + 92);
	await page.waitForTimeout(200);
	// Fetching the runtime between the press and the drop is a race a slow computer loses.
	expect(files.runtime).toEqual([]);
	await page.mouse.up();
}
const got = (page: Page) => page.locator('output').textContent();
const cards = (page: Page) =>
	page.locator('ul').evaluateAll((columns) =>
		columns.map((column) =>
			[...column.querySelectorAll('li')].map((card) => card.textContent!.trim()).join(' '),
		),
	);

describe.each([
	['chromium', chromium],
	...(existsSync(firefox.executablePath()) ? [['firefox', firefox] as const] : []),
	['webkit', webkit],
] as const)('the first drag in %s', (_name, type) => {
	let browser: Browser | undefined;
	beforeAll(async () => {
		browser = await launchBrowser(type);
	}, 60_000);
	afterAll(async () => {
		await browser?.close();
	});

	const open = (path: string) => openIn(browser!, server!.origin, path);

	test('carries its data', async () => {
		const page = await open('/');
		await drag(page, '#hat', '#box');
		await expect.poll(() => got(page)).toBe('hat');
		await page.close();
	});

	test('carries its data when the pointer crossed another control first', async () => {
		const page = await open('/');
		await page.locator('#other').hover();
		await page.waitForTimeout(300);
		await drag(page, '#hat', '#box');
		await expect.poll(() => got(page)).toBe('hat');
		await page.close();
	});

	test('carries its data from any row of a list', async () => {
		for (const id of ['a', 'c']) {
			const page = await open('/rows');
			await drag(page, `#row-${id}`, '#box');
			await expect.poll(() => got(page)).toBe(id);
			await page.close();
		}
	});

	test('moves a card to another column of a board', async () => {
		const page = await open('/board');
		await drag(page, '#tile-a', '#done');
		await expect.poll(() => cards(page)).toEqual(['b', 'c a']);
		await drag(page, '#tile-c', '#todo');
		await expect.poll(() => cards(page)).toEqual(['b c', 'a']);
		await page.close();
	});

	// Each module is a file of its own there, so one import() on the way to a handler already loses the data.
	test('carries its data on the dev server, and so does the next one', async () => {
		// The first visit compiles the page; an author's own drag comes after it.
		for (const path of ['/', '/rows', '/board']) await (await openIn(browser!, dev!.origin, path)).close();
		for (const [path, from] of [['/', '#hat'], ['/rows', '#row-a']] as const) {
			const page = await openIn(browser!, dev!.origin, path);
			const want = from === '#hat' ? 'hat' : 'a';
			await drag(page, from, '#box');
			await expect.poll(() => got(page)).toBe(want);
			if (path === '/rows') {
				await drag(page, '#row-b', '#box');
				await expect.poll(() => got(page)).toBe('b');
			}
			await page.close();
		}
		// Its first drop fetches the code that draws nested lists, file by file; lost data would show as a card named nothing.
		const slow = { timeout: 15_000 };
		const page = await openIn(browser!, dev!.origin, '/board');
		await drag(page, '#tile-a', '#done');
		await expect.poll(() => cards(page), slow).toEqual(['b', 'c a']);
		await drag(page, '#tile-c', '#todo');
		await expect.poll(() => cards(page), slow).toEqual(['b c', 'a']);
		await page.close();
	});
});
