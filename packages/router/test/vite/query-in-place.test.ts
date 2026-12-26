import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { PAGE_URL_FOLLOW_EXPORT } from '../../../serializer/src/page-url-follow.ts';
import { LINK_ATTRIBUTE, REPLACE_ATTRIBUTE } from '../../src/link-attributes.ts';
import { MARKLESS_ROUTER_RENDERED_EVENT } from '../../src/route-state.ts';
import { fragmentPageUrl } from '../../src/vite/fragment-navigation.ts';
import { isLinkBridgeModulePath } from '../../src/vite/runtime/link-bridge-module.ts';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';

// A navigation that changes only the query of a page that reads it only in computed values and markup updates the
// page in place: the address and the page's url change at the press and nothing is fetched for the page.

vi.setConfig({ testTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let browser: Browser | undefined;
let server: BuiltServer | undefined;
let dev: FixtureDevServer | undefined;

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-query-in-place-')));
	await cp(resolve(import.meta.dirname, '../fixtures/query-in-place-app'), root, {
		recursive: true,
	});
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	// Idle fetches on any link, so whether the idle tier runs never depends on how fast this machine measured the page's downloads.
	await buildFixture({ root, router: { prefetch: { idle: 'all' } } });
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	[browser, dev] = await Promise.all([launchBrowser(chromium), startFixtureDev(root)]);
	// The first visit to a page also waits for the server to compile it.
	for (const path of ['/', '/receipt?step=1']) await (await fetch(`${dev.origin}${path}`)).text();
}, 240_000);

afterAll(async () => {
	await browser?.close();
	await Promise.all([server?.close(), dev?.close()]);
	if (root) await rm(root, { recursive: true, force: true });
});

type Session = {
	readonly page: Page;
	readonly errors: string[];
	// Every page fragment fetched since the page opened (prefetches included), as the page URL it asks for.
	readonly fragments: string[];
	// Every request made after the page settled.
	readonly later: string[];
};

async function open(path: string): Promise<Session> {
	const page = await browser!.newPage({ viewport: { width: 800, height: 600 } });
	const errors: string[] = [];
	const fragments: string[] = [];
	const later: string[] = [];
	let settled = false;
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('request', (request) => {
		const url = new URL(request.url());
		const asked = fragmentPageUrl(url);
		if (asked) fragments.push(asked.pathname + asked.search);
		if (settled) later.push(url.pathname + url.search);
	});
	await page.goto(server!.origin + path);
	await page.waitForLoadState('networkidle');
	settled = true;
	return { page, errors, fragments, later };
}

// Clicks the link (none: no click) and reads the page in the next animation frame, before anything a fetch could bring paints.
const readNextFrame = (page: Page, name?: string) =>
	page.evaluate(async (linkText) => {
		if (linkText) [...document.querySelectorAll('a')].find((a) => a.textContent === linkText)!.click();
		await new Promise((done) => requestAnimationFrame(done));
		return {
			search: location.search,
			trade: document.querySelector('[data-trade]')?.textContent,
			rows: [...document.querySelectorAll('[data-list] li')].map((li) => li.textContent),
		};
	}, name);

// The pointer's warm-up has started the page's runtime and code: what a press then writes reaches the page in its own task.
const warmed = (page: Page) =>
	page.waitForFunction(
		() => typeof (document as Document & { __mQ?: { writer?: unknown } }).__mQ?.writer === 'function',
	);

const clickAndReadNextFrame =(page: Page, name: string) => readNextFrame(page, name);
const pageNow = (page: Page) => readNextFrame(page);

test('a filter link on a page that reads the query only in computed values shows its rows in the same frame, fetching nothing for the page', async () => {
	const { page, errors, later, fragments } = await open('/jobs');
	await expect.poll(() => page.locator('[data-list] li').count()).toBe(4);
	// A slow CI runner, at its slowest: the press must still reach the page in its own task.
	await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 6 });
	// The pointer reaching a link starts the page's own interaction code, as any first gesture on it does.
	await page.getByRole('link', { name: 'Plumbing', exact: true }).hover();
	await warmed(page);
	await page.waitForLoadState('networkidle');
	expect(later.filter((path) => !path.endsWith('.js'))).toEqual([]);
	const firstPress = later.length;

	expect(await clickAndReadNextFrame(page, 'Plumbing')).toEqual({
		search: '?trade=plumbing',
		trade: 'plumbing',
		rows: ['Fix sink', 'Clear drain'],
	});

	expect(await clickAndReadNextFrame(page, 'Electric')).toEqual({
		search: '?trade=electric',
		trade: 'electric',
		rows: ['Rewire hall', 'Swap breaker'],
	});
	expect(await clickAndReadNextFrame(page, 'All')).toEqual({
		search: '',
		trade: 'all',
		rows: ['Fix sink', 'Rewire hall', 'Clear drain', 'Swap breaker'],
	});
	await page.waitForLoadState('networkidle');
	// Rows coming back load the page's row-building code once, at the first press that builds a row; never the page.
	expect(later.slice(firstPress).filter((path) => !path.endsWith('.js'))).toEqual([]);
	// Not ahead of a press either: at idle, on the pointer or at the press, the page's own query links fetch nothing.
	expect(fragments).toEqual([]);
	expect(errors).toEqual([]);
	await page.close();
});

