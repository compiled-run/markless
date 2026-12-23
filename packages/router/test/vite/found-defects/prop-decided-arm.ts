import { cp, rm } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { resolve } from 'pathe';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { startFixtureDev, type FixtureDevServer } from '../../support/fixture-dev.ts';
import type { FoundDefects, SharedApp } from './shared-app.ts';

// An @if a prop decides, whose content only running it can produce, opens and closes as its caller changes the prop.

const fixture = 'prop-decided-arm-app';
// The first press on a cold dev server compiles what it loads: about 12 s under machine load.
const slow = { timeout: 45_000 };
const testTimeout = { timeout: 90_000 };

function tests({ origin, browser, writeApp }: SharedApp) {
	describe('built: an @if a prop decides', testTimeout, () => declare(origin, browser));

	describe('dev: an @if a prop decides', testTimeout, () => {
		let root = '';
		let server: FixtureDevServer | undefined;
		beforeAll(async () => {
			root = await writeApp({});
			await cp(resolve(import.meta.dirname, '../../fixtures', fixture), root, { recursive: true });
			server = await startFixtureDev(root);
		}, 240_000);
		afterAll(async () => {
			await server?.close();
			if (root) await rm(root, { recursive: true, force: true });
		}, 60_000);
		declare(() => server!.origin, browser);
	});
}

