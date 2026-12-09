import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { createServerEntry } from '../../src/vite/runtime/create-server-entry.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';

// The built link bridge in a real browser: focus, hover and press load the router's navigation code only for a link it can follow.

vi.setConfig({ testTimeout: 30_000 });

const NOT_ROUTED = {
	other: '<a data-case href="https://blog.example/post">Blog</a>',
	download: '<a data-case href="/report.csv" download>Report</a>',
	newTab: '<a data-case href="/about" target="_blank">About in a new tab</a>',
	external: '<a data-case href="/about" rel="external">About, full load</a>',
	hashRoute: '<a data-case href="#/settings">Settings</a>',
	samePage: '<a data-case href="#top">Top</a>',
};
// Each focus reports itself once the bridge's own capture listener has run.
const SEEN = `<script>document.addEventListener('focusin',()=>fetch('/seen'))</script>`;

let browser: Browser;
let server: Server;
let origin = '';
let runPath = '';
let body = '';
const requested: string[] = [];

beforeAll(async () => {
	const entry = createServerEntry({
		navigationEntryPath: '/build/navigation.js',
		fragmentEntryPath: '/build/fragment.js',
		pageModuleLoaders: {
			'pages/index.tsrx': async () => ({
				default: { renderSsr: async () => ({ html: body }) },
			}),
			'pages/about.tsrx': async () => ({
				default: { renderSsr: async () => ({ html: '<p>About</p>' }) },
			}),
		},
		routeFileIds: ['pages/index.tsrx', 'pages/about.tsrx'],
	});
	await entry.fetch(new Request('http://router.test/'));
	const modules = entry.linkBridgeModules ?? [];
	runPath = modules[2]?.path ?? '';
	if (!runPath) throw new Error('the built bridge has no run half to load later');
	server = createServer(async (request, response) => {
		const path = new URL(request.url!, 'http://x').pathname;
		requested.push(path);
		const module = modules.find((candidate) => candidate.path === path);
		if (module) {
			response.writeHead(200, { 'content-type': 'text/javascript' });
			return response.end(module.source);
		}
		if (path === '/') {
			const page = await entry.fetch(new Request(`http://router.test${request.url}`));
			response.writeHead(page.status, { 'content-type': 'text/html' });
			return response.end(await page.text());
		}
		response.writeHead(204);
		response.end();
	});
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	browser = await launchBrowser();
});

afterAll(async () => {
	await browser?.close();
	server?.close();
});

async function open(html: string): Promise<Page> {
	body = `${html}${SEEN}`;
	requested.length = 0;
	const page = await browser.newPage();
	await page.goto(origin);
	await page.waitForLoadState('load');
	return page;
}

async function focusEach(page: Page): Promise<void> {
	for (const link of await page.locator('[data-case]').all()) {
		const seen = page.waitForResponse((response) => response.url().endsWith('/seen'));
		await link.focus();
		await seen;
	}
}

test('focusing a link the router cannot follow loads none of its code', async () => {
	const page = await open(Object.values(NOT_ROUTED).join(''));
	await focusEach(page);
	expect(requested).not.toContain(runPath);
	await page.close();
});

test('a press on a link to another site loads none of its code', async () => {
	const page = await open(NOT_ROUTED.other);
	const seen = page.waitForResponse((response) => response.url().endsWith('/seen'));
	await page.locator('[data-case]').dispatchEvent('pointerdown');
	await page.locator('[data-case]').focus();
	await seen;
	expect(requested).not.toContain(runPath);
	await page.close();
});

test('focusing a link to one of the pages loads it', async () => {
	const page = await open('<a data-case data-markless-router-link href="/about">About</a>');
	const run = page.waitForRequest((request) => request.url().endsWith(runPath));
	await page.locator('[data-case]').focus();
	await run;
	await page.close();
});
