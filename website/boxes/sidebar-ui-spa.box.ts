import { box } from '@async/witness';

const WAIT = { timeoutMs: 30_000 };

export default box(
	{
		name: 'website UI sidebar renders destination pages without reloading',
		tags: ['website', 'router', 'browser'],
		modes: ['dev'],
	},
	async ({ pipeline, browser, expect, receipt }) => {
		await pipeline.dev({
			config: (config) => ({ ...config, server: { ...config.server, watch: null } }),
		});
		// A page's first compile writes its code-block modules, and a new module file reloads open pages.
		for (const route of ['/ui/select', '/ui/combobox']) await browser.request(route);
		const page = await browser.visit('/ui/select');
		await expect.page.text(page, 'h1', 'select', WAIT);
		await page.click('.sidebar-summary', WAIT);
		await page.click('.sidebar a[href="/ui/combobox"]', WAIT);
		await expect.page.text(page, 'h1', 'combobox', WAIT);
		await expect.page.exists(page, '.site-navbar', WAIT);
		if (
			(await page.networkRequests()).filter((request) => request.resourceType === 'Document')
				.length !== 1
		)
			throw new Error('UI sidebar reloaded the document');
		await expect.page.outcome(page, { consoleErrors: 0 }, WAIT);
		// A press cancels the fetch-ahead a hover started, which Chrome reports as ERR_ABORTED; only other failures are failures.
		const failed = (await page.networkRequests()).filter(
			(request) => request.failedReason !== null && request.failedReason !== 'net::ERR_ABORTED',
		);
		if (failed.length > 0)
			throw new Error(
				`UI sidebar requests failed: ${failed.map((request) => `${request.url} (${request.failedReason})`).join(', ')}`,
			);
		await receipt.capture('UI sidebar rendered combobox from select without reloading');
	},
);