test('a press taken once the page is ready shows its rows in the same frame, however late its code arrived', async () => {
	const { page, errors } = await open('/jobs');
	await expect.poll(() => page.locator('[data-list] li').count()).toBe(4);
	await page.waitForLoadState('networkidle');
	await page.route('**/*.js', async (route) => {
		await new Promise((done) => setTimeout(done, 150));
		await route.continue();
	});
	await page.getByRole('link', { name: 'Plumbing', exact: true }).hover();
	await warmed(page);
	expect(await clickAndReadNextFrame(page, 'Plumbing')).toEqual({
		search: '?trade=plumbing',
		trade: 'plumbing',
		rows: ['Fix sink', 'Clear drain'],
	});
	expect(errors).toEqual([]);
	await page.close();
});

test('Back and Forward between query-only entries update the page in place, and page state survives', async () => {
	const { page, errors, later } = await open('/jobs');
	await page.locator('[data-presses]').click();
	await expect.poll(() => page.locator('[data-presses]').textContent()).toBe('pressed 1');
	await clickAndReadNextFrame(page, 'Plumbing');
	await clickAndReadNextFrame(page, 'Electric');
	await page.waitForLoadState('networkidle');
	const settled = later.length;

	await page.goBack();
	await expect.poll(() => pageNow(page)).toEqual({
		search: '?trade=plumbing',
		trade: 'plumbing',
		rows: ['Fix sink', 'Clear drain'],
	});
	await page.goBack();
	await expect.poll(() => pageNow(page)).toEqual({
		search: '',
		trade: 'all',
		rows: ['Fix sink', 'Rewire hall', 'Clear drain', 'Swap breaker'],
	});
	await page.goForward();
	await expect.poll(() => pageNow(page)).toMatchObject({ search: '?trade=plumbing', trade: 'plumbing' });
	expect(await page.locator('[data-presses]').textContent()).toBe('pressed 1');
	await page.waitForLoadState('networkidle');
	expect(later.slice(settled)).toEqual([]);
	expect(errors).toEqual([]);
	await page.close();
});

test('a replacing link pressed while another page is on its way announces no page shown until its own is', async () => {
	const { page, errors } = await open('/jobs');
	await page.route(
		(url) => fragmentPageUrl(url)?.search === '?held',
		() => {},
	);
	await page.getByRole('link', { name: 'Plumbing', exact: true }).hover();
	await warmed(page);
	const told = await page.evaluate(
		async ([rendered, link, replace]) => {
			const told: string[] = [];
			const shown = new Promise<void>((done) =>
				document.addEventListener(rendered, () => {
					told.push(location.pathname);
					if (location.pathname === '/plain') done();
				}),
			);
			const press = (href: string, ...attributes: string[]) => {
				const anchor = document.body.appendChild(document.createElement('a'));
				anchor.href = href;
				for (const name of attributes) anchor.setAttribute(name, '');
				anchor.click();
			};
			press('/plain?held', link);
			await new Promise((done) => setTimeout(done, 100));
			press('/plain', link, replace);
			await shown;
			return told;
		},
		[MARKLESS_ROUTER_RENDERED_EVENT, LINK_ATTRIBUTE, REPLACE_ATTRIBUTE] as const,
	);
	expect(told).toEqual(['/plain']);
	expect(errors).toEqual([]);
	await page.close();
});

test('links to the page shown that arrive after it loaded, in a streamed arm, are not fetched ahead as pages', async () => {
	const { page, errors, fragments } = await open('/board');
	await page.locator('[data-cards] a').first().waitFor();
	// The other page's link in view is fetched at idle; the scan issues every fetch it makes in that one task.
	await expect.poll(() => fragments).toContain('/');
	// A round trip after that task: any card link the scan fetched has been reported by now.
	await page.evaluate(() => 0);
	expect(fragments).toEqual(['/']);
	expect(errors).toEqual([]);
	await page.close();
});

