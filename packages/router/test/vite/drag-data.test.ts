import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, firefox, webkit, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A browser takes a drag's data only while `dragstart` runs, so the first drag on a served page must already have its handler.

vi.setConfig({ testTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let server: BuiltServer | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-drag-data-'));
	await cp(resolve(import.meta.dirname, '../fixtures/drag-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	await buildFixture({ root });
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}, 240_000);

afterAll(async () => {
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

describe.each([
	['chromium', chromium],
	...(existsSync(firefox.executablePath()) ? [['firefox', firefox] as const] : []),
	['webkit', webkit],
] as const)('the first drag in %s', (_name, type) => {
	let browser: Browser | undefined;
	beforeAll(async () => {
		browser = await launchBrowser(type);
	}, 60_000);
	afterAll(async () => {
		await browser?.close();
	});

	async function open(path: string): Promise<Page> {
		const page = await browser!.newPage({ viewport: { width: 900, height: 700 } });
		await page.goto(server!.origin + path, { waitUntil: 'networkidle' });
		return page;
	}
	// Rests on the card until what its hover asked for is here, then drags it the way a hand does.
	async function drag(page: Page, from: string, to: string) {
		const card = (await page.locator(from).boundingBox())!;
		const box = (await page.locator(to).boundingBox())!;
		await page.mouse.move(card.x + 10, card.y + 10);
		await page.evaluate(async () => {
			await (document.querySelector('[data-async-container]') as { __mResume?: Promise<unknown> } | null)?.__mResume;
		});
		await page.waitForTimeout(300);
		await page.mouse.down();
		await page.mouse.move(card.x + 24, card.y + 14, { steps: 4 });
		await page.mouse.move(box.x + 250, box.y + 90, { steps: 5 });
		// WebKit sends `dragover` on a timer, and drops nothing before the first one.
		await page.waitForTimeout(200);
		await page.mouse.move(box.x + 252, box.y + 92);
		await page.waitForTimeout(200);
		await page.mouse.up();
	}
	const got = (page: Page) => page.locator('output').textContent();

	test('carries its data', async () => {
		const page = await open('/');
		await drag(page, '#hat', '#box');
		await expect.poll(() => got(page)).toBe('hat');
		await page.close();
	});

	test('carries its data when the pointer crossed another control first', async () => {
		const page = await open('/');
		await page.locator('#other').hover();
		await page.waitForTimeout(300);
		await drag(page, '#hat', '#box');
		await expect.poll(() => got(page)).toBe('hat');
		await page.close();
	});

	test('carries its data from any row of a list', async () => {
		for (const id of ['a', 'c']) {
			const page = await open('/rows');
			await drag(page, `#row-${id}`, '#box');
			await expect.poll(() => got(page)).toBe(id);
			await page.close();
		}
	});

	test('moves a card to another column of a board', async () => {
		const page = await open('/board');
		const cards = () =>
			page.locator('ul').evaluateAll((columns) =>
				columns.map((column) =>
					[...column.querySelectorAll('li')].map((card) => card.textContent!.trim()).join(' '),
				),
			);
		await drag(page, '#tile-a', '#done');
		await expect.poll(cards).toEqual(['b', 'c a']);
		await drag(page, '#tile-c', '#todo');
		await expect.poll(cards).toEqual(['b c', 'a']);
		await page.close();
	});
});
