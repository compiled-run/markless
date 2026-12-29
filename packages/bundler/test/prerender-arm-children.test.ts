import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFile } from 'node:fs/promises';
import { type Page } from '@playwright/test';
import { resolve } from 'pathe';
import { expect, test } from 'vitest';
import { launchBrowser } from '../../../scripts/test-utils/browser.ts';
import { prerenderPages } from './helpers/prerender-pages.ts';

// Content an @if mounts after a prerendered page resumed: a component with state
// of its own, and computed text the page never rendered because the arm was
// closed. Each has to mount and keep updating the way it does on an SSR page.

const dist = prerenderPages('.markless-arm-children', [
	{ page: 'arm-children/SettleTwoPlainChild.tsui', wake: true },
	{ page: 'arm-children/AddComponentRow.tsui', wake: true },
	{ page: 'arm-children/SameModuleChild.tsui' },
	{ page: 'arm-children/SettledSameModuleChild.tsui' },
	{ page: 'arm-children/RefetchBesideChild.tsui' },
	{ page: 'arm-children/ListInArmChild.tsui' },
	{ page: 'arm-children/TemplateHole.tsui' },
	{ page: 'arm-children/NamedComputed.tsui' },
	{ page: 'arm-children/TwoHoleText.tsui' },
	{ page: 'arm-children/TextBesideComponent.tsui' },
	{ page: 'arm-children/ArmTextWithChild.tsui' },
	{ page: 'arm-children/ChildTwoHoleText.tsui' },
]);

async function withBuiltPage(
	page: string,
	run: (tab: Page) => Promise<void>,
): Promise<void> {
	const root = await dist(page);
	const server = createServer(async (request, response) => {
		const path = new URL(request.url ?? '/', 'http://fixture.local').pathname;
		try {
			const body = await readFile(resolve(root, `.${path === '/' ? '/index.html' : path}`));
			response.setHeader(
				'Content-Type',
				path.endsWith('.js') ? 'text/javascript' : 'text/html;charset=utf-8',
			);
			response.end(body);
		} catch {
			response.statusCode = 404;
			response.end();
		}
	});
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	const { port } = server.address() as AddressInfo;
	const browser = await launchBrowser();
	try {
		const tab = await browser.newPage();
		const errors: string[] = [];
		tab.on('pageerror', (error) => errors.push(error.message));
		await tab.goto(`http://127.0.0.1:${port}/`);
		await tab.waitForLoadState('networkidle');
		await run(tab);
		expect(errors).toEqual([]);
	} finally {
		await browser.close();
		await new Promise<void>((done) => server.close(() => done()));
	}
}

async function mountTapRemount(tab: Page): Promise<void> {
	const chip = tab.locator('[data-chip]');
	const open = tab.locator('[data-open]');
	await open.click();
	await expect.poll(() => chip.textContent()).toBe('chip 0');
	await chip.click();
	await expect.poll(() => chip.textContent()).toBe('chip 1');
	await chip.click();
	await expect.poll(() => chip.textContent()).toBe('chip 2');
	await open.click();
	await expect.poll(() => chip.count()).toBe(0);
	await open.click();
	await expect.poll(() => chip.textContent()).toBe('chip 0');
	await chip.click();
	await expect.poll(() => chip.textContent()).toBe('chip 1');
}

const statefulChildPages = [
	'arm-children/SameModuleChild.tsui',
	'arm-children/SettledSameModuleChild.tsui',
	'arm-children/SettleTwoPlainChild.tsui',
];

for (const page of statefulChildPages) {
	test(`${page}: a same-module component with its own state mounts and updates after resume`, async () => {
		await withBuiltPage(page, mountTapRemount);
	}, 120_000);
}

test('a component row added to a list on a page woken from prerender records renders and keeps its own state', async () => {
	await withBuiltPage('arm-children/AddComponentRow.tsui', async (tab) => {
		const tracks = tab.locator('[data-track]');
		await tab.locator('[data-add]').click();
		await expect.poll(() => tracks.allTextContents()).toEqual(['intro 0', 'verse 0', 'chorus2 0']);
		await tracks.nth(2).click();
		await tracks.nth(2).click();
		await expect.poll(() => tracks.allTextContents()).toEqual(['intro 0', 'verse 0', 'chorus2 2']);
	});
}, 120_000);

// Elements an arm commit replaced are held by nothing once the page lets go: no runtime keeps a binding on them.
async function trackReplacedElements(tab: Page): Promise<() => Promise<number>> {
	await tab.evaluate(() => {
		const refs: WeakRef<Element>[] = [];
		const seen = new WeakSet<Element>();
		const record = () => {
			for (const element of document.querySelectorAll('[data-chip], h4'))
				if (!seen.has(element)) {
					seen.add(element);
					refs.push(new WeakRef(element));
				}
		};
		record();
		new MutationObserver(record).observe(document.body, { subtree: true, childList: true });
		Object.assign(window, {
			retainedDetached: () => refs.filter((ref) => ref.deref() && !ref.deref()!.isConnected).length,
		});
	});
	const session = await tab.context().newCDPSession(tab);
	return async () => {
		await session.send('HeapProfiler.collectGarbage');
		return tab.evaluate(() => (window as unknown as { retainedDetached: () => number }).retainedDetached());
	};
}

const refetchPages = [
	{ page: 'arm-children/SettledSameModuleChild.tsui', again: undefined },
	{ page: 'arm-children/RefetchBesideChild.tsui', again: '[data-again]' },
] as const;

