import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFile } from 'node:fs/promises';
import { resolve } from 'pathe';
import { expect, test } from 'vitest';
import { launchBrowser } from '../../../scripts/test-utils/browser.ts';
import { prerenderPages } from './helpers/prerender-pages.ts';

// A prerendered page's startup script lists only the event types its served
// markup needs. An element an @if inside @try commits after resume can ask for
// a type the list never had (dblclick here), and the runtime hands that type
// back to the startup script, which must start listening for it.

const pages = [
	{ page: 'late-mount/TryIf.tsui', script: 'data-markless-self-wake' },
	{ page: 'late-mount/SettleTryIf.tsui', script: 'data-markless-settle-module' },
] as const;
const dist = prerenderPages('.markless-late-events', pages.map(({ page }) => ({ page, wake: true })));

for (const { page, script } of pages) {
	test(`${page}: a chip mounted after resume takes an event type the startup script never listed`, async () => {
		const root = await dist(page);
		const html = await readFile(resolve(root, 'index.html'), 'utf8');
		expect(html).toContain(script);
		expect(html).not.toMatch(/\(\[[^\]]*"dblclick"/);

		const server = createServer(async (request, response) => {
			const path = new URL(request.url ?? '/', 'http://fixture.local').pathname;
			try {
				const body = await readFile(
					resolve(root, `.${path === '/' ? '/index.html' : path}`),
				);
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
		const { port } = server.address() as AddressInfo;
		const browser = await launchBrowser();
		try {
			const tab = await browser.newPage();
			const errors: string[] = [];
			tab.on('pageerror', (error) => errors.push(error.message));
			await tab.goto(`http://127.0.0.1:${port}/`);
			await tab.waitForLoadState('networkidle');
			const chip = tab.locator('[data-chip]');
			await tab.locator('[data-open]').click();
			await expect.poll(() => chip.textContent()).toBe('chip 0/0');
			await chip.click();
			await expect.poll(() => chip.textContent()).toBe('chip 1/0');
			await chip.dispatchEvent('dblclick');
			await expect.poll(() => chip.textContent()).toBe('chip 1/1');
			expect(errors).toEqual([]);
		} finally {
			await browser.close();
			await new Promise<void>((done) => server.close(() => done()));
		}
	}, 120_000);
}
