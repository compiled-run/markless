import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { fragmentRequestUrl } from '../../src/vite/fragment-navigation.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A page sends the browser the fields of a loaded value its code reads, and an error's message only where a @catch shows it.

vi.setConfig({ testTimeout: 30_000, hookTimeout: 240_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let server: BuiltServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-served-reads-app-')));
	await cp(resolve(import.meta.dirname, '../fixtures/served-reads-app'), root, {
		recursive: true,
	});
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await buildFixture({ root });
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

const HASH_ADA = 'UNREAD_MARKER_HASH_Ada';
const HASH_BO = 'UNREAD_MARKER_HASH_Bo';
const ERROR_MESSAGE = 'UNREAD_MARKER_ERROR_MESSAGE';
const EMAIL_ADA = 'ada@example.test';

// The served document, the in-app navigation response, and the prefetch a linking page makes.
async function responses(path: string): Promise<Record<string, string>> {
	const page = `${server!.origin}${path}`;
	const fragment = fragmentRequestUrl(page);
	const read = async (url: string | URL, headers: Record<string, string> = {}) => {
		const response = await fetch(url, { headers });
		expect(response.status).toBe(200);
		return response.text();
	};
	return {
		document: await read(page),
		navigation: await read(fragment),
		prefetch: await read(fragment, { purpose: 'prefetch' }),
	};
}

describe.each([
	{ path: '/row', shown: ['Ada'], unread: [HASH_ADA, EMAIL_ADA], leaks: true },
	{ path: '/child', shown: ['Ada'], unread: [HASH_ADA, EMAIL_ADA], leaks: true },
	{ path: '/imported-child', shown: ['Ada'], unread: [HASH_ADA, EMAIL_ADA], leaks: true },
	{ path: '/list', shown: ['Ada', 'Bo'], unread: [HASH_ADA, HASH_BO, EMAIL_ADA], leaks: true },
	{ path: '/derived', shown: ['ADA'], unread: [HASH_ADA, EMAIL_ADA], leaks: true },
	{ path: '/handler-later', shown: ['Ada', EMAIL_ADA], unread: [HASH_ADA], leaks: true },
	{ path: '/error-hidden', shown: ['Could not load.'], unread: [ERROR_MESSAGE], leaks: true },
	{ path: '/error-shown', shown: [ERROR_MESSAGE], unread: [], leaks: false },
])('$path', ({ path, shown, unread, leaks }) => {
	(leaks ? test.fails : test)('sends what its code reads and nothing else', async () => {
		for (const [transport, body] of Object.entries(await responses(path))) {
			for (const field of shown) expect(body, `${transport} shows ${field}`).toContain(field);
			for (const field of unread)
				expect(body, `${transport} leaves out ${field}`).not.toContain(field);
		}
	});
});

async function open(path: string): Promise<{ page: Page; errors: string[] }> {
	const page = await browser!.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	await page.goto(`${server!.origin}${path}`);
	await page.waitForLoadState('networkidle');
	return { page, errors };
}

test.fails('narrowed rows still re-render from the served items after resume', async () => {
	expect((await responses('/list-toggle')).document).not.toContain(HASH_ADA);
	const { page, errors } = await open('/list-toggle');
	const rows = () => page.locator('[data-list] li').allTextContents();
	expect(await rows()).toEqual(['Ada', 'Bo']);
	await page.click('[data-show]');
	await expect.poll(rows).toEqual(['ADA', 'BO']);
	expect(errors).toEqual([]);
	await page.close();
});

describe.each([
	{ path: '/dynamic-key', before: 'Ada', after: EMAIL_ADA },
	{ path: '/spread', before: '', after: `1 Ada ${EMAIL_ADA} ${HASH_ADA}` },
	{ path: '/opaque', before: '', after: `Ada <${EMAIL_ADA}>` },
	{ path: '/handler-later', before: '', after: EMAIL_ADA },
])('$path', ({ path, before, after }) => {
	test('a read the build cannot narrow still finds the served value after resume', async () => {
		const { page, errors } = await open(path);
		expect(await page.locator('[data-shown]').textContent()).toBe(before);
		await page.click('[data-show]');
		await expect.poll(() => page.locator('[data-shown]').textContent()).toBe(after);
		expect(errors).toEqual([]);
		await page.close();
	});
});
