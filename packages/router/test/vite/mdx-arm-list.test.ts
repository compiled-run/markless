import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, firefox, webkit, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';

// An MDX island's list whose parent element an @if arm renders: the arm names the list by the island's prefixed id.

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let server: BuiltServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-mdx-arm-list-app-')));
	await cp(resolve(import.meta.dirname, '../fixtures/mdx-arm-list-app'), root, {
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
	await buildFixture({ root });
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	browser = await launchBrowser(chromium);
}, 240_000);

afterAll(async () => {
	await browser?.close();
	server?.close();
	await rm(root, { recursive: true, force: true });
});

test('a write adds its row, before and after the arm closes and opens again', async () => {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(`${server!.origin}/`);
	const rows = () =>
		page.evaluate(() =>
			[...document.querySelectorAll('section li')].map((row) => row.textContent).join(','),
		);
	await page.click('[data-add]');
	await expect.poll(rows).toBe('x,y,t2');
	await page.click('[data-toggle]');
	await expect.poll(rows).toBe('');
	await page.click('[data-toggle]');
	await page.click('[data-add]');
	await expect.poll(rows).toBe('x,y,t2,t3');
	expect(errors).toEqual([]);
	await page.close();
}, 60_000);

// The busy component's load in the browser waits for this, so its busy state lasts until the test has seen it.
const answer = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event('answer')));

// A refresh marks busy a binding that reads the async value through a sync computed, in an island as on a page.
for (const path of ['/page-busy', '/busy'])
	test(`a refreshing @try marks its binding busy: ${path}`, async () => {
		const page = await browser!.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.goto(`${server!.origin}${path}`);
		const total = () =>
			page.evaluate(() => {
				const shown = document.querySelector('.total');
				return `${shown?.textContent} ${shown?.getAttribute('aria-busy') ?? '-'}`;
			});
		await expect.poll(total).toBe('1 -');
		await page.click('[data-more]');
		await expect.poll(total).toBe('1 true');
		await answer(page);
		await expect.poll(total).toBe('2 -');
		expect(errors).toEqual([]);
		await page.close();
	}, 60_000);

test("two islands of one component: a refresh marks only its own island's binding busy", async () => {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(`${server!.origin}/busy-two`);
	const totals = () =>
		page.evaluate(() =>
			[...document.querySelectorAll('.total')]
				.map((shown) => `${shown.textContent} ${shown.getAttribute('aria-busy') ?? '-'}`)
				.join('|'),
		);
	await expect.poll(totals).toBe('1 -|1 -');
	await page.locator('[data-more]').nth(1).click();
	await expect.poll(totals).toBe('1 -|1 true');
	await answer(page);
	await expect.poll(totals).toBe('1 -|2 -');
	expect(errors).toEqual([]);
	await page.close();
}, 60_000);

const shownText = (page: Page, selector: string) =>
	page.evaluate((s) => [...document.querySelectorAll(s)].map((node) => node.textContent?.trim()).join('|'), selector);

// Spec 01 "Conditional identity": state an MDX island's arm declares starts over when the arm opens again.
test('MDX islands: state declared in an @if starts over when it reopens, and the other island is untouched', async () => {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(`${server!.origin}/arm-state`);
	const first = page.locator('.presses').nth(0);
	const second = page.locator('.presses').nth(1);
	const count = (island: typeof first) => island.locator('[data-press]').allTextContents();
	await first.locator('[data-open]').click();
	await first.locator('[data-press]').click();
	await expect.poll(() => count(first)).toEqual(['1']);
	await second.locator('[data-open]').click();
	await expect.poll(() => count(second)).toEqual(['0']);
	await second.locator('[data-press]').click();
	await second.locator('[data-press]').click();
	await expect.poll(() => count(second)).toEqual(['2']);
	await second.locator('[data-open]').click();
	await expect.poll(() => count(second)).toEqual([]);
	await second.locator('[data-open]').click();
	await expect.poll(() => count(second)).toEqual(['0']);
	await expect.poll(() => count(first)).toEqual(['1']);
	expect(errors).toEqual([]);
	await page.close();
}, 60_000);

for (const [name, toggle, start, afterTwo] of [
	['@else', 'Fight', '1000', '700'],
	['@switch case', 'Switch', '3', '7'],
] as const)
	test(`MDX islands: state declared in an arm starts over when it reopens: ${name}`, async () => {
		const page = await browser!.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.goto(`${server!.origin}/arm-state`);
		const island = page.locator('[data-toggle]', { hasText: toggle }).locator('..');
		const count = () => island.locator('[data-count]').allTextContents();
		await island.locator('[data-toggle]').click();
		await expect.poll(count).toEqual([start]);
		await island.locator('[data-count]').click();
		await island.locator('[data-count]').click();
		await expect.poll(count).toEqual([afterTwo]);
		await island.locator('[data-toggle]').click();
		await expect.poll(count).toEqual([]);
		await island.locator('[data-toggle]').click();
		await expect.poll(count).toEqual([start]);
		expect(errors).toEqual([]);
		await page.close();
	}, 60_000);

