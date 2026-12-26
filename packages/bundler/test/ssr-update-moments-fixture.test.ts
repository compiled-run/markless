import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { type Page } from '@playwright/test';
import { resolve } from 'pathe';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { listenOnFreePort } from './helpers/listen.ts';
import { launchBrowser } from '../../../scripts/test-utils/browser.ts';

// onBeforeUpdate, onAfterUpdate and onBeforeRemove written inside a child component, which the page renders
// once, twice, two components deep and in the rows of a keyed @for; the page itself has none.

const exec = promisify(execFile);
const root = resolve(import.meta.dirname, '../../..');
const fixture = resolve(root, 'packages/bundler/fixtures/vite-ssr-update-moments');
const dist = resolve(fixture, 'dist');
let port = 0;
let server: ReturnType<typeof createServer> | undefined;

beforeAll(async () => {
	await rm(dist, { force: true, recursive: true });
	await exec(resolve(root, 'node_modules/.bin/vp'), ['build', '--app'], { cwd: fixture });
	const entry = (await import(
		`${pathToFileURL(resolve(dist, 'server-render/server.js')).href}?test=${Date.now()}`
	)) as { render(): Promise<string> };
	const html = `<!doctype html><html><body>${await entry.render()}</body></html>`;
	server = createServer(async (request, response) => {
		const path = new URL(request.url ?? '/', 'http://fixture.local').pathname;
		if (path === '/') {
			response.setHeader('Content-Type', 'text/html;charset=utf-8');
			response.end(html);
			return;
		}
		try {
			const source = await readFile(resolve(dist, `.${path}`));
			response.setHeader('Content-Type', 'text/javascript');
			response.end(source);
		} catch {
			response.statusCode = 404;
			response.end();
		}
	});
	port = await listenOnFreePort(server);
}, 120_000);

afterAll(async () => {
	await new Promise<void>((done) => (server ? server.close(() => done()) : done()));
	if (!process.env.T065_KEEP) await rm(dist, { force: true, recursive: true });
});

const moments = (page: Page) =>
	page.evaluate(() => (globalThis as { __moments?: string[] }).__moments ?? []);
const rows = (page: Page, list: string) =>
	page.locator(`ul[data-list="${list}"] > li`).allTextContents();

async function press(page: Page, list: string, button: 'add' | 'drop') {
	await page.locator(`section[data-name="${list}"] > button.${button}`).click();
}

async function open(run: (page: Page) => Promise<void>) {
	const browser = await launchBrowser();
	try {
		const page = await browser.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.goto(`http://127.0.0.1:${port}/`);
		await run(page);
		expect(errors).toEqual([]);
	} finally {
		await browser.close();
	}
}

const clear = (page: Page) =>
	page.evaluate(() => ((globalThis as { __moments?: string[] }).__moments = []));

test('moments on elements inside a child component run, for every place the page renders it', async () => {
	await open(async (page) => {
		for (const list of ['one', 'two', 'nested', 'row1', 'row2']) {
			await clear(page);
			await press(page, list, 'add');
			await expect.poll(() => rows(page, list)).toEqual(['a', 'b', 'n2']);
			// Before sees the two old rows, after the three new ones; no other list is called.
			await expect.poll(() => moments(page), list).toEqual([`${list}:before:2`, `${list}:after:3`]);

			await clear(page);
			await press(page, list, 'drop');
			await expect.poll(() => rows(page, list)).toEqual(['b', 'n2']);
			const seen = await moments(page);
			expect(seen.filter((entry) => entry.includes(':remove:')), list).toEqual([`${list}:remove:3`]);
			expect(seen.filter((entry) => !entry.includes(':remove:')), list).toEqual([
				`${list}:before:3`,
				`${list}:after:2`,
			]);
		}
	});
}, 120_000);

test("the page's own first click, changing a prop the child renders, calls the child's moments", async () => {
	await open(async (page) => {
		await page.locator('button.retag').click();
		await expect.poll(() => page.locator('ul[data-list="one"]').getAttribute('data-tag')).toBe('fancy');
		await expect.poll(() => moments(page)).toEqual(['one:before:2', 'one:after:2']);
	});
}, 120_000);