for (const { page, again } of refetchPages) {
	test(`${page}: an element an arm commit replaced keeps no binding`, async () => {
		await withBuiltPage(page, async (tab) => {
			const chip = tab.locator('[data-chip]');
			const retainedDetached = await trackReplacedElements(tab);
			await tab.locator('[data-open]').click();
			await expect.poll(() => chip.textContent()).toBe('chip 0');
			await chip.click();
			await expect.poll(() => chip.textContent()).toBe('chip 1');
			for (const round of again ? [1, 2] : []) {
				await tab.locator(again!).click();
				await expect.poll(() => tab.locator('h4').textContent()).toBe(`Loaded#${round}`);
				await chip.click();
				await expect.poll(() => chip.textContent()).toBe(`chip ${round + 1}`);
			}
			await expect.poll(retainedDetached).toBe(0);
		});
	}, 120_000);
}

test('arm-children/ListInArmChild.tsui: a list method call in a child an arm opens acts on the child\'s own list', async () => {
	await withBuiltPage('arm-children/ListInArmChild.tsui', async (tab) => {
		const chip = tab.locator('[data-chip]');
		const open = tab.locator('[data-open]');
		await open.click();
		await expect.poll(() => chip.textContent()).toBe('marks 0');
		await chip.click();
		await expect.poll(() => chip.textContent()).toBe('marks 1');
		await chip.click();
		await expect.poll(() => chip.textContent()).toBe('marks 2');
		await open.click();
		await expect.poll(() => chip.count()).toBe(0);
		await open.click();
		await expect.poll(() => chip.textContent()).toBe('marks 0');
		await chip.click();
		await expect.poll(() => chip.textContent()).toBe('marks 1');
	});
}, 120_000);

for (const page of ['arm-children/TemplateHole.tsui', 'arm-children/NamedComputed.tsui']) {
	test(`${page}: computed text in an arm closed at render shows its value on first open`, async () => {
		await withBuiltPage(page, async (tab) => {
			const chip = tab.locator('[data-chip]');
			await tab.locator('[data-open]').click();
			await expect.poll(() => chip.textContent()).toBe('chip 0');
			await tab.locator('[data-tap]').click();
			await expect.poll(() => chip.textContent()).toBe('chip 1');
		});
	}, 120_000);
}

const armTextPages = [
	{ page: 'arm-children/TwoHoleText.tsui', text: (taps: number) => `chip ${taps}/${taps * 2}` },
	{ page: 'arm-children/TextBesideComponent.tsui', text: (taps: number) => `chip ${taps}` },
] as const;

for (const { page, text } of armTextPages) {
	test(`${page}: page text inside an arm opened after resume keeps updating`, async () => {
		await withBuiltPage(page, async (tab) => {
			const logged: string[] = [];
			tab.on('console', (message) => {
				if (message.type() === 'error' || message.type() === 'warning') logged.push(message.text());
			});
			const chip = tab.locator('[data-chip]');
			await tab.locator('[data-open]').click();
			await expect.poll(() => chip.textContent()).toBe(text(0));
			await tab.locator('[data-tap]').click();
			await expect.poll(() => chip.textContent()).toBe(text(1));
			await tab.locator('[data-tap]').click();
			await expect.poll(() => chip.textContent()).toBe(text(2));
			expect(logged).toEqual([]);
		});
	}, 120_000);
}

test('arm-children/ArmTextWithChild.tsui: page text and component text in one arm both update', async () => {
	await withBuiltPage('arm-children/ArmTextWithChild.tsui', async (tab) => {
		const logged: string[] = [];
		tab.on('console', (message) => {
			if (message.type() === 'error' || message.type() === 'warning') logged.push(message.text());
		});
		const chip = tab.locator('[data-chip]');
		const own = tab.locator('[data-own]');
		await tab.locator('[data-open]').click();
		await expect.poll(() => chip.textContent()).toBe('chip 0/0');
		await expect.poll(() => own.textContent()).toBe('chip 0/0');
		await tab.locator('[data-tap]').click();
		await expect.poll(() => chip.textContent()).toBe('chip 1/2');
		await own.click();
		await expect.poll(() => own.textContent()).toBe('chip 1/2');
		await own.click();
		await expect.poll(() => own.textContent()).toBe('chip 2/4');
		await tab.locator('[data-open]').click();
		await expect.poll(() => own.count()).toBe(0);
		await tab.locator('[data-open]').click();
		await expect.poll(() => own.textContent()).toBe('chip 0/0');
		await tab.locator('[data-tap]').click();
		await expect.poll(() => chip.textContent()).toBe('chip 2/4');
		await own.click();
		await expect.poll(() => own.textContent()).toBe('chip 1/2');
		expect(logged).toEqual([]);
	});
}, 120_000);

test('arm-children/ChildTwoHoleText.tsui: a component text with two holes updates after its arm opens', async () => {
	await withBuiltPage('arm-children/ChildTwoHoleText.tsui', async (tab) => {
		const logged: string[] = [];
		tab.on('console', (message) => {
			if (message.type() === 'error' || message.type() === 'warning') logged.push(message.text());
		});
		const own = tab.locator('[data-own]');
		await tab.locator('[data-open]').click();
		await expect.poll(() => own.textContent()).toBe('chip 0/0');
		await own.click();
		await expect.poll(() => own.textContent()).toBe('chip 1/2');
		await own.click();
		await expect.poll(() => own.textContent()).toBe('chip 2/4');
		expect(logged).toEqual([]);
	});
}, 120_000);