function declare(origin: () => string, browser: SharedApp['browser']) {
	async function visit(path: string, run: (page: Page) => Promise<void>) {
		const page = await browser().newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		try {
			await page.goto(origin() + path);
			await run(page);
			expect(errors).toEqual([]);
		} finally {
			await page.close();
		}
	}
	const panel = (page: Page, name: string) => page.locator(`[data-panel="${name}"]`);
	const icons = (page: Page, name: string) =>
		panel(page, name).locator('[data-icon]').evaluateAll((all) => all.map((icon) => icon.getAttribute('class')));
	const opens = (page: Page, name: string, tone: string) =>
		expect.poll(() => icons(page, name), slow).toEqual([`star ${tone}`]);
	const closes = (page: Page, name: string) => expect.poll(() => icons(page, name), slow).toEqual([]);
	const toggle = (page: Page) => page.click('[data-toggle]');

	test('holding an imported component opens, closes and opens again', async () => {
		await visit('/prop-arms', async (page) => {
			for (let round = 0; round < 2; round++) {
				await toggle(page);
				await opens(page, 'icon-home', 'home');
				await toggle(page);
				await closes(page, 'icon-home');
				await expect.poll(() => panel(page, 'icon-home').textContent()).toBe('closed');
			}
		});
	});

	test('holding a component with its own state starts it fresh each time it opens', async () => {
		await visit('/prop-arms', async (page) => {
			const count = panel(page, 'counter-home').locator('[data-count]');
			for (let round = 0; round < 2; round++) {
				await toggle(page);
				await expect.poll(() => count.allTextContents(), slow).toEqual(['0']);
				await count.click();
				await expect.poll(() => count.textContent()).toBe('1');
				await toggle(page);
				await expect.poll(() => count.count()).toBe(0);
			}
		});
	});

	test('holding rows with an expression attribute, or with a component, shows them and the rows added later', async () => {
		await visit('/prop-arms', async (page) => {
			const classes = () => panel(page, 'class-rows').locator('li').evaluateAll((rows) => rows.map((row) => row.className));
			const tags = () => panel(page, 'tag-rows').locator('.tag').allTextContents();
			await toggle(page);
			await expect.poll(classes, slow).toEqual(['row red', 'row green']);
			await expect.poll(tags).toEqual(['apple', 'pear']);
			await page.click('[data-add]');
			await expect.poll(classes, slow).toEqual(['row red', 'row green', 'row brown']);
			await expect.poll(tags).toEqual(['apple', 'pear', 'kiwi']);
		});
	});

	test('holding another @if a prop decides follows both props', async () => {
		await visit('/prop-arms', async (page) => {
			await toggle(page);
			await expect.poll(() => panel(page, 'nested-home').textContent(), slow).toBe('open');
			await page.click('[data-deep]');
			await opens(page, 'nested-home', 'home');
			await page.click('[data-deep]');
			await closes(page, 'nested-home');
			await page.click('[data-deep]');
			await opens(page, 'nested-home', 'home');
		});
	});

	test('hands its content the constants the page passed, a list and an object included', async () => {
		await visit('/prop-arms', async (page) => {
			await toggle(page);
			await expect.poll(() => panel(page, 'basket').textContent(), slow).toBe('adafig');
		});
	});

	test('follows a prop handed on through another component', async () => {
		await visit('/prop-arms', async (page) => {
			await toggle(page);
			await opens(page, 'icon-middle', 'middle');
			await toggle(page);
			await closes(page, 'icon-middle');
		});
	});

	test('follows an async value the page loads again after a save', async () => {
		await visit('/prop-arms/saved', async (page) => {
			await expect.poll(() => panel(page, 'icon-saved').textContent(), slow).toBe('closed');
			await page.click('[data-save]');
			await opens(page, 'icon-saved', 'saved');
			await page.click('[data-save]');
			await closes(page, 'icon-saved');
		});
	});

	test("follows the page's query as links and Back change it in place", async () => {
		await visit('/prop-arms/query?view=closed', async (page) => {
			const count = panel(page, 'counter-query').locator('[data-count]');
			await expect.poll(() => panel(page, 'icon-query').textContent(), slow).toBe('closed');
			await page.locator('nav').evaluate((nav) => nav.setAttribute('data-kept', ''));
			await page.click('a:text-is("open")');
			await opens(page, 'icon-query', 'query');
			await opens(page, 'icon-query-middle', 'query-middle');
			await expect.poll(() => count.allTextContents()).toEqual(['0']);
			await count.click();
			await expect.poll(() => count.textContent()).toBe('1');
			await page.click('a:text-is("closed")');
			await closes(page, 'icon-query');
			await expect.poll(() => count.count()).toBe(0);
			await page.goBack();
			await opens(page, 'icon-query', 'query');
			await expect.poll(() => count.allTextContents()).toEqual(['0']);
			expect(await page.locator('nav[data-kept]').count()).toBe(1);
		});
	});

	test('in a keyed row opens every row with its own props, a row added later included', async () => {
		await visit('/prop-arms/rows', async (page) => {
			await toggle(page);
			for (const name of ['ada', 'bo', 'ada-far', 'bo-far']) await opens(page, `icon-${name}`, name);
			await page.click('[data-add]');
			await opens(page, 'icon-cy', 'cy');
			await toggle(page);
			for (const name of ['ada', 'bo', 'cy']) await closes(page, `icon-${name}`);
			await toggle(page);
			for (const name of ['ada', 'bo', 'cy']) await opens(page, `icon-${name}`, name);
			await page.click('[data-deep]');
			for (const name of ['ada', 'bo', 'cy']) await opens(page, `nested-${name}`, name);
		});
	});

	test('in a keyed row keeps each row its own state', async () => {
		await visit('/prop-arms/rows', async (page) => {
			const count = (name: string) => panel(page, `counter-${name}`).locator('[data-count]');
			await toggle(page);
			await expect.poll(() => count('bo').allTextContents(), slow).toEqual(['0']);
			await count('bo').click();
			await expect.poll(() => count('bo').textContent()).toBe('1');
			expect(await count('ada').textContent()).toBe('0');
		});
	});

	test('holding a component with shared() state gives each one opened its own, in keyed rows and beside them', async () => {
		await visit('/prop-arms/tallies', async (page) => {
			const tally = (name: string) => panel(page, `tally-${name}`).locator('[data-hit]');
			const shows = async (name: string, hits: string) => {
				await expect.poll(() => tally(name).allTextContents(), slow).toEqual([hits]);
				await expect.poll(() => panel(page, `tally-${name}`).locator('[data-tally]').getAttribute('data-tally')).toBe(hits);
			};
			const names = ['top', 'second', 'ada', 'bo'];
			await toggle(page);
			for (const name of names) await shows(name, '0');
			await tally('bo').click();
			await shows('bo', '1');
			await tally('top').click();
			await tally('top').click();
			await shows('top', '2');
			await shows('second', '0');
			await shows('bo', '1');
			await shows('ada', '0');
			await page.click('[data-add]');
			await shows('cy', '0');
			await tally('cy').click();
			await shows('cy', '1');
			await shows('ada', '0');
			await toggle(page);
			for (const name of names) await expect.poll(() => tally(name).count()).toBe(0);
			await toggle(page);
			for (const name of [...names, 'cy']) await shows(name, '0');
			await tally('ada').click();
			await shows('ada', '1');
			await shows('bo', '0');
		});
	});

	test('in a keyed row hands its content the callback of that row', async () => {
		await visit('/prop-arms/rows', async (page) => {
			const picked = () => page.locator('[data-picked]').textContent();
			await toggle(page);
			await expect.poll(() => page.locator('[data-pick="ada-far"]').count(), slow).toBe(1);
			await page.click('[data-pick="bo"]');
			await expect.poll(picked).toBe('bo2;');
			await page.click('[data-pick="ada-far"]');
			await expect.poll(picked).toBe('bo2;ada-far1;');
		});
	});

	test('decided by a constant stays as served', async () => {
		await visit('/prop-arms/fixed', async (page) => {
			await opens(page, 'fixed', 'fixed');
			expect(await panel(page, 'fixed').count()).toBe(2);
			await opens(page, 'nested-fixed', 'fixed');
			await expect.poll(() => panel(page, 'tag-rows').textContent()).toBe('fig');
			expect(await panel(page, 'counter-never').textContent()).toBe('');
			// The same components render in the browser for other pages' callers; what this page served still answers.
			for (const name of ['fixed', 'bo']) {
				const count = panel(page, `counter-${name}`).locator('[data-count]');
				await count.click();
				await expect.poll(() => count.textContent(), slow).toBe('1');
			}
			expect(await panel(page, 'counter-ada').textContent()).toBe('0');
			await panel(page, 'tally-bo').locator('[data-hit]').click();
			await expect.poll(() => panel(page, 'tally-bo').textContent(), slow).toBe('1');
			expect(await panel(page, 'tally-ada').textContent()).toBe('0');
			await page.click('[data-pick="fixed"]');
			await expect.poll(() => page.locator('[data-picked]').textContent()).toBe('fixed;');
		});
	});
}

export const propDecidedArm: FoundDefects = { fixture, tests };
