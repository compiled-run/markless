import type { Browser, Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { launchBrowser } from '../../../scripts/test-utils/browser.ts';
import { createDevErrorClientAsset } from '../src/dev-error/client-asset.ts';
import {
	MARKLESS_DEV_EDITED_ATTRIBUTE,
	MARKLESS_DEV_PAGE_EDIT_EVENT,
	MARKLESS_DEV_RELOADS_ATTRIBUTE,
} from '../src/dev-error/index.ts';

const ORIGIN = 'http://dev.test';
// Stands in for Vite's client: records what the asset listens for, so a test can deliver a hot event.
const HOT_CLIENT = `export function createHotContext() {
	const handlers = (globalThis.__hot ||= {});
	return { on: (event, handler) => (handlers[event] = handler), send: () => {} };
}`;

let browser: Browser;
beforeAll(async () => {
	browser = await launchBrowser();
});
afterAll(async () => {
	await browser?.close();
});

async function servedPage(reloads: number): Promise<Page> {
	const page = await browser.newPage();
	await page.route(`${ORIGIN}/**`, (route) => {
		const path = new URL(route.request().url()).pathname;
		if (path === '/@vite/client')
			return route.fulfill({ contentType: 'text/javascript', body: HOT_CLIENT });
		if (path === '/dev-error.js')
			return route.fulfill({
				contentType: 'text/javascript',
				body: createDevErrorClientAsset('/@vite/client'),
			});
		return route.fulfill({
			contentType: 'text/html',
			body: `<!doctype html><html><head><script type="module" src="/dev-error.js" ${MARKLESS_DEV_RELOADS_ATTRIBUTE}="${reloads}"></script></head><body><p>page</p></body></html>`,
		});
	});
	await page.goto(`${ORIGIN}/`);
	await page.waitForFunction(() => '__hot' in globalThis);
	return page;
}

const overlay = (page: Page) =>
	page.evaluate(() => {
		const root = document.querySelector('markless-dev-error-overlay')?.shadowRoot;
		return root
			? {
					code: root.querySelector('.badge')?.textContent,
					title: root.querySelector('h1')?.textContent,
					sections: [...root.querySelectorAll('section h2')].map(
						(heading) => heading.textContent,
					),
				}
			: null;
	});

test('a coded Markless error the page throws opens the overlay with why and what to do', async () => {
	const page = await servedPage(0);
	await page.evaluate(() => {
		const error = Object.assign(
			new Error('Resume locator h3 expected <button> at DOM order index 4.'),
			{
				code: 'MARKLESS_RESUME_LOCATOR_MISSING',
			},
		);
		setTimeout(() => {
			throw error;
		});
		void Promise.reject(
			Object.assign(new Error('second'), { code: 'MARKLESS_RESUME_LOCATOR_MISMATCH' }),
		);
	});
	await page.waitForFunction(() => document.querySelector('markless-dev-error-overlay'));

	const shown = await overlay(page);
	expect(shown?.code).toMatch(/^MARKLESS_RESUME_LOCATOR_/);
	expect(shown?.sections).toEqual(['Why', 'Suggested fix']);
	await page.close();
});

test('an error with no Markless code leaves the page alone', async () => {
	const page = await servedPage(0);
	await page.evaluate(() => {
		setTimeout(() => {
			throw Object.assign(new Error('app bug'), { code: 'ERR_APP' });
		});
	});
	await page.waitForTimeout(200);

	expect(await overlay(page)).toBeNull();
	await page.close();
});

// An edit to any page after this one was served marks it, so its next in-place navigation loads a document.
test('a page edit made after the page was served marks it; an earlier one does not', async () => {
	const page = await servedPage(3);
	const deliver = (edit: number) =>
		page.evaluate(
			([event, edit]) =>
				(globalThis as unknown as { __hot: Record<string, (data: unknown) => void> }).__hot[
					event as string
				]!({ edit }),
			[MARKLESS_DEV_PAGE_EDIT_EVENT, edit] as const,
		);
	const marked = () =>
		page.evaluate(
			([served, edited]) =>
				document.querySelector(`script[${served}]`)!.hasAttribute(edited!),
			[MARKLESS_DEV_RELOADS_ATTRIBUTE, MARKLESS_DEV_EDITED_ATTRIBUTE],
		);

	await deliver(2);
	expect(await marked()).toBe(false);
	await deliver(3);
	expect(await marked()).toBe(true);
	await page.close();
});
