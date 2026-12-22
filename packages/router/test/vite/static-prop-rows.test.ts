import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// `pages/library.tsrx` hands an imported list a module constant, which forwards it one
// component deeper, and hands the same list state that changes. The fixed instance serves
// its rows as HTML only; the live one keeps its collection; the buttons inside both still work.

vi.setConfig({ testTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let server: BuiltServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-static-prop-rows-'));
	await cp(resolve(import.meta.dirname, '../fixtures/static-prop-rows-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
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

const script = (html: string, type: string) =>
	new RegExp(`<script type="markless/${type}"[^>]*>([\\s\\S]*?)</script>`).exec(html)?.[1] ?? '';

async function rowsStillAnswer(tab: Page): Promise<void> {
	await tab.click('[data-tally="b-2"]');
	await tab.click('[data-tally="b-2"]');
	await expect.poll(() => tab.textContent('[data-tally="b-2"] [data-taps]')).toBe('2');
	expect(await tab.textContent('[data-tally="b-1"] [data-taps]')).toBe('0');
	await tab.click('[data-arrive]');
	await expect.poll(() => tab.locator('[data-tally^="n-"]').count()).toBe(2);
	await tab.click('[data-tally="n-2"]');
	await expect.poll(() => tab.textContent('[data-tally="n-2"] [data-taps]')).toBe('1');
}

test('the fixed list serves its rows once, as HTML, and the live list keeps its collection', async () => {
	const html = await (await fetch(`${server!.origin}/library`)).text();
	expect(html).toContain('fixed-blurb-one');
	const state = script(html, 'state');
	expect(state).not.toContain('fixed-blurb-one');
	expect(state).not.toContain('fixed-blurb-two');
	expect(state).toContain('live-blurb-one');
});

test("text beside a row's component follows the item and the page, and the component keeps its state", async () => {
	const tab = await browser!.newPage();
	const errors: string[] = [];
	tab.on('pageerror', (error) => errors.push(String(error)));
	await tab.goto(`${server!.origin}/beside`);
	const rows = (list: string) =>
		tab.locator(`[data-${list}] > li`).evaluateAll((items) =>
			items.map((item) =>
				[...item.childNodes]
					.map((node) => (node.nodeName === 'BUTTON' ? '|' : (node.textContent ?? '')))
					.join('')
					.trim(),
			),
		);
	const taps = (list: string) => tab.locator(`[data-${list}] [data-taps]`).allTextContents();
	await tab.click('[data-before] [data-tally="b-1"]');
	await tab.click('[data-after] [data-tally="b-1"]');
	await expect.poll(() => taps('after')).toEqual(['1', '0']);
	for (const mark of ['!', '!!']) {
		await tab.click('[data-rename]');
		await tab.click('[data-sell]');
		await expect.poll(() => rows('before')).toEqual([`First${mark} by |`, `Second${mark} by |`]);
		await expect.poll(() => rows('after')).toEqual([
			`| First${mark}: ${mark.length} sold`,
			`| Second${mark}: ${mark.length} sold`,
		]);
		await expect.poll(() => rows('around')).toEqual([
			`|First${mark} ${mark.length} sold`,
			`|Second${mark} ${mark.length} sold`,
		]);
	}
	await tab.click('[data-add]');
	await tab.click('[data-note]');
	await expect.poll(() => rows('around')).toEqual([
		'new|newFirst!! 2 sold',
		'new|newSecond!! 2 sold',
		'new|newThird 2 sold',
	]);
	await tab.click('[data-note]');
	await tab.click('[data-rename]');
	await expect.poll(() => rows('around')).toEqual(['|First!!! 2 sold', '|Second!!! 2 sold', '|Third! 2 sold']);
	await expect.poll(() => rows('before')).toEqual(['First!!! by |', 'Second!!! by |', 'Third! by |']);
	expect(errors).toEqual([]);
	await tab.close();
});

test('buttons inside the fixed rows work after resume', async () => {
	const tab = await browser!.newPage();
	const errors: string[] = [];
	tab.on('pageerror', (error) => errors.push(String(error)));
	await tab.goto(`${server!.origin}/library`);
	await rowsStillAnswer(tab);
	expect(errors).toEqual([]);
	await tab.close();
});

test('buttons inside the fixed rows work after a client navigation to the page', async () => {
	const tab = await browser!.newPage();
	const errors: string[] = [];
	tab.on('pageerror', (error) => errors.push(String(error)));
	await tab.goto(`${server!.origin}/`);
	await tab.click('[data-nav="library"]');
	await tab.waitForSelector('[data-page="library"]');
	expect(await tab.evaluate(() => location.pathname)).toBe('/library');
	await rowsStillAnswer(tab);
	expect(errors).toEqual([]);
	await tab.close();
});

test('text around a value in a row that wraps a component follows the page and the item in every row', async () => {
	const tab = await browser!.newPage();
	const errors: string[] = [];
	tab.on('pageerror', (error) => errors.push(String(error)));
	await tab.goto(`${server!.origin}/counted`);
	const sold = () => tab.locator('[data-sold]').allTextContents();
	const lines = async () =>
		(await tab.locator('[data-line]').allTextContents()).map((line) => line.replace(/\s+/g, ''));
	await tab.click('[data-tally="c-1"]');
	await tab.click('[data-sell]');
	await expect.poll(sold).toEqual(['1 so far', '1 so far']);
	await expect.poll(lines).toEqual(['First:few&1', 'Second:few&1']);
	await tab.click('[data-add]');
	await expect.poll(sold).toEqual(['1 so far', '1 so far', '1 so far']);
	expect(await tab.textContent('[data-tally="c-1"] [data-taps]')).toBe('1');
	await tab.click('[data-sell]');
	await tab.click('[data-rename]');
	await expect.poll(sold).toEqual(['2 so far', '2 so far', '2 so far']);
	await expect.poll(lines).toEqual(['First!:many&2', 'Second!:many&2', 'Third!:many&2']);
	expect(errors).toEqual([]);
	await tab.close();
});