// An @if and a @switch inside an island's open @if keep updating, and each arm's state starts over.
for (const path of ['/nested', '/nested-host'])
	test(`MDX islands: branches nested in an open @if update while it stays open: ${path}`, async () => {
		const page = await browser!.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		page.on('console', (message) => void (message.type() === 'error' && errors.push(message.text())));
		await page.goto(`${server!.origin}${path}`);
		const shown = (...selectors: string[]) => Promise.all(selectors.map((selector) => shownText(page, selector)));
		await page.click('[data-outer]');
		await expect.poll(() => shown('[data-a]', '[data-off]', '[data-move]')).toEqual(['0', 'off', 'pick']);
		await page.click('[data-a]');
		await page.click('[data-inner]');
		await page.click('[data-ember]');
		await expect.poll(() => shown('[data-a]', '[data-b]', '[data-move]')).toEqual(['1', '0', 'ember']);
		await page.click('[data-b]');
		await expect.poll(() => shown('[data-b]')).toEqual(['1']);
		await page.click('[data-inner]');
		await page.click('[data-inner]');
		await expect.poll(() => shown('[data-a]', '[data-b]')).toEqual(['1', '0']);
		await page.click('[data-outer]');
		await page.click('[data-outer]');
		await expect.poll(() => shown('[data-a]', '[data-b]', '[data-move]')).toEqual(['0', '0', 'ember']);
		expect(errors).toEqual([]);
		await page.close();
	}, 60_000);


// A component's list, filled and emptied, shows the words of its own values: not the page's, not the other copy's.
for (const type of [chromium, webkit, ...(existsSync(firefox.executablePath()) ? [firefox] : [])])
	for (const path of ['/finder', '/page-finder'])
		test(`an emptied list in a component says its own @empty words: ${path} (${type.name()})`, async () => {
			const own = await launchBrowser(type);
			const page = await own.newPage();
			const errors: string[] = [];
			page.on('pageerror', (error) => errors.push(error.message));
			await page.goto(`${server!.origin}${path}`);
			const second = page.locator('.finder').nth(1);
			const words = () =>
				page.evaluate(() =>
					[...document.querySelectorAll('.finder > p')].map((p) => `${p.textContent} ${p.getAttribute('title')}`),
				);
			await second.locator('[data-fill]').click();
			await expect.poll(words).toEqual(['Nothing found idle', 'one null']);
			await second.locator('[data-clear]').click();
			await expect.poll(words).toEqual(['Nothing found idle', 'Nothing found idle']);
			await second.locator('[data-load]').click();
			await expect.poll(words).toEqual(['Nothing found idle', 'Loading busy']);
			expect(errors).toEqual([]);
			await own.close();
		}, 60_000);

// The comments around a block carry the name its record has, so the first press finds them: in the block itself and in one its component places.
for (const [path, blocks] of [
	['/try-arm', 2],
	['/try-arm-host', 2],
] as const)
	test(`MDX islands: an @if inside a @try opens, and the island beside it works: ${path}`, async () => {
		const page = await browser!.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		page.on('console', (message) => void (message.type() === 'error' && errors.push(message.text())));
		await page.goto(`${server!.origin}${path}`);
		const arms = page.locator('.try-arm');
		const counts = () => shownText(page, '[data-count]');
		expect(await arms.count()).toBe(blocks);
		await arms.nth(0).locator('[data-toggle]').click();
		await expect.poll(counts).toBe('10');
		await arms.nth(0).locator('[data-count]').click();
		await expect.poll(counts).toBe('9');
		await arms.nth(1).locator('[data-toggle]').click();
		await expect.poll(counts).toBe('9|10');
		await arms.nth(0).locator('[data-toggle]').click();
		await expect.poll(counts).toBe('10');
		await arms.nth(1).locator('[data-count]').click();
		await expect.poll(counts).toBe('9');
		if (path === '/try-arm-host') {
			const presses = page.locator('.presses');
			await presses.nth(0).locator('[data-open]').click();
			await presses.nth(1).locator('[data-open]').click();
			await presses.nth(1).locator('[data-press]').click();
			await expect.poll(() => shownText(page, '[data-press]')).toBe('0|1');
		}
		expect(errors).toEqual([]);
		await page.close();
	}, 60_000);
