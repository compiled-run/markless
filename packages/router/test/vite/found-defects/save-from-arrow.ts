import { cp, rm } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { resolve } from 'pathe';
import { expect, test } from 'vitest';
import { startFixtureDev } from '../../support/fixture-dev.ts';
import type { FoundDefects, SharedApp } from './shared-app.ts';

const fixture = 'save-from-arrow-app';

const visits = async (page: Page) => Number(await page.locator('[data-visits]').textContent());

const press = (page: Page, name: string) =>
	name === 'key'
		? page.locator('[data-key]').press('Enter')
		: page.locator(`[data-press="${name}"]`).click();

const PRESSES = {
	'/saves-from/own': ['arrow', 'direct', 'block', 'void', 'module', 'inline', 'alias', 'awaited', 'soon', 'writes', 'child', 'handed', 'called', 'submit', 'in-place', 'change', 'key', 'row-a', 'row-b'],
	'/saves-from/beside': ['arrow', 'direct', 'child', 'handed', 'called', 'row-a', 'row-b'],
	'/saves-from/framed': ['arrow', 'child'],
};

function tests({ origin, browser, writeApp }: SharedApp) {
	async function open(url: string) {
		const page = await browser().newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.goto(url);
		await page.waitForLoadState('networkidle');
		return { page, errors };
	}

	async function twoSavesShow(url: string, name: string) {
		const { page, errors } = await open(url);
		const before = await visits(page);
		for (const saves of [1, 2]) {
			await press(page, name);
			await expect.poll(() => visits(page), { timeout: 5000 }).toBe(before + saves);
		}
		expect(errors).toEqual([]);
		await page.close();
	}

	for (const [path, names] of Object.entries(PRESSES))
		test.each(names)(`${path}: the first and second save from %s each show`, (name) =>
			twoSavesShow(origin() + path, name),
		);

	test('a save while the only loaded value is in a closed @if shows once it opens, and a save after that shows too', async () => {
		const { page, errors } = await open(`${origin()}/saves-from/closed`);
		const saved = page.waitForResponse((response) => response.request().method() === 'POST');
		await press(page, 'arrow');
		const count = Number(await (await saved).text());
		await page.locator('[data-open]').click();
		await expect.poll(() => page.locator('[data-visits]').allTextContents()).toEqual([String(count)]);
		await press(page, 'arrow');
		await expect.poll(() => visits(page)).toBe(count + 1);
		expect(errors).toEqual([]);
		await page.close();
	});

	test('the development server shows the first and second save too', async () => {
		const root = await writeApp({});
		await cp(resolve(import.meta.dirname, '../../fixtures', fixture), root, { recursive: true });
		const dev = await startFixtureDev(root);
		try {
			// The first load compiles the page, which can reload it.
			await (await open(`${dev.origin}/saves-from/own`)).page.close();
			for (const [path, names] of Object.entries({ '/saves-from/own': ['arrow', 'key'], '/saves-from/beside': ['child'] }))
				for (const name of names) await twoSavesShow(dev.origin + path, name);
		} finally {
			await dev.close();
			await rm(root, { recursive: true, force: true });
		}
	});
}

export const saveFromArrow: FoundDefects = { fixture, tests };