test('a query-only press keeps focus on the link and the scroll offset', async () => {
	const { page, errors } = await open('/jobs');
	const low = page.locator('[data-low]');
	await low.scrollIntoViewIfNeeded();
	expect(await page.evaluate(() => scrollY)).toBeGreaterThan(1000);
	const top = () => low.evaluate((link) => Math.round(link.getBoundingClientRect().top));
	const before = await top();
	await low.focus();
	await page.keyboard.press('Enter');
	await expect.poll(() => page.locator('[data-trade]').textContent()).toBe('electric');
	// The rows above it shrink; the browser keeps the link where it was on screen, as it does for any change above.
	expect(await top()).toBe(before);
	expect(await page.evaluate(() => document.activeElement?.hasAttribute('data-low'))).toBe(true);
	expect(errors).toEqual([]);
	await page.close();
});

test('a GET form whose action is the page updates it in place, keeping focus on its button', async () => {
	const { page, errors, later } = await open('/jobs');
	await page.locator('[data-choose]').selectOption('electric');
	await page.locator('[data-show]').focus();
	await page.waitForLoadState('networkidle');
	const before = later.length;
	await page.keyboard.press('Enter');
	await expect.poll(() => pageNow(page)).toEqual({
		search: '?trade=electric',
		trade: 'electric',
		rows: ['Rewire hall', 'Swap breaker'],
	});
	expect(await page.evaluate(() => document.activeElement?.hasAttribute('data-show'))).toBe(true);
	await page.waitForLoadState('networkidle');
	expect(later.slice(before).filter((path) => !path.endsWith('.js'))).toEqual([]);
	expect(errors).toEqual([]);
	await page.close();
});

test('a page swapped in from another page updates in place too, and Back leaves it by a swap', async () => {
	const { page, errors, later } = await open('/');
	await page.getByRole('link', { name: 'Jobs' }).click();
	await expect.poll(() => page.locator('[data-list] li').count()).toBe(4);
	await page.getByRole('link', { name: 'Plumbing', exact: true }).hover();
	await warmed(page);
	await page.waitForLoadState('networkidle');
	const before = later.length;
	expect(await clickAndReadNextFrame(page, 'Plumbing')).toEqual({
		search: '?trade=plumbing',
		trade: 'plumbing',
		rows: ['Fix sink', 'Clear drain'],
	});
	await page.waitForLoadState('networkidle');
	expect(later.slice(before).filter((path) => !path.endsWith('.js'))).toEqual([]);
	await page.goBack();
	await expect.poll(() => pageNow(page)).toMatchObject({ search: '', trade: 'all' });
	await page.goBack();
	await expect.poll(() => page.locator('h1').textContent()).toBe('Home');
	expect(errors).toEqual([]);
	await page.close();
});

test('a page that reads the query in a plain const keeps fetching the page for a query-only link', async () => {
	// Nothing of the in-place update is served: no script, so no listener and no work at load or at a press.
	const html = await (await fetch(new URL('/plain', server!.origin))).text();
	expect(html).not.toContain(PAGE_URL_FOLLOW_EXPORT);
	expect(await (await fetch(new URL('/jobs', server!.origin))).text()).toContain(PAGE_URL_FOLLOW_EXPORT);
	const { page, errors, fragments } = await open('/plain');
	await page.getByRole('link', { name: 'Plumbing' }).click();
	await expect.poll(() => page.locator('[data-trade]').textContent()).toBe('plumbing');
	expect(fragments).toContain('/plain?trade=plumbing');
	expect(errors).toEqual([]);
	await page.close();
});

test('a post whose redirect changes only the query updates the page in place and clears the form', async () => {
	const { page, errors, fragments } = await open('/tickets');
	await expect.poll(() => page.locator('[data-tickets] li').count()).toBe(2);
	await page.locator('[data-query-title]').fill('Squeaky door');
	await page.locator('[data-query-submit]').click();
	await expect.poll(() => page.locator('[data-tickets] li').count()).toBe(3);
	expect(await page.evaluate(() => location.search)).toBe('?status=open');
	await expect.poll(() => page.locator('[data-query-title]').inputValue()).toBe('');
	expect(fragments.filter((path) => path.startsWith('/tickets'))).toEqual([]);
	expect(errors).toEqual([]);
	await page.close();
});

