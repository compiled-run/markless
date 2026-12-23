import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// `pages/library.tsrx` hands an imported list a module constant, which forwards it one
// component deeper, and hands the same list state that changes. The fixed instance serves
// its rows as HTML only; the live one keeps its collection; the buttons inside both still work.

vi.setConfig({ testTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let server: BuiltServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-static-prop-rows-'));
	await cp(resolve(import.meta.dirname, '../fixtures/static-prop-rows-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await buildFixture({ root });
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	browser = await launchBrowser(chromium);
}, 240_000);

afterAll(async () => {
	await browser?.close();
	server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

const script = (html: string, type: string) =>
	new RegExp(`<script type="markless/${type}"[^>]*>([\\s\\S]*?)</script>`).exec(html)?.[1] ?? '';

async function rowsStillAnswer(tab: Page): Promise<void> {
	await tab.click('[data-tally="b-2"]');
	await tab.click('[data-tally="b-2"]');
	await expect.poll(() => tab.textContent('[data-tally="b-2"] [data-taps]')).toBe('2');
	expect(await tab.textContent('[data-tally="b-1"] [data-taps]')).toBe('0');
	await tab.click('[data-arrive]');
	await expect.poll(() => tab.locator('[data-tally^="n-"]').count()).toBe(2);
	await tab.click('[data-tally="n-2"]');
	await expect.poll(() => tab.textContent('[data-tally="n-2"] [data-taps]')).toBe('1');
}

test('the fixed list serves its rows once, as HTML, and the live list keeps its collection', async () => {
	const html = await (await fetch(`${server!.origin}/library`)).text();
	expect(html).toContain('fixed-blurb-one');
	const state = script(html, 'state');
	expect(state).not.toContain('fixed-blurb-one');
	expect(state).not.toContain('fixed-blurb-two');
	expect(state).toContain('live-blurb-one');
});

test('a handler, a callback prop and an attach that destructure their parameter get their argument', async () => {
	const tab = await browser!.newPage();
	const errors: string[] = [];
	tab.on('pageerror', (error) => errors.push(String(error)));
	await tab.goto(`${server!.origin}/pressed`);
	const said = () => tab.textContent('[data-said]');
	for (const [press, expected] of [
		['field', 'field field'],
		['nested', 'click nested'],
		['default', 'was click nested'],
		['rest', '1 click'],
		['named', 'named named'],
		['callback', 'atlas 4'],
	] as const) {
		await tab.click(`[data-press="${press}"]`);
		await expect.poll(said).toBe(expected);
	}
	await expect.poll(() => tab.textContent('[data-attached]')).toBe('spot');
	expect(errors).toEqual([]);
	await tab.close();
});

test("text beside a row's component follows the item and the page, and the component keeps its state", async () => {
	const tab = await browser!.newPage();
	const errors: string[] = [];
	tab.on('pageerror', (error) => errors.push(String(error)));
	await tab.goto(`${server!.origin}/beside`);
	const rows = (list: string) =>
		tab.locator(`[data-${list}] > li`).evaluateAll((items) =>
			items.map((item) =>
				[...item.childNodes]
					.map((node) => (node.nodeName === 'BUTTON' ? '|' : (node.textContent ?? '')))
					.join('')
					.trim(),
			),
		);
	const taps = (list: string) => tab.locator(`[data-${list}] [data-taps]`).allTextContents();
	await tab.click('[data-before] [data-tally="b-1"]');
	await tab.click('[data-after] [data-tally="b-1"]');
	await expect.poll(() => taps('after')).toEqual(['1', '0']);
	for (const mark of ['!', '!!']) {
		await tab.click('[data-rename]');
		await tab.click('[data-sell]');
		await expect.poll(() => rows('before')).toEqual([`First${mark} by |`, `Second${mark} by |`]);
		await expect.poll(() => rows('after')).toEqual([
			`| First${mark}: ${mark.length} sold`,
			`| Second${mark}: ${mark.length} sold`,
		]);
		await expect.poll(() => rows('around')).toEqual([
			`|First${mark} ${mark.length} sold`,
			`|Second${mark} ${mark.length} sold`,
		]);
	}
	await tab.click('[data-add]');
	await tab.click('[data-note]');
	await expect.poll(() => rows('around')).toEqual([
		'new|newFirst!! 2 sold',
		'new|newSecond!! 2 sold',
		'new|newThird 2 sold',
	]);
	await tab.click('[data-note]');
	await tab.click('[data-rename]');
	await expect.poll(() => rows('around')).toEqual(['|First!!! 2 sold', '|Second!!! 2 sold', '|Third! 2 sold']);
	await expect.poll(() => rows('before')).toEqual(['First!!! by |', 'Second!!! by |', 'Third! by |']);
	expect(errors).toEqual([]);
	await tab.close();
});

test('buttons inside the fixed rows work after resume', async () => {
	const tab = await browser!.newPage();
	const errors: string[] = [];
	tab.on('pageerror', (error) => errors.push(String(error)));
	await tab.goto(`${server!.origin}/library`);
	await rowsStillAnswer(tab);
	expect(errors).toEqual([]);
	await tab.close();
});

test('an import under an alias renders itself beside a component of the page with the same name', async () => {
	const tab = await browser!.newPage();
	const errors: string[] = [];
	tab.on('pageerror', (error) => errors.push(String(error)));
	await tab.goto(`${server!.origin}/aliased`);
	const imported = tab.locator('[data-imported]');
	await tab.click('[data-add]');
	await expect.poll(() => imported.locator('li').allTextContents()).toEqual(['x1 0', 'x2 0']);
	await imported.locator('li button').last().click();
	await expect.poll(() => imported.locator('li').allTextContents()).toEqual(['x1 0', 'x2 1']);
	for (const own of [0, 1, 0]) {
		await tab.click('[data-flip]');
		await expect.poll(() => tab.locator('[data-own]').count()).toBe(own);
		await expect.poll(() => imported.count()).toBe(2 - own);
	}
	await imported.last().locator('[data-add]').click();
	await expect.poll(() => imported.last().locator('li').allTextContents()).toEqual(['x1 0', 'x2 0']);
	expect(errors).toEqual([]);
	await tab.close();
});

test('an @if a row opened with its own state follows the new item of its row', async () => {
	const tab = await browser!.newPage();
	const errors: string[] = [];
	tab.on('pageerror', (error) => errors.push(String(error)));
	await tab.goto(`${server!.origin}/opened`);
	const rows = (list: string) => tab.locator(`[data-${list}] > li`).allTextContents();
	const openLast = async () => {
		for (const list of ['entries', 'details']) await tab.locator(`[data-${list}] button`).last().click();
	};
	await openLast();
	await expect.poll(() => rows('entries')).toEqual(['toggleAnn']);
	await expect.poll(() => rows('details')).toEqual(['toggleAnn']);
	for (const name of ['Ann!', 'Ann!!']) {
		await tab.click('[data-rename]');
		await expect.poll(() => rows('entries')).toEqual([`toggle${name}`]);
		await expect.poll(() => rows('details')).toEqual([`toggle${name}`]);
	}
	await tab.click('[data-append]');
	await openLast();
	await tab.click('[data-rename]');
	await expect.poll(() => rows('entries')).toEqual(['toggleAnn!!!', 'toggleBob!']);
	await expect.poll(() => rows('details')).toEqual(['togglelong', 'toggleBob!']);
	expect(errors).toEqual([]);
	await tab.close();
});

test("a row's component keeps its elements, typed text and state when the item changes under the same key", async () => {
	const tab = await browser!.newPage();
	const errors: string[] = [];
	tab.on('pageerror', (error) => errors.push(String(error)));
	await tab.goto(`${server!.origin}/kept`);
	const last = (list: string, part: string) => tab.locator(`[data-list="${list}"] > li`).last().locator(part);
	const LINES = ['plain', 'arm', 'loaded'];
	const use = async () => {
		for (const list of [...LINES, 'wrapped']) {
			await last(list, 'input').fill(`typed in ${list}`);
			await last(list, '[data-tap]').click();
		}
		for (const list of LINES) await last(list, '[data-open]').click();
		await last('verdict', '[data-tap]').click();
		await last('wrapped', 'input').focus();
	};
	const kept = async (name: string, tags: string[]) => {
		for (const list of LINES) {
			await expect.poll(() => last(list, 'p').textContent(), { message: list }).toBe(`${name} is ${name.toUpperCase()}`);
			expect(await last(list, 'p').getAttribute('title')).toBe(name);
			await expect.poll(() => last(list, 'i').allTextContents(), { message: list }).toEqual(tags);
			await expect.poll(() => last(list, 'b').allTextContents(), { message: list }).toEqual([name]);
			await last(list, '[data-say]').click();
			await expect.poll(() => last(list, '[data-say]').getAttribute('value')).toBe(`${name}/${name.toUpperCase()}`);
			expect(await tab.locator(`[data-list="${list}"] > li`).last().getAttribute('class')).toBe(name.length > 4 ? 'long' : 'short');
		}
		await expect.poll(() => last('wrapped', 'span').textContent()).toBe(name);
		expect(await last('wrapped', 'label').getAttribute('title')).toBe(name);
		for (const list of [...LINES, 'wrapped']) {
			expect(await last(list, 'input').inputValue()).toBe(`typed in ${list}`);
			expect(await last(list, '[data-tap]').textContent()).toBe('1');
		}
		// An @if the item alone decides is drawn again with its row.
		await expect.poll(() => last('verdict', 'b').textContent()).toBe(`${name.length > 4 ? 'long' : 'short'} ${name}`);
	};
	await use();
	await tab.locator('[data-rename]').evaluate((button: HTMLElement) => button.click());
	await kept('Ann!', ['a', 'Ann']);
	await tab.locator('[data-rename]').evaluate((button: HTMLElement) => button.click());
	await kept('Ann!!', ['a', 'Ann', 'Ann!']);
	await tab.click('[data-append]');
	await expect.poll(() => last('wrapped', 'span').textContent()).toBe('Bob');
	await use();
	await tab.locator('[data-rename]').evaluate((button: HTMLElement) => button.click());
	await kept('Bob!', ['Bob']);
	expect(errors).toEqual([]);
	await tab.close();
});

test('buttons inside the fixed rows work after a client navigation to the page', async () => {
	const tab = await browser!.newPage();
	const errors: string[] = [];
	tab.on('pageerror', (error) => errors.push(String(error)));
	await tab.goto(`${server!.origin}/`);
	await tab.click('[data-nav="library"]');
	await tab.waitForSelector('[data-page="library"]');
	expect(await tab.evaluate(() => location.pathname)).toBe('/library');
	await rowsStillAnswer(tab);
	expect(errors).toEqual([]);
	await tab.close();
});

test('a fixed list inside an @if that starts closed shows its rows each time the @if opens', async () => {
	const tab = await browser!.newPage();
	const errors: string[] = [];
	tab.on('pageerror', (error) => errors.push(String(error)));
	await tab.goto(`${server!.origin}/closed-menu`);
	const rows = tab.locator('li');
	expect(await rows.count()).toBe(0);
	for (let opening = 0; opening < 2; opening++) {
		await tab.click('[data-menu]');
		await expect.poll(() => rows.allTextContents()).toEqual(['cut', 'copy', 'paste']);
		await tab.click('[data-menu]');
		await expect.poll(() => rows.count()).toBe(0);
	}
	expect(errors).toEqual([]);
	await tab.close();
});

test('text around a value in a row that wraps a component follows the page and the item in every row', async () => {
	const tab = await browser!.newPage();
	const errors: string[] = [];
	tab.on('pageerror', (error) => errors.push(String(error)));
	await tab.goto(`${server!.origin}/counted`);
	const sold = () => tab.locator('[data-sold]').allTextContents();
	const lines = async () =>
		(await tab.locator('[data-line]').allTextContents()).map((line) => line.replace(/\s+/g, ''));
	await tab.click('[data-tally="c-1"]');
	await tab.click('[data-sell]');
	await expect.poll(sold).toEqual(['1 so far', '1 so far']);
	await expect.poll(lines).toEqual(['First:few&1', 'Second:few&1']);
	await tab.click('[data-add]');
	await expect.poll(sold).toEqual(['1 so far', '1 so far', '1 so far']);
	expect(await tab.textContent('[data-tally="c-1"] [data-taps]')).toBe('1');
	await tab.click('[data-sell]');
	await tab.click('[data-rename]');
	await expect.poll(sold).toEqual(['2 so far', '2 so far', '2 so far']);
	await expect.poll(lines).toEqual(['First!:many&2', 'Second!:many&2', 'Third!:many&2']);
	expect(errors).toEqual([]);
	await tab.close();
});

// Every button writes, then reads a computed over what it wrote, and keeps the answer in its value.
const READ_AFTER_WRITE: Readonly<Record<string, readonly [string, string]>> = {
	object: ['12', '18'],
	array: ['5', '9'],
	called: ['4', '6'],
	await: ['4', '6'],
	timer: ['8', '10'],
	loop: ['2,4,6', '8,10,12'],
	shown: ['4', '6'],
	local: ['4', '6'],
	chain: ['9', '11'],
	list: ['12', '14'],
	prop: ['4', '6'],
	'own-prop': ['12', '18'],
	'own-over-prop': ['80', '100'],
	loaded: ['2', '2'],
	before: ['2', '6'],
	shared: ['4', '6'],
	'shared-method': ['8', '10'],
	'row-x': ['x4', 'x6'],
	'row-z': ['z4', 'z6'],
};

test('a handler that writes state and then reads a computed over it reads the new value', async () => {
	const tab = await browser!.newPage();
	const errors: string[] = [];
	tab.on('pageerror', (error) => errors.push(String(error)));
	await tab.goto(`${server!.origin}/derived`);
	await tab.click('[data-more]');
	for (const [name, answers] of Object.entries(READ_AFTER_WRITE)) {
		const button = tab.locator(`[data-read="${name}"]`);
		for (const answer of answers) {
			await button.evaluate((element) => element.removeAttribute('value'));
			await button.click();
			await expect.poll(() => button.getAttribute('value'), { message: name }).toBe(answer);
		}
	}
	expect(await tab.textContent('[data-shown]')).toBe('6');
	expect(errors).toEqual([]);
	await tab.close();
});

test('a shared computed over a loaded value is served, and follows a write', async () => {
	expect((await fetch(`${server!.origin}/orders-plain`)).status).toBe(200);
	const tab = await browser!.newPage();
	await tab.goto(`${server!.origin}/orders`);
	const shown = () =>
		tab.evaluate(() =>
			['kept', 'summary', 'first', 'joined'].map(
				(part) => document.querySelector(`[data-${part}]`)?.textContent,
			),
		);
	expect(await shown()).toEqual(['ac', '2 of 3', 'a', 'a+c']);
	await tab.click('[data-drop]');
	await expect.poll(shown).toEqual(['bc', '2 of 3', 'b', 'b+c']);
	await tab.close();
});

const names = (tab: Page) =>
	tab.evaluate(() =>
		[...document.querySelectorAll('[data-names]')].map((list) =>
			[...list.querySelectorAll('li')].map((row) => `${row.dataset.id} ${row.title} ${row.textContent!.trim()}`),
		),
	);
const rows = (tag: string, tone: string, rest: string, people: ReadonlyArray<readonly [string, string]>) =>
	people.map(([id, name]) => `${tag}-${id} ${tone} ${tag} ${name}${rest}`);

async function rowsFollowTheirList(tab: Page): Promise<void> {
	const shown = (live: string, people: ReadonlyArray<readonly [string, string]>) => [
		rows('literal', 'cool', '', people),
		rows('constant', 'cool', 'notedconstant', people),
		rows('CALLED', 'cool', 'CALLED', people),
		rows('relayed', 'warm', 'relayed', people),
		rows(live, 'cool', live, people),
	];
	expect(await names(tab)).toEqual(shown('live', [['a', 'Ann']]));
	await tab.click('[data-more]');
	await expect.poll(() => names(tab)).toEqual(shown('live', [['a', 'Ann'], ['b', 'Bob']]));
	await tab.click('[data-rename]');
	await expect.poll(() => names(tab)).toEqual(shown('live', [['a', 'Ann!'], ['b', 'Bob!']]));
	await tab.click('[data-word]');
	await expect.poll(() => names(tab)).toEqual(shown('moved', [['a', 'Ann!'], ['b', 'Bob!']]));
}

test('rows showing text their caller fixed are added and renamed after resume', async () => {
	const tab = await browser!.newPage();
	await tab.goto(`${server!.origin}/fixed-text`);
	await rowsFollowTheirList(tab);
	await tab.close();
});

test('rows showing text their caller fixed are added and renamed after a client navigation', async () => {
	const tab = await browser!.newPage();
	await tab.goto(`${server!.origin}/`);
	await tab.click('[data-nav="fixed-text"]');
	await tab.waitForSelector('[data-page="fixed-text"]');
	await rowsFollowTheirList(tab);
	await tab.close();
});

test('a list the browser draws later adds rows showing text its caller fixed', async () => {
	const tab = await browser!.newPage();
	await tab.goto(`${server!.origin}/fixed-text-later`);
	const shown = (people: ReadonlyArray<readonly [string, string]>) => [
		rows('literal', 'cool', '', people),
		rows('constant', 'cool', 'notedconstant', people),
		rows('CALLED', 'cool', 'CALLED', people),
		rows('relayed', 'warm', 'relayed', people),
	];
	await tab.click('[data-open]');
	await expect.poll(() => names(tab)).toEqual(shown([['a', 'Ann']]));
	await tab.click('[data-more]');
	await expect.poll(() => names(tab)).toEqual(shown([['a', 'Ann'], ['b', 'Bob']]));
	await tab.click('[data-rename]');
	await expect.poll(() => names(tab)).toEqual(shown([['a', 'Ann!'], ['b', 'Bob!']]));
	await tab.close();
});
