import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// Defects real app ports hit, pinned on a production build served by its own Nitro server in Chromium.

vi.setConfig({ testTimeout: 30_000, hookTimeout: 120_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let server: BuiltServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-defects-app-'));
	await cp(resolve(import.meta.dirname, '../fixtures/defects-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await buildFixture({
		root,
	});
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	browser = await launchBrowser(chromium);
});

afterAll(async () => {
	await browser?.close();
	server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

async function open(
	path: string,
	beforeLoad?: (page: Page) => void,
): Promise<{ page: Page; errors: string[] }> {
	const page = await browser!.newPage();
	beforeLoad?.(page);
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	await page.goto(`${server!.origin}${path}`);
	return { page, errors };
}

const text = (page: Page, selector: string) => page.locator(selector).textContent();

test('a handler that calls a callback prop runs the rest of its body', async () => {
	const { page, errors } = await open('/callback-body');
	await page.dispatchEvent('[data-body-trigger]', 'pointerdown', { button: 0 });
	await expect.poll(() => text(page, '[data-body-calls]')).toBe('1');
	await expect.poll(() => text(page, '[data-body-open]')).toBe('open');
	await expect.poll(() => text(page, '[data-body-after]')).toBe('1');
	expect(errors).toEqual([]);
	await page.close();
});

test('a component nested in a component used many times binds handlers to its own instance', async () => {
	const { page, errors } = await open('/rows-menu');
	await page.dispatchEvent('[data-trigger="-2"]', 'pointerdown', { button: 0 });
	await expect.poll(() => text(page, '[data-at]')).toBe('-2');
	await expect.poll(() => text(page, '[data-open]')).toBe('row');
	await expect.poll(() => text(page, '[data-presses="2"]')).toBe('1');
	await expect.poll(() => text(page, '[data-picked]')).toBe('1');
	await expect.poll(() => page.getAttribute('[data-trigger="-2"]', 'aria-expanded')).toBe('true');
	expect(await text(page, '[data-presses="1"]')).toBe('0');
	await page.dispatchEvent('[data-trigger="-3"]', 'pointerdown', { button: 0 });
	await expect.poll(() => text(page, '[data-at]')).toBe('-3');
	await expect.poll(() => text(page, '[data-presses="3"]')).toBe('1');
	await expect.poll(() => text(page, '[data-picked]')).toBe('2');
	expect(errors).toEqual([]);
	await page.close();
});

test('a spread-forwarding trigger nested in a component used many times opens its own row', async () => {
	const { page, errors } = await open('/users-table');
	await page.dispatchEvent('#menu-row-actions-1-trigger', 'pointerdown', { button: 0 });
	await expect.poll(() => text(page, '[data-at]')).toBe('-1');
	await expect.poll(() => text(page, '[data-open]')).toBe('row-actions');
	await expect
		.poll(() => page.getAttribute('#menu-row-actions-1-trigger', 'aria-expanded'))
		.toBe('true');
	expect(await page.getAttribute('#menu-row-actions-0-trigger', 'aria-expanded')).toBe('false');
	await page.dispatchEvent('#menu-row-actions-2-trigger', 'pointerdown', { button: 0 });
	await expect.poll(() => text(page, '[data-at]')).toBe('-2');
	await page.click('[data-select="-2"]');
	await expect.poll(() => text(page, '[data-select="-2"]')).toBe('on');
	expect(errors).toEqual([]);
	await page.close();
});

test('a pending async handler does not hold later clicks', async () => {
	const { page, errors } = await open('/async-handler');
	await page.click('[data-slow]');
	await expect.poll(() => text(page, '[data-slow-state]')).toBe('waiting');
	await page.click('[data-quick]');
	await page.click('[data-quick]');
	// The slow handler stays pending until the page says so, so only a held queue keeps this at 0.
	await expect.poll(() => text(page, '[data-quick-count]')).toBe('2');
	expect(await text(page, '[data-slow-state]')).toBe('waiting');
	await page.evaluate(() => (globalThis as { __finishSlow?: () => void }).__finishSlow?.());
	await expect.poll(() => text(page, '[data-slow-state]')).toBe('done');
	expect(errors).toEqual([]);
	await page.close();
});

test('@for over a computed list from a module function updates in the browser', async () => {
	const { page, errors } = await open('/computed-list');
	await expect.poll(() => page.locator('[data-plain] li').count()).toBe(3);
	await page.fill('[data-needle]', 'a');
	await expect
		.poll(() => page.locator('[data-plain] li').allTextContents())
		.toEqual(['Ada', 'Brian']);
	await expect
		.poll(() => page.locator('[data-components] li').allTextContents())
		.toEqual(['Ada', 'Brian']);
	await page.fill('[data-needle]', 'cl');
	await expect.poll(() => page.locator('[data-plain] li').allTextContents()).toEqual(['Cleo']);
	await expect
		.poll(() => page.locator('[data-components] li').allTextContents())
		.toEqual(['Cleo']);
	expect(errors).toEqual([]);
	await page.close();
});

test('a text hole beside an element keeps the element when it updates', async () => {
	const { page, errors } = await open('/text-beside');
	await page.click('[data-page]');
	await expect.poll(() => text(page, '[data-page]')).toMatch(/2\s*$/);
	expect(await text(page, '[data-page] .sr-only')).toBe('Go to page 2');
	await page.click('[data-page]');
	await expect.poll(() => text(page, '[data-page] .sr-only')).toBe('Go to page 3');
	expect((await text(page, '[data-page]'))?.trim()).toMatch(/^Go to page 3\s*3$/);
	expect(errors).toEqual([]);
	await page.close();
});

test('@for over a prop adds component rows, and row attributes follow their items', async () => {
	const { page, errors } = await open('/list-rows');
	await page.click('[data-add-title]');
	await expect
		.poll(() => page.locator('[data-prop-rows] li').allTextContents())
		.toEqual(['X', 'E1']);
	await page.click('[data-flip]');
	await expect
		.poll(() =>
			page
				.locator('[data-attr-rows] li')
				.evaluateAll((items) => items.map((item) => item.getAttribute('data-on'))),
		)
		.toEqual(['yes', 'yes']);
	await page.click('[data-reverse]');
	await expect
		.poll(() => page.locator('[data-attr-rows] li').allTextContents())
		.toEqual(['b', 'a']);
	expect(errors).toEqual([]);
	await page.close();
});

test('an @for loop variable named error builds and renders', async () => {
	const { page, errors } = await open('/error-loop');
	expect(await page.locator('[data-errors] li').allTextContents()).toEqual([
		'too short',
		'missing digit',
	]);
	await page.click('[data-clear]');
	await expect
		.poll(() => page.locator('[data-errors] li').allTextContents())
		.toEqual(['missing digit']);
	expect(errors).toEqual([]);
	await page.close();
});

test('a plain const string passed to a child that reads it in a handler', async () => {
	const { page, errors } = await open('/const-prop');
	await page.click('[data-say]');
	await expect.poll(() => text(page, '[data-said]')).toBe('hello');
	expect(errors).toEqual([]);
	await page.close();
});

// Rows of a list no press can change load their code when the browser is idle; the button in a row's @if is wired by that code.
test("the first press on a button in a row's @if is answered, when the list is a prop and the browser never idle", async () => {
	const { page, errors } = await open('/row-if-press', (opened) => {
		void opened.addInitScript(() => {
			globalThis.requestIdleCallback = () => 0;
		});
	});
	await page.click('[data-row-press="2"]');
	await expect.poll(() => text(page, '[data-row-pressed]')).toBe('2');
	await page.click('[data-row-press="1"]');
	await expect.poll(() => text(page, '[data-row-pressed]')).toBe('21');
	expect(errors).toEqual([]);
	await page.close();
});

// The inner flip renders its arm afresh, and that render, with the outer @if closed, has no such @if.
test('closing an @if and changing what an @if inside it tests, in one handler, closes it', async () => {
	const { page, errors } = await open('/close-and-reset');
	for (const button of ['save', 'cancel', 'save']) {
		await page.click('[data-reset-open]');
		await page.click('[data-reset-create]');
		await page.click(`[data-reset-${button}]`);
		await expect.poll(() => page.locator('[data-reset-dialog]').count()).toBe(0);
	}
	await page.click('[data-reset-open]');
	await expect.poll(() => page.locator('[data-reset-create]').count()).toBe(1);
	expect(await page.locator('[data-reset-save]').count()).toBe(0);
	expect(errors).toEqual([]);
	await page.close();
});

// A component an @if opens starts afresh each time, and so does what its own @try shows once its value has loaded.
test('what a component shows in its @try starts afresh each time an @if opens it', async () => {
	const { page, errors } = await open('/opened-form');
	for (const from of ['page', 'beside']) {
		const pick = page.locator(`[data-form="${from}"] [data-pick]`);
		for (const _ of [1, 2, 3]) {
			await page.click(`[data-toggle-${from}]`);
			await expect.poll(() => pick.count()).toBe(1);
			expect(await pick.textContent()).toBe('nobody');
			await pick.click();
			await expect.poll(() => pick.textContent()).toBe('Ada');
			await page.click(`[data-toggle-${from}]`);
			await expect.poll(() => pick.count()).toBe(0);
		}
	}
	expect(errors).toEqual([]);
	await page.close();
});

test('an @if closes that holds a @try with an @if on what it loaded', async () => {
	const { page, errors } = await open('/close-with-loaded-if');
	await expect.poll(() => text(page, '[data-loaded-dialog] p')).toBe('Teapot');
	await page.click('[data-loaded-close]');
	await expect.poll(() => page.locator('[data-loaded-dialog]').count()).toBe(0);
	expect(errors).toEqual([]);
	await page.close();
});

test('an async value in its own element beside a state hole in @try survives a click', async () => {
	const { page, errors } = await open('/try-button');
	await page.locator('[data-try-button]').waitFor();
	expect(await text(page, '[data-try-button]')).toBe('Inbox 0');
	await page.click('[data-try-button]');
	await expect.poll(() => text(page, '[data-try-button]')).toBe('Inbox 1');
	expect(errors).toEqual([]);
	await page.close();
});

// A script outside Markless draws links into an element whose own click handler is Markless's
// and redraws them from a document listener, as a soft navigation does.
async function drawForeignLinks(page: Page) {
	await page.evaluate(() => {
		const list = document.querySelector<HTMLElement>('[data-favourites]')!;
		const draw = () => {
			list.innerHTML =
				'<p><a href="#article" data-fav><img alt="" width="20" height="20" data-fav-img></a></p>';
		};
		draw();
		document.addEventListener('click', (event) => {
			if (!(event.target as Element).closest?.('[data-fav]')) return;
			event.preventDefault();
			draw();
		});
	});
}

test('a click on a link a foreign script redraws reaches its container handler, cold and warm', async () => {
	const { page, errors } = await open('/foreign-links');
	await drawForeignLinks(page);
	await page.click('[data-fav-img]');
	await expect.poll(() => text(page, '[data-opened]')).toBe('1');
	await page.click('[data-fav-img]');
	await expect.poll(() => text(page, '[data-opened]')).toBe('2');
	await page.click('[data-like]');
	await expect.poll(() => text(page, '[data-like]')).toBe('1');
	expect(errors).toEqual([]);
	await page.close();
});

// The same redraw from a capture-phase listener runs before Markless sees the press at all.
async function drawForeignLinksRedrawnInCapture(
	page: Page,
	redrawn: '[data-favourites]' | '[data-panel]',
) {
	await page.evaluate((redrawn) => {
		const list = document.querySelector<HTMLElement>('[data-favourites]')!;
		const markup =
			'<p><a href="#article" data-fav><img alt="" width="20" height="20" data-fav-img></a></p>';
		list.innerHTML = markup;
		document.addEventListener(
			'click',
			(event) => {
				if (!(event.target as Element).closest?.('[data-fav]')) return;
				event.preventDefault();
				const element = document.querySelector<HTMLElement>(redrawn)!;
				element.innerHTML = element === list ? markup : element.innerHTML;
			},
			true,
		);
	}, redrawn);
}

for (const [gesture, press] of [
	['a click on the image', (page: Page) => page.click('[data-fav-img]')],
	[
		'Enter on the link',
		async (page: Page) => {
			await page.focus('[data-fav]');
			await page.keyboard.press('Enter');
		},
	],
] as const) {
	test(`${gesture} a capture listener redraws reaches its container handler, cold and warm`, async () => {
		const { page, errors } = await open('/foreign-links-capture');
		await drawForeignLinksRedrawnInCapture(page, '[data-favourites]');
		await press(page);
		await page.waitForTimeout(100);
		expect(errors).toEqual([]);
		await expect.poll(() => text(page, '[data-opened]')).toBe('1');
		await press(page);
		await expect.poll(() => text(page, '[data-opened]')).toBe('2');
		expect(errors).toEqual([]);
		await page.close();
	});

	test(`${gesture} a capture listener redraws with the container's ancestor does not throw`, async () => {
		const { page, errors } = await open('/foreign-links-capture');
		await page.click('[data-like]');
		await expect.poll(() => text(page, '[data-like]')).toBe('1');
		await drawForeignLinksRedrawnInCapture(page, '[data-panel]');
		await press(page);
		await page.waitForTimeout(100);
		expect(errors).toEqual([]);
		await page.click('[data-like]');
		await expect.poll(() => text(page, '[data-like]')).toBe('2');
		expect(errors).toEqual([]);
		await page.close();
	});
}

test('a computed that reads another computed follows both after resume', async () => {
	const { page, errors } = await open('/computed-chain');
	const items = () => page.locator('[data-window] li').allTextContents();
	expect(await items()).toEqual(['1', '2']);
	await page.click('[data-down]');
	await expect.poll(items).toEqual(['2', '3']);
	await page.click('[data-flip]');
	await expect.poll(items).toEqual(['2', '1']);
	expect(errors).toEqual([]);
	await page.close();
});

test('an async value and state joined in one run of text in @try both update, in place', async () => {
	const { page, errors } = await open('/async-join');
	await page.locator('[data-join]').waitFor();
	expect(await text(page, '[data-join]')).toBe('Inbox 0');
	const button = await page.locator('[data-join]').elementHandle();
	await page.click('[data-join]');
	await expect.poll(() => text(page, '[data-join]')).toBe('Inbox 1');
	await page.click('[data-join]');
	await expect.poll(() => text(page, '[data-join]')).toBe('Inbox 2');
	expect(await button!.evaluate((element) => element.isConnected)).toBe(true);
	expect(errors).toEqual([]);
	await page.close();
});

test('a streamed @try joining its async value with state updates text and attribute', async () => {
	const html = await (await fetch(`${server!.origin}/async-join-streamed`)).text();
	expect(html).toContain('data-join-loading');
	expect(html.indexOf('data-join-loading')).toBeLessThan(html.indexOf('data-join-title'));
	const { page, errors } = await open('/async-join-streamed');
	await page.locator('[data-join]').waitFor();
	expect(await text(page, '[data-join]')).toBe('0 in Inbox');
	expect(await page.getAttribute('[data-join-title]', 'title')).toBe('Inbox 0');
	await page.click('[data-join]');
	await expect.poll(() => text(page, '[data-join]')).toBe('1 in Inbox');
	await expect.poll(() => page.getAttribute('[data-join-title]', 'title')).toBe('Inbox 1');
	expect(errors).toEqual([]);
	await page.close();
});

test('a computed forwarded through a second component reaches the inner computed', async () => {
	const { page, errors } = await open('/prop-forwarded');
	await page.click('[data-next]');
	await expect.poll(() => text(page, '[data-direct] p')).toBe('got v1');
	await expect.poll(() => text(page, '[data-outer] p')).toBe('got v1');
	await page.click('[data-next]');
	await expect.poll(() => text(page, '[data-outer] p')).toBe('got v2');
	expect(errors).toEqual([]);
	await page.close();
});

test('a component handing its child a value under its own prop name keeps following its own prop', async () => {
	const { page, errors } = await open('/prop-name');
	await page.click('[data-toggle]');
	await expect.poll(() => text(page, '[data-dock]')).toBe('BOTTOM');
	await expect.poll(() => page.getAttribute('[data-details]', 'class')).toBe('row');
	await expect.poll(() => text(page, '[data-badge]')).toBe('badge BOTTOM');
	await expect.poll(() => page.getAttribute('[data-gauge]', 'title')).toBe('left:4');
	expect(errors).toEqual([]);
	await page.close();
});

test('a prop joined into a string beside a handed-on callback follows its own component', async () => {
	const { page, errors } = await open('/joined-prop-callback');
	await page.click('[data-rename]');
	await expect.poll(() => text(page, '[data-choice]')).toBe('pear-c');
	expect(await text(page, '[data-joined-tag]')).toBe('pear-label');
	await page.click('[data-choice]');
	await expect.poll(() => text(page, '[data-picked]')).toBe('pear-c;');
	expect(errors).toEqual([]);
	await page.close();
});

test('nested @for rows in a component imported from a deeper folder fill both levels', async () => {
	const { page, errors } = await open('/nested-forwarded');
	await page.click('[data-fill]');
	await expect
		.poll(() =>
			page
				.locator('[data-field]')
				.evaluateAll((rows) => rows.map((row) => row.getAttribute('data-field'))),
		)
		.toEqual(['b', 'c']);
	await expect
		.poll(() => page.locator('[data-item]').allTextContents())
		.toEqual(['b1', 'b2', 'c1']);
	expect(errors).toEqual([]);
	await page.close();
});

test('a callback a row passes its child reads that row, served and added', async () => {
	const { page, errors } = await open('/row-callbacks');
	await page.click('[data-sort-text="Time"]');
	await expect.poll(() => text(page, '[data-sort]')).toBe('time');
	await page.click('[data-sort-cell="Channel"]');
	await expect.poll(() => text(page, '[data-sort]')).toBe('channel');
	await page.click('[data-pick-cell="beta"]');
	await expect.poll(() => text(page, '[data-picked]')).toBe('2');
	await page.click('[data-shared-cell="Time"]');
	await expect.poll(() => text(page, '[data-shared-sort]')).toBe('sorted by clicked');
	await page.click('[data-local-cell="gamma"]');
	await expect.poll(() => text(page, '[data-shared-picked]')).toBe('1');
	await page.click('[data-reverse]');
	await page.click('[data-sort-text="Serial"]');
	await expect.poll(() => text(page, '[data-sort]')).toBe('serial');
	await page.click('[data-add-col]');
	await page.click('[data-sort-text="Args"]');
	await expect.poll(() => text(page, '[data-sort]')).toBe('args');
	expect(errors).toEqual([]);
	await page.close();
});

test('a callback handed on into an @if arm the browser renders is called', async () => {
	const { page, errors } = await open('/callback-in-arm');
	for (const [name, logged] of [
		['one', 'one arm;'],
		['deep', 'panel arm;'],
		['b', 'row b arm;'],
	]) {
		const before = await text(page, '[data-picked]');
		await page.click(`[data-arm="${name}"] [data-open]`);
		await page.click(`[data-arm="${name}"] [data-choice]`);
		await expect.poll(() => text(page, '[data-picked]')).toBe(before + logged!);
	}
	expect(errors).toEqual([]);
	await page.close();
});

test('a same-module child given a state prop writes it into page-scope shared state', async () => {
	const { page, errors } = await open('/child-writes');
	await page.click('[data-count-button]');
	await expect.poll(() => text(page, '[data-shared-picked]')).toBe('1');
	await page.click('[data-label-button]');
	await expect.poll(() => text(page, '[data-shared-sort]')).toBe('tagged');
	expect(errors).toEqual([]);
	await page.close();
});

test('a child rendered per row reads its row prop in a handler, served and added', async () => {
	const { page, errors } = await open('/row-props');
	await page.click('[data-header-text="time"]');
	await expect.poll(() => text(page, '[data-sort]')).toBe('time');
	await page.click('[data-shared-header="channel"]');
	await expect.poll(() => text(page, '[data-shared-sort]')).toBe('sorted by channel');
	await page.click('[data-cell="b"]');
	await expect.poll(() => text(page, '[data-picked]')).toBe('2');
	await page.click('[data-bound-header="serial"]');
	await expect.poll(() => text(page, '[data-sort]')).toBe('bound serial');
	await page.click('[data-local-cell="c"]');
	await expect.poll(() => text(page, '[data-shared-picked]')).toBe('3');
	await page.click('[data-add-item]');
	await page.click('[data-cell="d"]');
	await expect.poll(() => text(page, '[data-picked]')).toBe('4');
	await page.click('[data-local-cell="d"]');
	await expect.poll(() => text(page, '[data-shared-picked]')).toBe('4');
	expect(errors).toEqual([]);
	await page.close();
});

test('a keyed list after another list in the same parent follows its collection', async () => {
	const { page, errors } = await open('/sibling-lists');
	await page.click('[data-fill]');
	const rows = (selector: string) =>
		page.locator(selector).evaluateAll((items) => items.map((item) => item.textContent));
	await expect.poll(() => rows('[data-local-row]')).toEqual(['robj', 'sval']);
	await expect.poll(() => rows('[data-inline-row]')).toEqual(['robj', 'sval']);
	await expect.poll(() => rows('[data-tag]')).toEqual(['r', 's']);
	await expect.poll(() => rows('[data-imported-row]')).toEqual(['robj', 'sval']);
	expect(errors).toEqual([]);
	await page.close();
});

test("a callback handed on into the rows of a file's second component is called, served and added", async () => {
	const { page, errors } = await open('/callback-in-own-rows');
	await page.click('[data-choice="b"]');
	await expect.poll(() => text(page, '[data-picked]')).toBe('b;');
	await page.click('[data-add]');
	await page.click('[data-choice="c"]');
	await expect.poll(() => text(page, '[data-picked]')).toBe('b;c;');
	expect(errors).toEqual([]);
	await page.close();
});

test('an @if arm holding imported components with constant props flips between them', async () => {
	const { page, errors } = await open('/theme-icon');
	const icon = (name: string) => page.getAttribute('[data-theme] svg', name);
	expect(await icon('data-icon')).toBe('sun');
	await page.click('[data-theme]');
	await expect.poll(() => icon('data-icon')).toBe('moon');
	expect(await icon('width')).toBe('15');
	await page.click('[data-theme]');
	await expect.poll(() => icon('data-icon')).toBe('sun');
	expect(await icon('height')).toBe('13');
	expect(errors).toEqual([]);
	await page.close();
});

test.each(['inline', 'computed', 'state', 'same-module'])(
	'a child keyed list driven by a changing prop adds rows (%s)',
	async (variant) => {
		const { page, errors } = await open(`/grow/${variant}`);
		const names = () => page.locator('main li').allTextContents();
		expect(await names()).toEqual(['Ada', 'Brian']);
		await page.click('[data-more]');
		await expect.poll(names).toEqual(['Ada', 'Brian', 'Cleo']);
		await page.click('[data-more]');
		await expect.poll(names).toEqual(['Ada', 'Brian', 'Cleo', 'Dora']);
		expect(errors).toEqual([]);
		await page.close();
	},
);

test('an imported keyed list fed a filtered computed inserts rows between server-rendered ones', async () => {
	const { page, errors } = await open('/grow/alternate');
	const labels = () => page.locator('[data-strip] p').allTextContents();
	expect(await labels()).toEqual(['seven', 'nine']);
	await page.click('[data-lower]');
	await expect.poll(labels).toEqual(['seven', 'three', 'nine']);
	await page.click('[data-lower]');
	await expect.poll(labels).toEqual(['seven', 'three', 'nine', 'one']);
	expect(errors).toEqual([]);
	await page.close();
});

test('a page file with a space in its name answers at its percent-encoded path', async () => {
	const response = await fetch(`${server!.origin}/a%20b`);
	expect(response.status).toBe(200);
	expect(await response.text()).toContain('data-spaced');
	const { page, errors } = await open('/spaced-link');
	await page.evaluate(() => ((globalThis as { __stayed?: boolean }).__stayed = true));
	await page.click('[data-to-spaced]');
	await page.waitForSelector('[data-spaced]');
	expect(new URL(page.url()).pathname).toBe('/a%20b');
	expect(await page.evaluate(() => (globalThis as { __stayed?: boolean }).__stayed)).toBe(true);
	expect(errors).toEqual([]);
	await page.close();
});

test('a page file with an apostrophe in its name builds, serves and resumes', async () => {
	const { page, errors } = await open("/o'k");
	expect(await text(page, '[data-apostrophe]')).toBe('0');
	await page.click('[data-apostrophe]');
	await expect.poll(() => text(page, '[data-apostrophe]')).toBe('1');
	expect(errors).toEqual([]);
	await page.close();
});

test('xlink: and xml: attributes survive server rendering and client updates', async () => {
	const html = await (await fetch(`${server!.origin}/xlink`)).text();
	expect(html).toMatch(/<use[^>]*\sxlink:href="#dot"/);
	expect(html).toMatch(/<svg[^>]*\sxmlns:xlink="http:\/\/www\.w3\.org\/1999\/xlink"/);
	expect(html).toMatch(/<text[^>]*\sxml:space="preserve"/);
	expect(html).toMatch(/<use data-camel="" xlink:href="#dot" stroke-width="4"/);
	const { page, errors } = await open('/xlink');
	const xlinkHref = (selector: string) =>
		page.evaluate(
			(selector) =>
				document
					.querySelector(selector)
					?.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ?? null,
			selector,
		);
	expect(await xlinkHref('[data-use]')).toBe('#dot');
	expect(await xlinkHref('[data-camel]')).toBe('#dot');
	expect(await xlinkHref('[data-moving]')).toBe('#dot');
	await page.click('[data-retarget]');
	await expect.poll(() => xlinkHref('[data-moving]')).toBe('#ring');
	expect(
		await page.evaluate(() =>
			[...document.querySelector('[data-moving]')!.attributes].map((attribute) => [
				attribute.name,
				attribute.namespaceURI,
			]),
		),
	).toContainEqual(['xlink:href', 'http://www.w3.org/1999/xlink']);
	await page.click('[data-show]');
	await expect.poll(() => xlinkHref('[data-arm]')).toBe('#ring');
	expect(errors).toEqual([]);
	await page.close();
});

test('a page whose body is only text renders it', async () => {
	const response = await fetch(`${server!.origin}/only-text`);
	expect(response.status).toBe(200);
	expect(await response.text()).toContain('only text');
});

test('a long page navigated to in place paints whole in one frame, then resumes', async () => {
	const { page, errors } = await open('/long-link');
	await page.evaluate(() => {
		const host = globalThis as {
			__framesSeen?: number[][];
			__insertBatches?: number;
			__stayed?: boolean;
		};
		const seen: number[][] = [];
		host.__framesSeen = seen;
		host.__insertBatches = 0;
		new MutationObserver((records) => {
			if (
				records.some((record) =>
					[...record.addedNodes].some(
						(node) =>
							node.nodeType === 1 &&
							((node as Element).matches('[data-long-section]') ||
								(node as Element).querySelector('[data-long-section]')),
					),
				)
			)
				host.__insertBatches!++;
		}).observe(document, { childList: true, subtree: true });
		const tick = () => {
			seen.push([
				document.querySelectorAll('[data-to-long]').length,
				document.querySelectorAll('[data-long-section]').length,
			]);
			requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
		host.__stayed = true;
	});
	await page.click('[data-to-long]');
	await page.waitForSelector('[data-long-tap]');
	await page.click('[data-long-tap]');
	await expect.poll(() => text(page, '[data-long-tap]')).toBe('1');
	const { seen, batches } = await page.evaluate(() => {
		const host = globalThis as { __framesSeen?: number[][]; __insertBatches?: number };
		return { seen: host.__framesSeen!, batches: host.__insertBatches! };
	});
	// Every frame shows the leaving page or the whole next one, never a part of it.
	expect(
		seen.filter(
			([link, sections]) =>
				!(link === 1 && sections === 0) && !(link === 0 && sections === 300),
		),
	).toEqual([]);
	expect(seen.at(-1)).toEqual([0, 300]);
	expect(batches).toBe(1);
	expect(await page.evaluate(() => (globalThis as { __stayed?: boolean }).__stayed)).toBe(true);
	expect(errors).toEqual([]);
	await page.close();
});

// The first poll waits for the onVisible wake, which loads the resume module; a busy machine takes longer than a click.
const wake = { timeout: 10_000 };

test('an element a script moved within its container keeps its bindings after onVisible wakes it', async () => {
	const { page, errors } = await open('/moved-visible');
	await page.evaluate(() => {
		const list = document.querySelector('[data-list]')!;
		list.insertBefore(document.querySelector('[data-watched]')!, list.firstChild);
	});
	await expect.poll(() => text(page, '[data-seen]'), wake).toBe('1');
	await page.click('[data-more]');
	await expect.poll(() => text(page, '[data-count-text]')).toBe('1');
	expect(await page.getAttribute('[data-watched]', 'data-count')).toBe('1');
	expect(await text(page, '[data-first]')).toBe('first');
	expect(errors).toEqual([]);
	await page.close();
});

test.each([
	['moved first', 'first', false],
	['moved last', 'last', false],
	['moved first, a node added', 'first', true],
	['moved last, a node added', 'last', true],
])('a bound element a script moved keeps its bindings after onVisible (%s)', async (_name, where, added) => {
	const { page, errors } = await open('/moved-visible-only');
	await page.evaluate(
		([where, added]) => {
			const list = document.querySelector('[data-list]')!;
			const watched = document.querySelector('[data-watched]')!;
			if (where === 'first') list.insertBefore(watched, list.firstChild);
			else list.append(watched);
			if (added) list.insertBefore(document.createElement('span'), list.firstChild);
			watched.scrollIntoView();
		},
		[where, added] as const,
	);
	await expect.poll(() => text(page, '[data-seen]'), wake).toBe('2');
	await expect.poll(() => text(page, '[data-above]')).toBe('20');
	expect(await page.getAttribute('[data-watched]', 'data-seen-attr')).toBe('2');
	expect(errors).toEqual([]);
	await page.close();
});

test('a dialog part a handler moved to the end of its container keeps its bindings once onVisible fires on it', async () => {
	const { page, errors } = await open('/dialog-move');
	await page.click('[data-open]');
	await expect.poll(() => text(page, '[data-shown]'), wake).toBe('1');
	await expect.poll(() => page.getAttribute('[data-content]', 'data-state')).toBe('open');
	expect(await text(page, '[data-after]')).toBe('after open');
	await page.click('[data-close]');
	await expect.poll(() => page.getAttribute('[data-content]', 'data-state')).toBe('closed');
	await expect.poll(() => text(page, '[data-after]')).toBe('after closed');
	await page.click('[data-open]');
	await expect.poll(() => page.getAttribute('[data-content]', 'data-state')).toBe('open');
	expect(errors).toEqual([]);
	await page.close();
});

test.each([['before the page wakes', false], ['after the page woke', true]])(
	'a part a library portals to the end of its container keeps its handlers and bindings, and so do its old siblings (%s)',
	async (_name, wakeFirst) => {
		const { page, errors } = await open('/portal-move');
		if (wakeFirst) {
			await page.click('[data-toggle]');
			await expect.poll(() => text(page, '[data-toggle]'), wake).toBe('on');
			await page.click('[data-toggle]');
			await expect.poll(() => text(page, '[data-toggle]')).toBe('off');
		}
		await page.evaluate(() => {
			const dialog = document.querySelector<HTMLElement>('[data-dialog]')!;
			const host = dialog.closest('[data-async-container]')!;
			let end: ChildNode | null = null;
			for (let node = host.lastChild; node; node = node.previousSibling)
				if (node.nodeType === Node.COMMENT_NODE && (node as Comment).data === 'markless:page-end') {
					end = node;
					break;
				}
			const guard = document.createElement('span');
			guard.setAttribute('data-focus-guard', '');
			host.insertBefore(guard, host.firstChild);
			host.insertBefore(dialog, end);
		});
		await page.click('[data-dialog-press]');
		await expect.poll(() => text(page, '[data-dialog-press]'), wake).toBe('1');
		expect(await text(page, '[data-before]')).toBe('1');
		await page.click('[data-after-press]');
		await expect.poll(() => text(page, '[data-after-press]')).toBe('1');
		await page.click('[data-toggle]');
		await expect.poll(() => page.getAttribute('[data-dialog]', 'data-state')).toBe('open');
		expect(await text(page, '[data-title]')).toBe('Open dialog');
		await page.click('[data-dialog-press]');
		await expect.poll(() => text(page, '[data-before]')).toBe('2');
		expect(await page.evaluate(() => document.querySelector('[data-dialog]')!.parentElement === document.body)).toBe(true);
		expect(errors).toEqual([]);
		await page.close();
	},
);

test.each([
	['/hash-target', '[data-section]', '[data-plain]', ''],
	['/hash-target#second', '[data-plain]', '[data-section]', '#second'],
])('a navigation lands on the clicked link (%s), not the one whose prefetch it reused', async (_name, prefetched, clicked, hash) => {
	const fragments: string[] = [];
	// The idle tier can fetch a visible link right after load, so the count starts before the page does.
	const { page, errors } = await open('/hash-links', (page) =>
		page.on('request', (request) => {
			if (new URL(request.url()).pathname === '/_markless/fragment/hash-target') fragments.push(request.url());
		}),
	);
	await page.evaluate(() => ((globalThis as { __stayed?: boolean }).__stayed = true));
	await page.focus(prefetched);
	await expect.poll(() => fragments.length, wake).toBe(1);
	await page.click(clicked);
	await page.waitForSelector('[data-hash-target]');
	const url = new URL(page.url());
	expect(url.pathname + url.hash).toBe(`/hash-target${hash}`);
	expect(await page.evaluate(() => (globalThis as { __stayed?: boolean }).__stayed)).toBe(true);
	expect(fragments).toHaveLength(1);
	if (hash) await expect.poll(() => page.evaluate(() => scrollY > 0)).toBe(true);
	expect(errors).toEqual([]);
	await page.close();
});

test.each([
	['an input of the leaving page', false],
	['an input a page script added after the page', true],
])('following a link while %s has focus logs no unmatched dispatch', async (_name, foreign) => {
	const { page, errors } = await open('/search-nav');
	const logged: string[] = [];
	page.on('console', (message) => logged.push(message.text()));
	await page.fill('[data-search]', 'abc');
	await expect.poll(() => text(page, '[data-to-target]'), wake).toBe('abc');
	if (foreign)
		await page.evaluate(() => {
			const box = document.createElement('input');
			box.setAttribute('data-foreign-search', '');
			document.querySelector('[data-async-container]')!.append(box);
		});
	await page.focus(foreign ? '[data-foreign-search]' : '[data-search]');
	await page.waitForTimeout(300);
	logged.length = 0;
	await page.evaluate(() => (document.querySelector('[data-to-target]') as HTMLElement).click());
	await page.waitForSelector('[data-hash-target]');
	await page.waitForTimeout(500);
	expect(new URL(page.url()).pathname).toBe('/hash-target');
	expect(logged.filter((line) => line.includes('MARKLESS_'))).toEqual([]);
	expect(errors).toEqual([]);
	await page.close();
});

test.each([
	['/streamed-sections', 2],
	['/streamed-sections-between', 3],
	['/streamed-sections-pending', 2],
])('a composed @if in an earlier streamed boundary leaves later boundaries resumable (%s)', async (path, rows) => {
	const { page, errors } = await open(path);
	await expect.poll(() => page.locator('[data-toggle]').count()).toBe(rows);
	await page.waitForLoadState('load');
	for (let index = rows - 1; index >= 0; index--) {
		await page.locator('[data-toggle]').nth(index).click();
		await expect.poll(() => page.locator('[data-toggle]').nth(index).textContent()).toBe('[+]');
		expect(await page.locator('[data-toggled]').nth(index).getAttribute('hidden')).toBe('');
	}
	expect(errors).toEqual([]);
	await page.close();
});

test.each([
	['/prop-seeded-recipe', '[data-seeded]', ['v1 /prop-seeded-recipe']],
	['/prop-row-reads', 'li', ['one v1', 'two']],
	['/prop-param/plum', '[data-tag]', ['red plum!', 'blue']],
])('a boundary the browser settles again reads the page props (%s)', async (path, selector, shown) => {
	const { page, errors } = await open(path);
	await page.waitForLoadState('load');
	await page.click('[data-bump]');
	await expect.poll(() => page.locator(selector).allTextContents()).toEqual(shown);
	if (path === '/prop-row-reads')
		expect(await page.locator('li').evaluateAll((rows) => rows.map((row) => row.className))).toEqual(['here', 'here']);
	if (path === '/prop-param/plum')
		expect(await page.locator('[data-tag]').evaluateAll((rows) => rows.map((row) => row.title))).toEqual(['ripe', 'ripe']);
	expect(errors).toEqual([]);
	await page.close();
});

test('a behaviour and the text it updates read their component props', async () => {
	const { page, errors } = await open('/attach-props');
	await expect.poll(() => text(page, '[data-label-probe]')).toBe('apples 3');
	await expect.poll(() => text(page, '[data-region-probe]')).toBe('attach read id /attach-props');
	await page.click('[data-region-click]');
	await expect.poll(() => text(page, '[data-region-click]')).toBe('click read plum');
	expect(errors).toEqual([]);
	await page.close();
});

test('an attach and an onVisible call the callbacks their component was handed', async () => {
	const { page, errors } = await open('/attach-callback');
	await expect.poll(() => text(page, '[data-picked]')).toBe('shown;');
	const ping = async (id: string, logged: string) => {
		const before = await text(page, '[data-picked]');
		// The behaviour starts on its own after load, so the ping repeats until it is heard.
		await expect
			.poll(async () => {
				if ((await text(page, '[data-picked]')) === before) await page.dispatchEvent(`[data-ping="${id}"]`, 'ping');
				return text(page, '[data-picked]');
			}, { interval: 250 })
			.toBe(before + logged);
	};
	await ping('one', 'direct one;');
	await ping('panel', 'panel;');
	await ping('listen', 'ping;');
	await ping('row-a', 'a row-a;');
	await page.click('[data-rename]');
	await page.click('[data-add]');
	await ping('two', 'direct two;');
	await ping('row-b', 'b row-b;');
	await ping('own-b', 'own b;');
	expect(errors).toEqual([]);
	await page.close();
});
