import { readFileSync } from 'node:fs';
import { box } from '@async/witness';
import { unwatched } from '../../scripts/test-utils/unwatched-box.ts';

const WAIT = { timeoutMs: 30_000 };
// The home page's heading as its page source writes it, so a copy edit does not strand the box.
const HOME_HEADING = /^# (.+)$/m.exec(
	readFileSync(new URL('../pages/index.mdx', import.meta.url), 'utf8'),
)![1]!;

export default box(
	{
		name: 'website sidebar: navigation keeps the document and resumes the destination',
		tags: ['website', 'router', 'browser'],
		modes: ['dev'],
	},
	async ({ pipeline, browser, expect, receipt }) => {
		await pipeline.dev({ config: unwatched });
		// A page's first compile writes its code-block modules, and a new module file reloads open pages.
		for (const route of ['/', '/start/new-app']) await browser.request(route);
		const page = await browser.visit('/');
		await expect.page.text(page, 'h1', HOME_HEADING, WAIT);
		// At the box's phone width the pages sit in a drawer, opened from the top bar.
		const openDrawer = async () => {
			await page.click('#mobile-sidebar-toggle', WAIT);
			// A click is aimed at where the link is now, so the drawer must have stopped sliding.
			await expect.page.computedStyle(page, '.sidebar-scroll', { translate: '0px' }, WAIT);
		};
		await openDrawer();
		await page.click('.sidebar a[href="/start/new-app"]', WAIT);
		await expect.page.text(page, 'h1', 'Create an app', WAIT);
		const documents = (await page.networkRequests()).filter(
			(request) => request.resourceType === 'Document',
		);
		if (documents.length !== 1) {
			throw new Error(
				`Sidebar navigation loaded ${documents.length} documents instead of one.`,
			);
		}
		await expect.page.exists(
			page,
			'.sidebar .branch[aria-expanded="true"] a[aria-current="page"][href="/start/new-app"]',
			WAIT,
		);
		// The page starts in the system's theme, so the button on show may offer either one.
		const themeButton = (await page.controls()).find((control) => /^Switch to the (dark|light) theme$/.test(control.name));
		if (!themeButton) throw new Error('No theme button is on show in the top bar.');
		await page.click(themeButton.selector, WAIT);
		await expect.page.exists(page, themeButton.name.includes('dark') ? 'html.dark' : 'html.light', WAIT);
		await expect.page.exists(page, '.site-navbar', WAIT);
		// Following a link closed the drawer; the reader opens it again on the page it brought.
		await expect.page.exists(page, '.sidebar-disclosure:not([open])', WAIT);
		await openDrawer();
		for (let click = 0; click < 6; click++) {
			await page.click('.mode-select-trigger', WAIT);
			await expect.page.exists(
				page,
				`.mode-select-trigger[aria-expanded="${click % 2 === 0}"]`,
				WAIT,
			);
		}
		await expect.page.exists(page, '.sidebar-disclosure[open]', WAIT);
		await page.click('.mobile-bar .bar-brand', WAIT);
		await expect.page.text(page, 'h1', HOME_HEADING, WAIT);
		// The drawer must not lie over the page the bar's link brought.
		await expect.page.exists(page, '.sidebar-disclosure:not([open])', WAIT);
		if (
			(await page.networkRequests()).filter((request) => request.resourceType === 'Document')
				.length !== 1
		) {
			throw new Error('The navbar home link reloaded the document.');
		}
		await expect.page.outcome(page, { consoleErrors: 0, failedRequests: 0 }, WAIT);
		await receipt.capture('sidebar page link and navbar home link preserve the document');
	},
);
