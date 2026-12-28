import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Browser } from '@playwright/test';

const html =
	'<!doctype html><title>warm</title><p>warm</p><script type="module" src="/warm.js"></script>';
const script = 'document.body.dataset.ready = "true";';

/** Shows one page with a script file in `browser` and closes it again, so whatever a first page costs is paid here. */
export async function showFirstPage(browser: Pick<Browser, 'newPage'>): Promise<void> {
	const server = createServer((request, response) => {
		const isScript = request.url === '/warm.js';
		response.setHeader(
			'Content-Type',
			isScript ? 'text/javascript' : 'text/html;charset=utf-8',
		);
		response.end(isScript ? script : html);
	});
	await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening));
	try {
		const page = await browser.newPage();
		await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
		await page.waitForFunction(() => document.body.dataset.ready === 'true');
		await page.close();
	} finally {
		server.closeAllConnections();
		server.close();
	}
}
