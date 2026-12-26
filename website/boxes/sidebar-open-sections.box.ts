import { box } from '@async/witness';
import { unwatched } from '../../scripts/test-utils/unwatched-box.ts';

const WAIT = { timeoutMs: 30_000 };
const branch = (title: string) => `.sidebar .branch[aria-label="${title}"]`;
const current = (href: string) => `.sidebar a[aria-current="page"][href="${href}"]`;
const trigger = (title: string) => `${branch(title)} > .branch-trigger`;
const expanded = (title: string, open: boolean) =>
	`${branch(title)}[aria-expanded="${open ? 'true' : 'false'}"]`;
const DRAWER_OPEN = '.sidebar-disclosure[open]';
const DRAWER_CLOSED = '.sidebar-disclosure:not([open])';

export default box(
	{
		name: 'website sidebar: a section the reader opened stays open across in-place navigation',
		tags: ['website', 'router', 'browser'],
		modes: ['dev'],
	},
	async ({ pipeline, browser, expect, receipt }) => {
		await pipeline.dev({ config: unwatched });
		// A page's first compile writes its code-block modules, and a new module file reloads open pages.
		for (const route of ['/build/elements', '/build/components', '/router/pages', '/router/links'])
			await browser.request(route);
		const page = await browser.visit('/build/elements');
		await expect.page.exists(page, current('/build/elements'), WAIT);
		// At the box's phone width the sections sit in a drawer that the top bar opens and that following a link closes.
		const openDrawer = async () => {
			await expect.page.exists(page, DRAWER_CLOSED, WAIT);
			await page.click('#mobile-sidebar-toggle', WAIT);
			await expect.page.exists(page, DRAWER_OPEN, WAIT);
			// A click is aimed at where the link is now, so the drawer must have stopped sliding.
			await expect.page.computedStyle(page, '.sidebar-scroll', { translate: '0px' }, WAIT);
		};
		await openDrawer();
		await expect.page.exists(page, expanded('Building an app', true), WAIT);
		await expect.page.exists(page, expanded('Router', false), WAIT);

		await page.click(trigger('Router'), WAIT);
		await expect.page.exists(page, expanded('Router', true), WAIT);

		await page.click('.sidebar a[href="/build/components"]', WAIT);
		await expect.page.exists(page, current('/build/components'), WAIT);
		await openDrawer();
		await expect.page.exists(page, expanded('Router', true), WAIT);
		await expect.page.exists(page, expanded('Building an app', true), WAIT);

		// The next page's own section opens, and a navigation closes none: the section the reader left stays open too.
		await page.click('.sidebar a[href="/router/pages"]', WAIT);
		await expect.page.exists(page, current('/router/pages'), WAIT);
		await expect.page.exists(page, expanded('Router', true), WAIT);
		await expect.page.exists(page, expanded('Building an app', true), WAIT);
		await openDrawer();
		await page.click(trigger('Building an app'), WAIT);
		await expect.page.exists(page, expanded('Building an app', false), WAIT);

		// Opened or closed by hand, a section stays that way while the reader moves within the same section.
		await page.click(trigger('Building an app'), WAIT);
		await expect.page.exists(page, expanded('Building an app', true), WAIT);
		await page.click(trigger('Router'), WAIT);
		await expect.page.exists(page, expanded('Router', false), WAIT);
		await page.click('#mobile-sidebar-toggle', WAIT);
		await expect.page.exists(page, DRAWER_CLOSED, WAIT);
		await expect.page.computedStyle(page, '.sidebar-backdrop', { visibility: 'hidden' }, WAIT);
		await page.click('.pager-next[href="/router/links"]', WAIT);
		await expect.page.exists(page, current('/router/links'), WAIT);
		await expect.page.exists(page, expanded('Router', false), WAIT);
		await expect.page.exists(page, expanded('Building an app', true), WAIT);

		// The kept sidebar still answers the reader after all of that.
		await openDrawer();
		await page.click(trigger('Router'), WAIT);
		await expect.page.exists(page, expanded('Router', true), WAIT);

		if (
			(await page.networkRequests()).filter((request) => request.resourceType === 'Document')
				.length !== 1
		)
			throw new Error('Sidebar navigation reloaded the document.');

		// A full load opens the page's section plus every one the reader left open.
		await page.reload();
		await expect.page.exists(page, current('/router/links'), WAIT);
		await expect.page.exists(page, expanded('Router', true), WAIT);
		await expect.page.exists(page, expanded('Building an app', true), WAIT);
		await expect.page.exists(page, expanded('Tooling', false), WAIT);
		await expect.page.outcome(page, { consoleErrors: 0, failedRequests: 0 }, WAIT);
		await receipt.capture('opened sidebar sections stay open across in-place navigation');
	},
);
