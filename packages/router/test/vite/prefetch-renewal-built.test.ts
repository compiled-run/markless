import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import {
	FRAGMENT_PATH_PREFIX,
	FRAGMENT_PREFETCH_TTL_MS,
} from '../../src/vite/fragment-navigation.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A link that has been in view since the page was shown answers its press from a page fetched ahead, on a server
// that takes 400 ms per page: after the page sat idle past the time a fetch stays usable, after a write, and on
// the way back to the page just left.

vi.setConfig({ testTimeout: 60_000 });

const ANSWER_MS = 400;
const SHOWN_WITHIN_MS = 100;
const packagesRoot = resolve(import.meta.dirname, '../../..');
let origin = '';
let close: (() => Promise<void>) | undefined;
let browser: Browser;

beforeAll(async () => {
	const root = await mkdtemp(join(tmpdir(), 'markless-prefetch-renewal-'));
	await cp(resolve(import.meta.dirname, '../fixtures/nav-click-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	await buildFixture({ root, router: { prefetch: { idle: 'all' } } });
	const server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	origin = server.origin;
	browser = await launchBrowser(chromium);
	close = async () => {
		await browser?.close();
		server.close();
		await rm(root, { recursive: true, force: true });
	};
}, 240_000);

afterAll(async () => {
	await close?.();
});

type Session = {
	readonly page: Page;
	readonly errors: string[];
	// Page fetches started so far, by page path, and how many have answered.
	readonly started: string[];
	readonly answered: () => number;
};

async function openPage(path: string): Promise<Session> {
	const page = await browser.newPage();
	const errors: string[] = [];
	const started: string[] = [];
	let answered = 0;
	page.on('pageerror', (error) => errors.push(String(error)));
	await page.route(`**${FRAGMENT_PATH_PREFIX}/**`, async (route) => {
		started.push(new URL(route.request().url()).pathname.slice(FRAGMENT_PATH_PREFIX.length));
		await new Promise((done) => setTimeout(done, ANSWER_MS));
		await route.continue().catch(() => {});
		answered++;
	});
	await page.goto(`${origin}${path}`);
	return { page, errors, started, answered: () => answered };
}

// Waits until the page has fetched `count` pages ahead and each has answered.
async function fetchedAhead({ started, answered }: Session, count: number): Promise<void> {
	await expect.poll(() => started.length, { timeout: 10_000 }).toBeGreaterThanOrEqual(count);
	await expect.poll(answered, { timeout: 10_000 }).toBe(started.length);
	await new Promise((done) => setTimeout(done, 100));
}

// Presses the link to `to`; returns the page fetches of `to` started at the press and when its heading showed.
async function press({ page, started }: Session, link: string, to: string) {
	const before = started.length;
	const shown = page.evaluate(
		(heading) =>
			new Promise<number>((done) => {
				let at = 0;
				addEventListener('pointerdown', () => (at = performance.now()), {
					capture: true,
					once: true,
				});
				new MutationObserver(() => {
					if (at && document.querySelector('main h1')?.textContent === heading)
						done(performance.now() - at);
				}).observe(document, { subtree: true, childList: true, characterData: true });
			}),
		to.slice(1).toUpperCase(),
	);
	await page.locator(link).click();
	const ms = await shown;
	await expect.poll(() => new URL(page.url()).pathname).toBe(to);
	return { fetched: started.slice(before).filter((path) => path === to).length, ms };
}

describe('a press on a link in view since the page was shown (chromium, 400 ms server)', () => {
	// Real time: Playwright's fake clock also fakes requestIdleCallback, which keeps the idle tier from starting.
	test('after the page sat idle past the time a fetch stays usable', async () => {
		const session = await openPage('/a');
		await fetchedAhead(session, 1);
		await new Promise((done) => setTimeout(done, FRAGMENT_PREFETCH_TTL_MS * 2 + 1000));
		expect(session.started.length).toBeGreaterThanOrEqual(2);
		await fetchedAhead(session, 2);
		const { fetched, ms } = await press(session, '[data-to-b]', '/b');
		expect(fetched).toBe(0);
		expect(ms).toBeLessThan(SHOWN_WITHIN_MS);
		expect(session.errors).toEqual([]);
		await session.page.close();
	}, 120_000);

	test('after a write the page sent has answered', async () => {
		const session = await openPage('/a');
		await fetchedAhead(session, 1);
		await session.page.evaluate(() => fetch('/a', { method: 'POST' }).catch(() => {}));
		await fetchedAhead(session, 2);
		const { fetched, ms } = await press(session, '[data-to-b]', '/b');
		expect(fetched).toBe(0);
		expect(ms).toBeLessThan(SHOWN_WITHIN_MS);
		expect(session.errors).toEqual([]);
		await session.page.close();
	});

	test('on the way back to the page just left', async () => {
		const session = await openPage('/a');
		await fetchedAhead(session, 1);
		await press(session, '[data-to-b]', '/b');
		await fetchedAhead(session, 2);
		await press(session, '[data-to-a]', '/a');
		await fetchedAhead(session, 2);
		// /b's fetch from the first visit to /a is still within the time it is kept, so nothing fetches it again.
		const { fetched, ms } = await press(session, '[data-to-b]', '/b');
		expect(fetched).toBe(0);
		expect(ms).toBeLessThan(SHOWN_WITHIN_MS);
		expect(session.started).toEqual(['/b', '/a']);
		expect(session.errors).toEqual([]);
		await session.page.close();
	});
});
