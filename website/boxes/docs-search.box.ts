import { box } from '@async/witness';
import { chromium, expect, type Page } from '@playwright/test';
import { SEARCH_INDEX_FILE } from '../components/docs/search/search-load.ts';
import { asset } from '../site-base.ts';
import { unwatched } from '../../scripts/test-utils/unwatched-box.ts';

// The dialog's handlers, the families it is built from, and the index: none may load before the first open.
const OPEN_COST = /search-index\.json|markless:symbol:[^?]*(?:components%2Fdocs%2Fsearch|modal%2Fmodal\.tsui|combobox%2Fcombobox\.tsui)/;

// A cold dev server compiles every handler the first open and the first keystrokes reach.
const COLD = { timeout: 30_000 };

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Search the docs' });
const options = (page: Page) => dialog(page).getByRole('option');

export default box(
	{
		name: 'website docs search: Cmd K opens it, typing finds headings, the keys walk the hits and Enter lands on the anchor, with no dialog code run and no index fetched before the first open',
		tags: ['website', 'browser'],
		modes: ['dev'],
	},
	async ({ pipeline, receipt }) => {
		const server = await pipeline.dev({ config: unwatched });
		// A page's first compile writes its code-block modules, and a new module file reloads open pages; the index renders every page.
		for (const route of ['/concepts/state', '/build/shared', asset(SEARCH_INDEX_FILE)])
			expect((await fetch(new URL(route, server.url))).status, `${route} answers before the browser opens`).toBe(200);
		const browser = await chromium.launch({ headless: true });
		try {
			const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
			const errors: string[] = [];
			page.on('pageerror', (error) => errors.push(String(error)));
			const requested: string[] = [];
			page.on('request', (request) => requested.push(request.url()));
			// Which module or script asked for each file, so a file that comes too early names what fetched it.
			const askedBy = new Map<string, string>();
			const network = await page.context().newCDPSession(page);
			await network.send('Network.enable');
			network.on('Network.requestWillBeSent', ({ request, initiator }) => {
				askedBy.set(request.url, initiator.stack?.callFrames[0]?.url || initiator.url || initiator.type);
			});
			const trail = (url: string) => {
				const files = [url];
				for (let by = askedBy.get(url); by && !files.includes(by); by = askedBy.get(by)) files.push(by);
				return files.join('\n    asked for by ');
			};
			// Chromium on Linux hovers the page's top left corner by itself, which wakes the navbar there with no reader at all.
			await page.addInitScript(() => {
				for (const type of ['pointerover', 'pointermove', 'pointerout', 'mouseover', 'mousemove', 'mouseout'])
					addEventListener(type, (event) => event.stopImmediatePropagation(), { capture: true });
			});
			await page.goto(new URL('/concepts/state', server.url).href, { waitUntil: 'networkidle' });

			const early = requested.filter((url) => OPEN_COST.test(url)).map(trail);
			expect(early, 'no dialog code runs and no index is fetched with the page').toEqual([]);
			await expect(dialog(page)).toBeHidden();

			await page.keyboard.press('ControlOrMeta+k');
			await expect(dialog(page)).toBeVisible(COLD);
			const field = dialog(page).getByRole('combobox');
			await expect(field).toBeFocused(COLD);
			expect(requested.some((url) => url.includes('search-index.json')), 'the first open loads the index').toBe(true);

			await field.pressSequentially('shared');
			await expect(options(page).first()).toBeVisible(COLD);
			await expect(options(page).first().locator('mark')).toHaveText(/shared/i);
			const values = await options(page).evaluateAll((rows) => rows.map((row) => row.getAttribute('ui-value')));
			expect(values.length).toBeGreaterThan(1);
			expect(values.some((value) => value?.startsWith('/build/shared#')), 'a hit names a heading anchor on the shared() page').toBe(true);

			await page.keyboard.press('ArrowDown');
			await expect(options(page).nth(0)).toHaveAttribute('ui-highlighted', '', COLD);
			await page.keyboard.press('ArrowDown');
			await expect(options(page).nth(1)).toHaveAttribute('ui-highlighted', '');
			await page.keyboard.press('ArrowUp');
			await page.keyboard.press('ArrowDown');
			const target = await options(page).nth(1).getAttribute('ui-value');
			expect(target).toContain('#');

			await page.keyboard.press('Enter');
			await expect(dialog(page)).toBeHidden(COLD);
			await expect.poll(() => new URL(page.url()).pathname + new URL(page.url()).hash).toBe(target);
			const anchor = page.locator(`[id="${target!.split('#')[1]}"]`);
			await expect(anchor).toBeInViewport();
			receipt.note(JSON.stringify({ landedOn: target }));

			await page.keyboard.press('ControlOrMeta+k');
			await expect(dialog(page)).toBeVisible(COLD);
			await dialog(page).getByRole('combobox').fill('');
			await dialog(page).getByRole('combobox').pressSequentially('qqzzxv');
			await expect(dialog(page).getByText('Nothing in the docs matches “qqzzxv”.')).toBeVisible(COLD);
			await expect(dialog(page).locator('svg.nothing-found')).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(dialog(page)).toBeHidden();

			// The navbar has no search button for now, so the keys are the way in on the wide bar too, from 80rem.
			const fresh = await browser.newPage({ viewport: { width: 1300, height: 900 } });
			fresh.on('pageerror', (error) => errors.push(String(error)));
			await fresh.goto(new URL('/concepts/state', server.url).href, { waitUntil: 'networkidle' });
			const home = fresh.locator('.nav-pill .brand-link');
			await home.focus();
			await fresh.keyboard.press('ControlOrMeta+k');
			await expect(dialog(fresh)).toBeVisible(COLD);
			await expect(dialog(fresh).getByRole('combobox')).toBeFocused(COLD);
			await fresh.keyboard.press('Escape');
			await expect(dialog(fresh)).toBeHidden();
			await expect(home, 'closing the search gives focus back to where the reader was').toBeFocused();

			expect(errors).toEqual([]);
			await receipt.capture('Cmd K opens the search on both bars and Escape gives focus back; typing, arrows and Enter land on a heading anchor; the dialog code runs and the index loads only on open');
		} finally {
			await browser.close();
		}
	},
);
