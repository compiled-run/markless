import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';

// A <form method="get"> to a page of the app: the browser's own submit with JavaScript off, a navigation in place with it on.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let server: BuiltServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-get-form-app-'));
	await cp(resolve(import.meta.dirname, '../fixtures/get-form-app'), root, { recursive: true });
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
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

async function open(javaScriptEnabled: boolean, path = '/jobs') {
	const context = await browser!.newContext({ javaScriptEnabled });
	const page = await context.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	const documents: string[] = [];
	page.on('request', (request) => {
		if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
			const url = new URL(request.url());
			documents.push(url.pathname + url.search);
		}
	});
	await page.goto(server!.origin + path);
	if (javaScriptEnabled) await page.waitForLoadState('networkidle');
	return { page, documents, errors, close: () => context.close() };
}

const address = (page: Page) => page.evaluate(() => location.pathname + location.search);
const titles = (page: Page) => page.locator('[data-list] li').allTextContents();
const shows = (page: Page, chosen: string) =>
	page.waitForFunction(
		(text) => document.querySelector('[data-chosen]')?.textContent === text,
		`state ${chosen}`,
	);
const controls = (page: Page) =>
	page.evaluate(() => ({
		state: document.querySelector<HTMLSelectElement>('[data-state]')!.value,
		q: document.querySelector<HTMLInputElement>('[data-q]')!.value,
	}));

test('only a page with a GET form carries the check its boot runs on submit', async () => {
	const served = async (path: string) => (await fetch(server!.origin + path)).text();
	const jobs = await served('/jobs');
	expect(jobs).toContain(';self.__mGo||=');
	expect(jobs).toMatch(/m:on="[^"]*submit:-!g"/);
	expect(jobs).not.toContain(';self.__mInPlace||=');
	expect(await served('/')).not.toContain(';self.__mGo||=');
});

describe('with JavaScript off, a GET form is the browser’s', () => {
	test('the browser loads the address it names, empty fields and all, and the page reads it', async () => {
		const { page, documents, close } = await open(false);
		await page.selectOption('[data-state]', 'done');
		await page.click('[data-show]');
		await page.waitForURL(server!.origin + '/jobs?state=done&q=');
		expect(await page.textContent('[data-chosen]')).toBe('state done');
		expect(documents).toEqual(['/jobs', '/jobs?state=done&q=']);
		await close();
	});
});

describe('with JavaScript on, a GET form navigates in place', () => {
	test('the address takes the fields without the empty ones, the list reads it, and no page loads', async () => {
		const { page, documents, errors, close } = await open(true);
		const entries = await page.evaluate(() => history.length);
		await page.selectOption('[data-state]', 'done');
		await page.click('[data-show]');
		await shows(page, 'done');
		expect(await address(page)).toBe('/jobs?state=done');
		await page.waitForFunction(() => document.querySelectorAll('[data-list] li').length === 2);
		expect(await titles(page)).toEqual(['Paint the hall', 'Lift the rug']);
		expect(await page.evaluate(() => history.length)).toBe(entries + 1);
		expect(documents).toEqual(['/jobs']);
		expect(errors).toEqual([]);
		await close();
	});

	test('a part with its own state elsewhere on the page keeps it', async () => {
		const { page, close } = await open(true);
		await page.click('[data-press]');
		await page.click('[data-press]');
		await page.waitForFunction(
			() => document.querySelector('[data-press]')?.textContent === 'pressed 2',
		);
		await page.fill('[data-q]', 'Lift');
		await page.click('[data-show]');
		await page.waitForFunction(() => document.querySelectorAll('[data-list] li').length === 1);
		expect(await address(page)).toBe('/jobs?q=Lift');
		expect(await titles(page)).toEqual(['Lift the rug']);
		expect(await page.textContent('[data-press]')).toBe('pressed 2');
		await close();
	});

	test('Back and Forward bring back the address, the list and the controls together', async () => {
		const { page, close } = await open(true);
		await page.selectOption('[data-state]', 'open');
		await page.fill('[data-q]', 'Fix');
		await page.click('[data-show]');
		await shows(page, 'open');
		await page.selectOption('[data-state]', 'done');
		await page.fill('[data-q]', '');
		await page.click('[data-show]');
		await shows(page, 'done');
		expect(await address(page)).toBe('/jobs?state=done');

		await page.goBack();
		await shows(page, 'open');
		expect(await address(page)).toBe('/jobs?state=open&q=Fix');
		await page.waitForFunction(() => document.querySelectorAll('[data-list] li').length === 1);
		expect(await titles(page)).toEqual(['Fix the lift']);
		expect(await controls(page)).toEqual({ state: 'open', q: 'Fix' });

		await page.goBack();
		await shows(page, '');
		expect(await address(page)).toBe('/jobs');
		await page.waitForFunction(() => document.querySelectorAll('[data-list] li').length === 4);
		expect(await controls(page)).toEqual({ state: '', q: '' });

		await page.goForward();
		await shows(page, 'open');
		expect(await controls(page)).toEqual({ state: 'open', q: 'Fix' });
		await close();
	});

	test('a submit event a script dispatches is left alone, as the browser leaves it', async () => {
		const { page, documents, close } = await open(true);
		const prevented = await page.evaluate(() => {
			const event = new SubmitEvent('submit', { bubbles: true, cancelable: true });
			document.querySelector('[data-filters]')!.dispatchEvent(event);
			return event.defaultPrevented;
		});
		expect(prevented).toBe(false);
		await page.waitForTimeout(300);
		expect(await address(page)).toBe('/jobs');
		expect(documents).toEqual(['/jobs']);
		await close();
	});

	test('a button with formmethod="get" on a POST form navigates in place to the address it names', async () => {
		const { page, documents, close } = await open(true);
		await page.click('[data-find]');
		await page.waitForFunction(() => document.querySelectorAll('[data-list] li').length === 1);
		expect(await address(page)).toBe('/jobs?q=Lift');
		expect(await titles(page)).toEqual(['Lift the rug']);
		expect(documents).toEqual(['/jobs']);
		await close();
	});
});

describe('a GET form costs its page what a link costs', () => {
	const scriptsFor = async (act: (page: Page) => Promise<void>) => {
		const { page, errors, close } = await open(true, '/search');
		const scripts: string[] = [];
		page.on('request', (request) => {
			if (request.resourceType() === 'script') scripts.push(new URL(request.url()).pathname);
		});
		await act(page);
		await page.waitForFunction(() => document.querySelector('[data-shown]')?.textContent === 'looking for lift');
		const address = await page.evaluate(() => location.pathname + location.search);
		await close();
		expect(errors).toEqual([]);
		return { scripts: scripts.sort(), address };
	};

	test('typing and pressing Find loads the scripts a link to the same address loads, and wakes nothing else', async () => {
		const submitted = await scriptsFor(async (page) => {
			await page.fill('[data-q]', 'lift');
			await page.click('[data-find]');
		});
		const linked = await scriptsFor((page) =>
			page.evaluate(() => {
				const link = document.body.appendChild(document.createElement('a'));
				link.href = '/search?q=lift';
				link.click();
			}),
		);
		expect(submitted.address).toBe('/search?q=lift');
		expect(submitted).toEqual(linked);
	});
});
