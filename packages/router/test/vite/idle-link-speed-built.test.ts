import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer, request as ask, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { firefox, webkit, type Browser, type Page } from '@playwright/test';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { FRAGMENT_PATH_PREFIX, PREFETCH_MARKS } from '../../src/vite/fragment-navigation.ts';
import { buildFixture } from '../support/fixture-build.ts';

// WebKit and Firefox report no connection, so the page's own files tell how fast the link is, on each page anew.

vi.setConfig({ testTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root: string;
let built: BuiltServer;
let slowly: Server;
let origin: string;
// How long every answer waits before it starts, and again halfway.
let pauseMs = 0;
// How long every answer waits before it starts, and then arrives at once: a busy server, or one far away.
let lateMs = 0;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-link-speed-'));
	await mkdir(join(root, 'pages/stop'), { recursive: true });
	await mkdir(join(root, 'public'));
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	// About 100 KB compressed: enough for a slow arrival to prove the link slow.
	await writeFile(
		join(root, 'public/map.svg'),
		`<svg xmlns="http://www.w3.org/2000/svg"><!--${randomBytes(100_000).toString('hex')}--></svg>`,
	);
	for (let stop = 0; stop < 5; stop++)
		await writeFile(
			join(root, `pages/stop/${stop}.tsui`),
			`export default function Stop() @{
	<section><h2>stop ${stop}</h2>${stop === 2 ? '<img src="/map.svg" alt="map" />' : ''}<a href="/stop/${(stop + 1) % 5}">next</a></section>
}
`,
		);
	await buildFixture({ root });
	built = await startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root });
	slowly = createServer((request, response) => {
		const { method, headers, url } = request;
		request.pipe(
			ask(new URL(url!, built.origin), { method, headers }, async (answer) => {
				const body = Buffer.concat(await answer.toArray());
				if (pauseMs || lateMs) await new Promise((done) => setTimeout(done, pauseMs + lateMs));
				response.writeHead(answer.statusCode!, answer.headers);
				if (pauseMs && body.length > 1) {
					response.write(body.subarray(0, body.length / 2));
					await new Promise((done) => setTimeout(done, pauseMs));
					response.end(body.subarray(body.length / 2));
				} else response.end(body);
			}),
		);
	});
	await new Promise<void>((done) => slowly.listen(0, '127.0.0.1', done));
	origin = `http://127.0.0.1:${(slowly.address() as AddressInfo).port}`;
}, 240_000);

afterAll(async () => {
	slowly?.close();
	await built?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

describe.each([
	['webkit', webkit] as const,
	...(existsSync(firefox.executablePath()) ? [['firefox', firefox] as const] : []),
])('how fast the link is, in %s', (_name, type) => {
	let browser: Browser;
	beforeAll(async () => {
		browser = await launchBrowser(type);
	});
	afterAll(async () => {
		await browser?.close();
	});

	async function visit(stop: number, pause: number) {
		pauseMs = pause;
		lateMs = 0;
		const page = await browser.newPage();
		const asked: string[] = [];
		page.on('request', (request) => {
			const { pathname } = new URL(request.url());
			if (pathname.startsWith(FRAGMENT_PATH_PREFIX)) asked.push(pathname.slice(FRAGMENT_PATH_PREFIX.length));
		});
		await page.goto(`${origin}/stop/${stop}`);
		return {
			page,
			aheadOf: (stop: number) => expect.poll(() => asked, { timeout: 15_000 }).toContain(`/stop/${stop + 1}`),
			notAheadOf: async (stop: number) => {
				await expect.poll(() => ruledOut(page), { timeout: 15_000 }).toContain(`/stop/${stop} network`);
				expect(asked).not.toContain(`/stop/${stop + 1}`);
			},
			next: async (stop: number) => {
				await page.locator('a', { hasText: 'next' }).click();
				await page.locator('h2', { hasText: `stop ${stop}` }).waitFor();
			},
		};
	}

	const ruledOut = (page: Page) =>
		page.evaluate(
			(mark) =>
				performance.getEntriesByName(mark).map((entry) => {
					const { page, reason } = (entry as PerformanceMark).detail as { page: string; reason: string };
					return `${page} ${reason}`;
				}),
			PREFETCH_MARKS[1],
		);

	test('a slow first page loads nothing ahead, and the next page at normal speed does again', async () => {
		const visitor = await visit(0, 100);
		await visitor.notAheadOf(0);
		pauseMs = 0;
		await visitor.next(1);
		await visitor.aheadOf(1);
		await visitor.page.close();
	});

	test('a server that answers late over a fast link does not keep the link slow', async () => {
		const visitor = await visit(0, 100);
		await visitor.notAheadOf(0);
		pauseMs = 0;
		lateMs = 150;
		await visitor.next(1);
		await visitor.aheadOf(1);
		await visitor.page.close();
	});

	test('a link that stays slow loads nothing ahead on the next page either', async () => {
		const visitor = await visit(0, 100);
		await visitor.notAheadOf(0);
		await visitor.next(1);
		await visitor.notAheadOf(1);
		await visitor.page.close();
	});

	test('a fast first page loads ahead, and stops once a page shows the link has become slow', async () => {
		const visitor = await visit(1, 0);
		await visitor.aheadOf(1);
		pauseMs = 1000;
		await visitor.next(2);
		await visitor.page.waitForFunction(() => performance.getEntriesByName(new URL('/map.svg', location.href).href).length > 0);
		await visitor.next(3);
		await visitor.notAheadOf(3);
		await visitor.page.close();
	});

	test('a slow answer the page asked for itself does not count as a slow link', async () => {
		const visitor = await visit(0, 0);
		await visitor.aheadOf(0);
		pauseMs = 1000;
		await visitor.page.evaluate(() => fetch('/map.svg').then((answer) => answer.text()));
		pauseMs = 0;
		await visitor.next(1);
		await visitor.aheadOf(1);
		await visitor.page.close();
	});
});
