import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// Repros from the shadcn docs palette port, on a production build served by its own Nitro server.

vi.setConfig({ testTimeout: 30_000, hookTimeout: 120_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let server: BuiltServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-palette-port-app-'));
	await cp(resolve(import.meta.dirname, '../fixtures/palette-port-app'), root, {
		recursive: true,
	});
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
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

async function open(path: string): Promise<{ page: Page; errors: string[] }> {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(`${server!.origin}${path}`, { waitUntil: 'networkidle' });
	return { page, errors };
}

test('a row a re-settled @try adds runs its handler with its own row', async () => {
	const { page, errors } = await open('/try-row-handler-local');
	const rows = page.locator('main > p').filter({ hasText: /^row / });
	await expect.poll(() => rows.allInnerTexts()).toEqual(['row 0', 'row 1']);
	await page.getByRole('button', { name: 'more' }).click();
	await expect.poll(() => rows.allInnerTexts()).toEqual(['row 0', 'row 1', 'row 2']);
	for (const label of ['row 2', 'row 1', 'row 0', 'row 2']) {
		await rows.filter({ hasText: label }).click();
		await expect
			.poll(() => page.locator('main > p').first().innerText())
			.toBe(`picked ${label}`);
	}
	expect(errors).toEqual([]);
	await page.close();
});

test('a list whose wrapper binds the async value keeps its rows after the next settle', async () => {
	const { page, errors } = await open('/try-wrapper-binding');
	const more = page.getByRole('button', { name: 'more' });
	await more.click();
	await expect.poll(() => page.locator('ul li').allInnerTexts()).toEqual(['row 0']);
	await more.click();
	await expect.poll(() => page.locator('ul li').allInnerTexts()).toEqual(['row 0', 'row 1']);
	expect(await page.locator('ul').isVisible()).toBe(true);
	expect(errors).toEqual([]);
	await page.close();
});

test("a field's async handler runs on each keystroke as it happens", async () => {
	const { page, errors } = await open('/async-handler-queue');
	await page.locator('input').click();
	await page.keyboard.type('xyz', { delay: 50 });
	await expect.poll(() => page.locator('p').innerText(), { timeout: 5000 }).toMatch(/xyz@/);
	const runs = (await page.locator('p').innerText()).trim().split(' ');
	expect(runs.map((run) => run.split('@')[0])).toEqual(['x', 'xy', 'xyz']);
	const starts = runs.map((run) => Number(run.split('@')[1]));
	// Typed 50 ms apart; a held queue starts each run only after the previous 400 ms wait.
	expect(starts[2]! - starts[0]!).toBeLessThan(600);
	expect(errors).toEqual([]);
	await page.close();
});

/** The page as served, with every script file it asks for held back until `release`. */
async function openBeforeCode(path: string) {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	let release!: () => void;
	const released = new Promise<void>((resolve) => (release = resolve));
	await page.route(/\.js(\?|$)/, async (route) => {
		await released;
		await route.continue();
	});
	await page.goto(`${server!.origin}${path}`, { waitUntil: 'commit' });
	await page.locator('#shown').waitFor();
	const words = async () =>
		(await page.locator('#log').innerText()).trim().split(' ').filter(Boolean);
	// Every value the field shows from here, so a rewrite that is put right again is still seen.
	const watch = (id: string) =>
		page.evaluate((field) => {
			const seen: string[] = ((globalThis as unknown as { seen: string[] }).seen = []);
			const input = document.querySelector<HTMLInputElement>(`#${field}`)!;
			const look = () => {
				if (seen.at(-1) !== input.value) seen.push(input.value);
				requestAnimationFrame(look);
			};
			look();
		}, id);
	const seen = () => page.evaluate(() => (globalThis as unknown as { seen: string[] }).seen);
	return { page, errors, release, words, watch, seen };
}

test.each(['target', 'area', 'child'])(
	'typing in #%s before the code arrives gives each handler the text of its own key',
	async (id) => {
		const { page, errors, release, words } = await openBeforeCode('/early-typing');
		await page.locator(`#${id}`).click();
		await page.keyboard.type('xyz');
		release();
		await expect.poll(words).toEqual(['x', 'xy', 'xyz']);
		expect(await page.locator(`#${id}`).inputValue()).toBe('xyz');
		await page.keyboard.type('w');
		await expect.poll(words).toEqual(['x', 'xy', 'xyz', 'xyzw']);
		expect(errors).toEqual([]);
		await page.close();
	},
);

test.each(['check', 'bound-check'])(
	'toggling #%s twice before the code arrives gives each handler its own state',
	async (id) => {
		const { page, errors, release, words } = await openBeforeCode('/early-typing');
		await page.locator(`#${id}`).click();
		await page.locator(`#${id}`).click();
		release();
		await expect.poll(words).toEqual(['true', 'false']);
		expect(await page.locator(`#${id}`).isChecked()).toBe(false);
		await page.locator(`#${id}`).click();
		await expect.poll(words).toEqual(['true', 'false', 'true']);
		expect(await page.locator(`#${id}`).isChecked()).toBe(true);
		expect(errors).toEqual([]);
		await page.close();
	},
);

test('choosing twice before the code arrives gives each handler its own choice', async () => {
	const { page, errors, release, words } = await openBeforeCode('/early-typing');
	await page.locator('#choice').selectOption('b');
	await page.locator('#choice').selectOption('c');
	release();
	await expect.poll(words).toEqual(['b', 'c']);
	expect(await page.locator('#choice').inputValue()).toBe('c');
	expect(errors).toEqual([]);
	await page.close();
});

test('a handler that reads again after an await finds the field as it is by then', async () => {
	const { page, errors, release, words } = await openBeforeCode('/early-typing');
	await page.locator('#awaits').click();
	await page.keyboard.type('xyz');
	release();
	await expect.poll(words).toEqual(['x>xyz', 'xy>xyz', 'xyz>xyz']);
	expect(errors).toEqual([]);
	await page.close();
});

test('a focus handler that places the caret leaves it where later typing put it', async () => {
	const { page, errors, release, words } = await openBeforeCode('/early-typing');
	await page.locator('#caret').click();
	await page.keyboard.type('xyz');
	release();
	await expect.poll(words).toEqual(['caret0']);
	await page.keyboard.type('w');
	expect(await page.locator('#caret').inputValue()).toBe('xyzw');
	expect(errors).toEqual([]);
	await page.close();
});

test('a press after typing sees what was typed, though both handlers arrive late', async () => {
	const { page, errors, release, words } = await openBeforeCode('/early-typing');
	await page.locator('#query').click();
	await page.keyboard.press('End');
	await page.keyboard.type('xyz');
	await page.locator('#save').click();
	release();
	await expect.poll(words).toEqual(['save:firstxyz']);
	expect(await page.locator('#query').inputValue()).toBe('firstxyz');
	expect(errors).toEqual([]);
	await page.close();
});

test('Escape clears what was there before it and keeps what is typed after it', async () => {
	const { page, errors, release, words, watch, seen } = await openBeforeCode('/early-typing');
	await page.locator('#command').click();
	await page.keyboard.press('End');
	await page.keyboard.press('Escape');
	await page.keyboard.type('new');
	await watch('command');
	release();
	await expect.poll(words).toEqual(['old']);
	await expect.poll(() => page.locator('#command').inputValue()).toBe('new');
	await expect.poll(seen).toEqual(['oldnew', 'new']);
	await page.keyboard.type('er');
	await expect.poll(() => page.locator('#command').inputValue()).toBe('newer');
	expect((await seen()).slice(0, 2)).toEqual(['oldnew', 'new']);
	expect(errors).toEqual([]);
	await page.close();
});

test('Escape on a field bound to state clears it under what is typed after it', async () => {
	const { page, errors, release } = await openBeforeCode('/early-typing');
	await page.locator('#query').click();
	await page.keyboard.press('End');
	await page.keyboard.press('Escape');
	await page.keyboard.type('new');
	release();
	await expect.poll(() => page.locator('#shown').innerText()).toBe('new');
	expect(await page.locator('#query').inputValue()).toBe('new');
	expect(errors).toEqual([]);
	await page.close();
});

test.each([
	['upper', 'XYZ'],
	['saved', 'xyz'],
])('a handler that writes #%s back never takes typed text away', async (id, end) => {
	const { page, errors, release, watch, seen } = await openBeforeCode('/early-typing');
	await page.locator(`#${id}`).click();
	await page.keyboard.type('xyz');
	await watch(id);
	release();
	await expect.poll(() => page.locator(`#${id}`).inputValue()).toBe(end);
	await page.waitForTimeout(200);
	expect(await page.locator(`#${id}`).inputValue()).toBe(end);
	expect((await seen()).filter((text) => text.toLowerCase() !== 'xyz')).toEqual([]);
	await page.keyboard.type('w');
	await expect
		.poll(() => page.locator(`#${id}`).inputValue())
		.toBe(id === 'upper' ? 'XYZW' : 'xyzw');
	expect(errors).toEqual([]);
	await page.close();
});

test('every handler reads its own element as currentTarget, wherever the event started', async () => {
	const { page, errors } = await open('/current-target');
	const hit = (name: string) => page.locator(`[data-name="${name}"]`).getAttribute('data-hit');
	await page.locator('[data-name="own"]').click();
	await expect.poll(() => hit('own')).toBe('own');
	await page.locator('[data-inner]').focus();
	await page.keyboard.press('ArrowRight');
	await expect.poll(() => hit('outer')).toBe('outer');
	await page.locator('[data-inline-target]').click();
	await expect.poll(() => page.locator('[data-inline]').innerText()).toBe('inline');
	await page.locator('[data-row-target]').nth(1).click();
	await expect.poll(() => hit('b')).toBe('b');
	await page.locator('[data-add]').click();
	await expect.poll(() => page.locator('[data-row-target]').count()).toBe(3);
	await page.locator('[data-row-target]').nth(2).click();
	await expect.poll(() => hit('n2')).toBe('n2');
	await page.locator('[data-arm-target]').click();
	await expect.poll(() => hit('arm')).toBe('arm');
	expect(await hit('a')).toBeNull();
	expect(errors).toEqual([]);
	await page.close();
});

// The palette page's own shape: one async list read by several @try blocks, rows with three handlers each.
test('every @try over one re-settled list keeps its rows, and each row runs its own handlers', async () => {
	const { page, errors } = await open('/palette-variants');
	const picks = page.locator('#v6 .pick');
	const picked = page.locator('#picked');
	await expect.poll(() => picks.allInnerTexts()).toEqual(['row 0', 'row 1']);
	await page.locator('#more').click();
	await page.locator('#more').click();
	await expect.poll(() => picks.allInnerTexts()).toEqual(['row 0', 'row 1', 'row 2', 'row 3']);
	await expect
		.poll(() => page.locator('#v5 li').allInnerTexts())
		.toEqual(['row 0', 'row 1', 'row 2', 'row 3']);
	expect(await page.locator('#v5 ul').isVisible()).toBe(true);
	await expect.poll(() => page.locator('#v4').innerText()).toBe('4');
	for (const index of [3, 0, 2, 1]) {
		await picks.nth(index).click();
		await expect.poll(() => picked.innerText()).toBe(`click row ${index}`);
		await picks.nth(index).dispatchEvent('cmdkselect');
		await expect.poll(() => picked.innerText()).toBe(`plain row ${index}`);
	}
	expect(errors).toEqual([]);
	await page.close();
});

test.each(['button', 'Escape'])(
	'a clear by %s empties the field while handlers of early typing still wait',
	async (by) => {
		const { page, errors, release } = await openBeforeCode('/early-typing');
		await page.locator('#draft').click();
		await page.keyboard.press('End');
		await page.keyboard.type('xyz');
		release();
		await expect.poll(() => page.locator('#started').innerText()).toBe('3');
		if (by === 'button') await page.locator('#clear').click();
		else await page.locator('#draft').press('Escape');
		await expect.poll(() => page.locator('#draft-state').innerText()).toBe('');
		expect(await page.locator('#draft').inputValue()).toBe('');
		expect(errors).toEqual([]);
		await page.close();
	},
);

test('choosing two radio buttons before the code arrives shows each handler its own choice', async () => {
	const { page, errors, release, words } = await openBeforeCode('/early-typing');
	await page.locator('#small').click();
	await page.locator('#large').click();
	release();
	await expect.poll(words).toEqual(['true', 'true']);
	expect(errors).toEqual([]);
	await page.close();
});