const EVERYONE = '<ul><li><a href="/people/ada">ada</a></li><li><a href="/people/grace">grace</a></li></ul>';
const ADA = '<ul><li><a href="/people/ada">ada</a></li></ul>';
const NO_ONE = '<p>No one found</p>';

for (const [path, rows] of [
	['/people', 'rows binding an attribute, from an async value'],
	['/people-cards', 'rows holding a component'],
] as const)
	test(`a query-only press swaps an @if between a list (${rows}) and its @else, both ways, with Back and Forward`, async () => {
		for (const startsEmpty of [false, true]) {
			const { page, errors, later, fragments } = await open(startsEmpty ? `${path}?name=nobody` : path);
			const shown = () =>
				page.locator('[data-found]').evaluate((found) => found.innerHTML.replace(/<!--.*?-->/g, ''));
			const follow = (name: string) => page.getByRole('link', { name, exact: true }).click();
			expect(await shown()).toBe(startsEmpty ? NO_ONE : EVERYONE);
			if (startsEmpty) await follow('Everyone');
			await expect.poll(shown).toBe(EVERYONE);
			await follow('Nobody');
			await expect.poll(shown).toBe(NO_ONE);
			await follow('Ada');
			await expect.poll(shown).toBe(ADA);

			await page.goBack();
			await expect.poll(shown).toBe(NO_ONE);
			await page.goBack();
			await expect.poll(shown).toBe(EVERYONE);
			await page.goForward();
			await expect.poll(shown).toBe(NO_ONE);
			await page.goForward();
			await expect.poll(shown).toBe(ADA);

			await page.waitForLoadState('networkidle');
			expect(later.filter((request) => !request.endsWith('.js'))).toEqual([]);
			expect(fragments).toEqual([]);
			expect(errors).toEqual([]);
			await page.close();
		}
	});

// Holds the router's own script files a page asks for from now on, until released.
async function holdRouterCode(page: Page, held: (asked: number) => boolean) {
	let asked = 0;
	let release!: () => void;
	const released = new Promise<void>((done) => (release = done));
	await page.route(
		(url) => isLinkBridgeModulePath(url.pathname),
		async (route) => {
			if (held(asked++)) await released;
			await route.continue().catch(() => {});
		},
	);
	return { release, asked: () => asked };
}

// Three pages in one document's history, the last two differing only in their query and holding no link.
async function openReceipts(origin: string) {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(origin);
	await page.getByRole('link', { name: 'Receipt' }).click();
	await expect.poll(() => page.locator('h1').textContent()).toBe('Receipt 1');
	await page.locator('[data-next]').click();
	// The first press on a dev server also waits for the server to transform the code it runs.
	await expect.poll(() => page.locator('h1').textContent(), { timeout: 10_000 }).toBe('Receipt 2');
	return { page, errors };
}

const heading = (page: Page) => page.evaluate(() => [location.pathname + location.search, document.querySelector('h1')?.textContent]);

for (const served of ['built', 'dev'] as const)
	test(`Back and Forward right after a reload show the page the address names (${served})`, async () => {
		const { page, errors } = await openReceipts((served === 'dev' ? dev! : server!).origin);
		await page.reload();
		await page.goBack();
		await expect.poll(() => heading(page)).toEqual(['/receipt?step=1', 'Receipt 1']);
		await page.reload();
		await page.goBack();
		await expect.poll(() => heading(page)).toEqual(['/', 'Home']);
		await page.goForward();
		await expect.poll(() => heading(page)).toEqual(['/receipt?step=1', 'Receipt 1']);
		await page.reload();
		await page.goForward();
		await expect.poll(() => heading(page)).toEqual(['/receipt?step=2', 'Receipt 2']);
		expect(errors).toEqual([]);
		await page.close();
	});

test('Back after a reload shows the page the address names when the navigation code arrives after it', async () => {
	const { page, errors } = await openReceipts(server!.origin);
	const code = await holdRouterCode(page, (asked) => asked > 0);
	await page.reload();
	await page.goBack();
	await expect.poll(code.asked).toBe(2);
	expect(await heading(page)).toEqual(['/receipt?step=1', 'Receipt 2']);
	code.release();
	await expect.poll(() => heading(page)).toEqual(['/receipt?step=1', 'Receipt 1']);
	expect(errors).toEqual([]);
	await page.close();
});

