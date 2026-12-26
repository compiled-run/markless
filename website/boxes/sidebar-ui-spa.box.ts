import { box } from '@async/witness';
import { FRAGMENT_PATH_PREFIX } from '../../packages/router/src/vite/fragment-navigation.ts';
import { unwatched } from '../../scripts/test-utils/unwatched-box.ts';

const WAIT = { timeoutMs: 30_000 };

export default box(
	{
		name: 'website UI sidebar renders destination pages without reloading',
		tags: ['website', 'router', 'browser'],
		modes: ['dev'],
	},
	async ({ pipeline, browser, expect, receipt }) => {
		await pipeline.dev({ config: unwatched });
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
		const requests = await page.networkRequests();
		const pathOf = (url: string) => new URL(url).pathname;
		const destination = `${FRAGMENT_PATH_PREFIX}/ui/combobox`;
		const arrived = requests.find((request) => pathOf(request.url) === destination);
		if (!arrived || arrived.failedReason !== null)
			throw new Error(`The fetch of ${destination} did not arrive: ${arrived?.failedReason ?? 'never requested'}`);
		// A fetch-ahead still arriving when the press starts is cancelled on purpose; every other failed request fails the box.
		const failed = requests.filter(
			(request) =>
				request.failedReason !== null &&
				!(
					request.failedReason === 'net::ERR_ABORTED' &&
					pathOf(request.url).startsWith(`${FRAGMENT_PATH_PREFIX}/`) &&
					request.startTimeMs <= arrived.startTimeMs
				),
		);
		if (failed.length > 0)
			throw new Error(
				`UI sidebar requests failed: ${failed.map((request) => `${request.url} (${request.failedReason})`).join(', ')}`,
			);
		await receipt.capture('UI sidebar rendered combobox from select without reloading');
	},
);
