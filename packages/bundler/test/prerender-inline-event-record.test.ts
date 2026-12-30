import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFile } from 'node:fs/promises';
import { type Page } from '@playwright/test';
import { resolve } from 'pathe';
import { expect, test } from 'vitest';
import { launchBrowser } from '../../../scripts/test-utils/browser.ts';
import { prerenderPages } from './helpers/prerender-pages.ts';

// A prerendered page's startup script records each event it forwards before the runtime starts,
// in the container's record of unhandled events an in-place navigation waits for.

const pages = [
	{ page: 'App.tsui', boot: 'prerender', press: '[data-left-increment]', shows: '[data-counter-side="left"]', text: /^1$/ },
	{ page: 'late-mount/SettleTryIf.tsui', boot: 'settle', press: '[data-open]', shows: '[data-chip]', text: /chip 0\/0/ },
] as const;
const dist = prerenderPages('.markless-event-record', pages.map(({ page }) => ({ page, wake: true })));

const unhandled = (tab: Page) =>
	tab.evaluate(
		() =>
			(document.querySelector('[data-async-container]') as { __mH?: Map<object, unknown> }).__mH
				?.size ?? 0,
	);

async function serve(root: string) {
	const server = createServer(async (request, response) => {
		const path = new URL(request.url ?? '/', 'http://fixture.local').pathname;
		try {
			const body = await readFile(resolve(root, `.${path === '/' ? '/index.html' : path}`));
			response.setHeader(
				'Content-Type',
				path.endsWith('.js') ? 'text/javascript' : 'text/html;charset=utf-8',
			);
			response.end(body);
		} catch {
			response.statusCode = 404;
			response.end();
		}
	});
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	return {
		origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
		close: () => new Promise<void>((done) => server.close(() => done())),
	};
}

for (const { page, boot, press, shows, text } of pages) {
	test(`${boot} boot: an event before the runtime starts stays recorded until it is handled, and a failed forward is reported once`, async () => {
		const root = await dist(page);
		const html = await readFile(resolve(root, 'index.html'), 'utf8');
		const resumeModule = /data-markless-resume-module="([^"]+)"/.exec(html)![1]!;
		expect(html.includes('data-markless-settle-module')).toBe(boot === 'settle');
		expect(html).not.toContain('data-markless-self-wake');
		const server = await serve(root);
		const browser = await launchBrowser();
		try {
			const tab = await browser.newPage();
			const errors: string[] = [];
			tab.on('pageerror', (error) => errors.push(error.message));
			let release!: () => void;
			const released = new Promise<void>((done) => (release = done));
			await tab.route(
				(url) => url.pathname === resumeModule,
				async (route) => {
					await released;
					await route.continue();
				},
			);
			await tab.goto(`${server.origin}/`);
			await tab.waitForLoadState('load');
			await tab.locator(press).click();
			await expect.poll(() => unhandled(tab)).toBe(1);
			// A followed link is the navigation itself: the boot forwards it but records nothing.
			// The settle page has no link of its own, and a link added to it fails its resume (also before the record).
			if (boot === 'prerender')
				await tab.evaluate(() => {
					const link = document.createElement('a');
					link.href = '#followed';
					link.textContent = 'Followed';
					document.querySelector('[data-async-container]')!.append(link);
					link.click();
					link.remove();
				});
			expect(await unhandled(tab)).toBe(1);
			release();
			await expect.poll(() => tab.locator(shows).textContent()).toMatch(text);
			await expect.poll(() => unhandled(tab)).toBe(0);
			expect(errors).toEqual([]);
			await tab.close();

			const failing = await browser.newPage();
			const failures: string[] = [];
			failing.on('pageerror', (error) => failures.push(error.message));
			await failing.route(
				(url) => url.pathname === resumeModule,
				(route) => route.abort(),
			);
			await failing.goto(`${server.origin}/`);
			await failing.waitForLoadState('load');
			await failing.locator(press).click();
			await expect.poll(() => failures.length).toBe(1);
			expect(await unhandled(failing)).toBe(0);
			await failing.close();
		} finally {
			await browser.close();
			await server.close();
		}
	}, 180_000);
}