test('Back after a reload shows the page the address names when no router code had arrived yet', async () => {
	const { page, errors } = await openReceipts(server!.origin);
	const code = await holdRouterCode(page, () => true);
	await page.reload({ waitUntil: 'commit' });
	await expect.poll(() => page.locator('h1').textContent()).toBe('Receipt 2');
	// The page the visit began on, whose history entry the router never wrote to.
	await page.evaluate(() => history.go(-2));
	await expect.poll(() => heading(page)).toEqual(['/', 'Receipt 2']);
	code.release();
	await expect.poll(() => heading(page)).toEqual(['/', 'Home']);
	expect(errors).toEqual([]);
	await page.close();
});

test('a query-only Back taken in place before the navigation code arrives fetches no page', async () => {
	const { page, errors, fragments } = await open('/jobs');
	const code = await holdRouterCode(page, (asked) => asked > 0);
	await page.reload();
	await clickAndReadNextFrame(page, 'Plumbing');
	await clickAndReadNextFrame(page, 'Electric');
	await expect.poll(() => page.locator('[data-trade]').textContent()).toBe('electric');
	await page.goBack();
	await expect.poll(() => page.locator('[data-trade]').textContent()).toBe('plumbing');
	code.release();
	await page.waitForFunction(
		() =>
			'prefetches' in
			((document as { __marklessFragmentNav?: object }).__marklessFragmentNav ?? {}),
	);
	await page.waitForLoadState('networkidle');
	expect(fragments).toEqual([]);
	expect(errors).toEqual([]);
	await page.close();
});

test('an async value whose @if was closed during a save is asked again when the @if opens, and not before', async () => {
	const { page, errors, later } = await open('/reopened');
	const asked = () => later.filter((path) => path.startsWith('/api/visits')).length;
	const shows = (...lines: string[]) =>
		expect.poll(() => page.locator('main p').allTextContents()).toEqual(lines);
	const flipAll = async () => {
		for (const name of ['toggle', 'late', 'tab', 'panel']) await page.locator(`[data-${name}]`).click();
	};
	await shows('starts 1', 'own 1');
	await flipAll();
	await shows('late 2', 'tab 1', 'panel 1');
	await flipAll();
	await shows('starts 1', 'own 1');
	await page.waitForLoadState('networkidle');

	let before = asked();
	await page.locator('[data-save]').click();
	await shows('starts 2', 'own 2');
	await page.waitForLoadState('networkidle');
	// The save itself, and the two values on screen.
	expect(asked() - before).toBe(3);

	before = asked();
	await flipAll();
	await shows('late 4', 'tab 2', 'panel 2');
	await page.waitForLoadState('networkidle');
	expect(asked() - before).toBe(3);

	await page.locator('[data-save]').click();
	await shows('late 6', 'tab 3', 'panel 3');
	await flipAll();
	await shows('starts 3', 'own 3');
	await page.waitForLoadState('networkidle');

	// With no save in between, opening asks only for the value the component in the @switch keeps.
	before = asked();
	await flipAll();
	await shows('late 6', 'tab 3', 'panel 3');
	await flipAll();
	await shows('starts 3', 'own 3');
	await page.waitForLoadState('networkidle');
	expect(asked() - before).toBe(1);
	expect(errors).toEqual([]);
	await page.close();
});

test.each([
	['count', '1'],
	['chain', 'Old boiler'],
	['state', '1'],
	['row', 'Old boiler/3'],
	['prop', 'OLD BOILER'],
	['prop-computed', 'OLD BOILER'],
])('the first press after a load reads a computed over a loaded value that no markup shows: %s', async (name, value) => {
	const { page } = await open('/unshown');
	const button = page.locator(`[data-read="${name}"]`);
	await button.click();
	await expect.poll(() => button.getAttribute('value')).toBe(value);
	await page.close();
});

test('a computed that throws over a loaded value is reported, and the rest of the page still answers and updates', async () => {
	const { page, errors } = await open('/unshown');
	const read = async (name: string) => {
		await page.locator(`[data-read="${name}"]`).click();
		return page.locator(`[data-read="${name}"]`).getAttribute('value');
	};
	await expect.poll(() => read('throws')).toBe('undefined');
	expect(errors).toEqual([expect.stringContaining("reading 'title'")]);
	await page.locator('[data-from]').click();
	await expect.poll(() => page.locator('[data-read="state"]').textContent()).toBe('Later than 5');
	await expect.poll(() => read('state')).toBe('0');
	await page.close();
});
