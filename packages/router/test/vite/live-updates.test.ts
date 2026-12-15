import { cp, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { request, type ClientRequest, type IncomingHttpHeaders } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';

// An api/ route that answers with an event stream, and pages that follow it, as a live job page would.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';
let built: BuiltServer | undefined;
let dev: FixtureDevServer | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-live-updates-app-')));
	await cp(resolve(import.meta.dirname, '../fixtures/live-updates-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	await buildFixture({ root });
	built = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	dev = await startFixtureDev(root);
	browser = await launchBrowser(chromium);
}, 240_000);

afterAll(async () => {
	await browser?.close();
	await built?.close();
	await dev?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

type Stats = { count: number; reads: number; opened: number; cancels: number; listening: number };

const stats = async (origin: string, channel: string) =>
	(await (await fetch(`${origin}/api/stats/${channel}`)).json()) as Stats;

const bump = async (origin: string, channel: string) =>
	((await (await fetch(`${origin}/api/bump/${channel}`, { method: 'POST' })).json()) as { count: number }).count;

async function statsUntil(origin: string, channel: string, done: (stats: Stats) => boolean) {
	let last = await stats(origin, channel);
	await vi.waitFor(async () => {
		last = await stats(origin, channel);
		if (!done(last)) throw new Error(`channel ${channel} is still ${JSON.stringify(last)}`);
	}, { timeout: 5_000, interval: 25 });
	return last;
}

const HEADERS_DEADLINE_MS = 5_000;

type OpenStream = {
	readonly headers: IncomingHttpHeaders;
	readonly firstChunkMs: number;
	readonly firstChunk: string;
	next(): Promise<string>;
	close(): void;
};

// One chunk off the socket per next(): a server that buffers would hand two events to one read, or none until it ends.
function openStream(url: string, headers: Record<string, string> = {}): Promise<OpenStream> {
	const started = performance.now();
	return new Promise((done, fail) => {
		let req: ClientRequest | undefined;
		const deadline = setTimeout(() => {
			req?.destroy();
			fail(new Error(`${url} sent no response headers within ${HEADERS_DEADLINE_MS} ms`));
		}, HEADERS_DEADLINE_MS);
		req = request(url, { headers: { accept: 'text/event-stream', ...headers } }, (response) => {
			clearTimeout(deadline);
			const chunks: string[] = [];
			const waiting: Array<(chunk: string) => void> = [];
			response.on('data', (chunk: Buffer) => {
				const text = chunk.toString();
				const waiter = waiting.shift();
				if (waiter) waiter(text);
				else chunks.push(text);
			});
			const next = () =>
				chunks.length > 0
					? Promise.resolve(chunks.shift()!)
					: new Promise<string>((resolveChunk) => waiting.push(resolveChunk));
			void next().then((firstChunk) =>
				done({
					headers: response.headers,
					firstChunk,
					firstChunkMs: performance.now() - started,
					next,
					close: () => req!.destroy(),
				}),
			);
		});
		req.on('error', (error) => {
			clearTimeout(deadline);
			fail(error);
		});
		req.end();
	});
}

const servers = () => [
	['built Node server', built!.origin],
	['dev server', dev!.origin],
] as const;

describe.each(['built Node server', 'dev server'] as const)('an event stream from an api/ route on the %s', (name) => {
	const origin = () => servers().find(([label]) => label === name)![1];

	test('sends each event as it is written, and runs the stream’s cancel when the client goes away', async () => {
		const channel = `plain-${name.split(' ')[0]}`;
		const stream = await openStream(`${origin()}/api/events/${channel}`);
		expect(stream.headers['content-type']).toBe('text/event-stream');
		expect(stream.firstChunk).toBe(': open\n\n');
		expect(stream.firstChunkMs).toBeLessThan(1_000);
		for (let round = 0; round < 3; round++) {
			const count = await bump(origin(), channel);
			expect(await stream.next()).toBe(`data: ${count}\n\n`);
		}
		stream.close();
		expect(await statsUntil(origin(), channel, (now) => now.listening === 0)).toMatchObject({ opened: 1, cancels: 1 });
	});

	test.fails('a route that also exports cache answers at once and still runs cancel when the client goes away', async () => {
		const stream = await openStream(`${origin()}/api/cached-events`);
		expect(stream.firstChunk).toBe(': open\n\n');
		stream.close();
		await statsUntil(origin(), 'cached', (now) => now.listening === 0);
	});
});

test('the built server leaves an event stream uncompressed and unbuffered when the client accepts brotli and gzip', async () => {
	const channel = 'compressed';
	const stream = await openStream(`${built!.origin}/api/events/${channel}`, { 'accept-encoding': 'gzip, deflate, br' });
	expect(stream.headers['content-encoding']).toBeUndefined();
	expect(stream.firstChunk).toBe(': open\n\n');
	const count = await bump(built!.origin, channel);
	expect(await stream.next()).toBe(`data: ${count}\n\n`);
	stream.close();
	await statsUntil(built!.origin, channel, (now) => now.listening === 0);
});

type Seen = { pending: number; busy: number; announced: string[] };

// Records every @pending arm shown, every aria-busy set, and every line the refresh announcer says.
async function watchedPage(): Promise<Page> {
	const page = await browser!.newPage();
	await page.addInitScript(() => {
		const seen = ((window as unknown as { __seen: Seen }).__seen = { pending: 0, busy: 0, announced: [] });
		new MutationObserver((records) => {
			for (const record of records) {
				const target = record.target.nodeType === 1 ? (record.target as Element) : record.target.parentElement;
				if (record.type === 'attributes' && (record.target as Element).getAttribute('aria-busy') === 'true') seen.busy += 1;
				for (const node of record.addedNodes)
					if (node instanceof Element && (node.matches('[data-pending]') || node.querySelector('[data-pending]'))) seen.pending += 1;
				const announcer = target?.closest('[data-markless-announcer]');
				if (announcer?.textContent && record.type !== 'attributes') seen.announced.push(announcer.textContent);
			}
		}).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-busy'] });
	});
	return page;
}

const seen = (page: Page) => page.evaluate(() => (window as unknown as { __seen: Seen }).__seen);

async function bumpAndSee(page: Page, origin: string, channel: string) {
	const count = await bump(origin, channel);
	await page.waitForFunction((expected) => document.querySelector('[data-count]')?.textContent === expected, String(count));
	return count;
}

test('a page opens its EventSource in attach, follows events without showing @pending again, closes it on leaving and opens it again on Back', async () => {
	const origin = built!.origin;
	const html = await (await fetch(`${origin}/`)).text();
	expect(html).toContain('data-count');
	expect(html).not.toContain('data-pending');
	expect((await stats(origin, 'refetched')).opened).toBe(0);

	const page = await watchedPage();
	await page.goto(`${origin}/`);
	await statsUntil(origin, 'refetched', (now) => now.listening === 1);
	await bumpAndSee(page, origin, 'refetched');
	await bumpAndSee(page, origin, 'refetched');

	await page.click('[data-nav="away"]');
	await page.waitForSelector('[data-page="away"]');
	expect(await statsUntil(origin, 'refetched', (now) => now.listening === 0)).toMatchObject({ opened: 1, cancels: 1 });

	await page.goBack();
	await page.waitForSelector('[data-page="refetched"]');
	await statsUntil(origin, 'refetched', (now) => now.listening === 1);
	await bumpAndSee(page, origin, 'refetched');
	expect((await seen(page)).pending).toBe(0);
	await page.close();
	await statsUntil(origin, 'refetched', (now) => now.listening === 0);
});

test('an event written straight into state that @try shows updates the page with no busy mark and no announcement', async () => {
	const origin = built!.origin;
	const page = await watchedPage();
	await page.goto(`${origin}/pushed`);
	await statsUntil(origin, 'pushed', (now) => now.listening === 1);
	await bumpAndSee(page, origin, 'pushed');
	await bumpAndSee(page, origin, 'pushed');
	expect(await seen(page)).toEqual({ pending: 0, busy: 0, announced: [] });
	expect((await stats(origin, 'pushed')).reads).toBe(1);
	await page.close();
});

test('a setInterval poll in attach refreshes quietly and stops when the page is left', async () => {
	const origin = built!.origin;
	const page = await watchedPage();
	await page.goto(`${origin}/polled`);
	await bumpAndSee(page, origin, 'polled');
	await bumpAndSee(page, origin, 'polled');
	expect(await seen(page)).toEqual({ pending: 0, busy: 0, announced: [] });

	await page.click('[data-nav="away"]');
	await page.waitForSelector('[data-page="away"]');
	const left = (await stats(origin, 'polled')).reads;
	// Ten poll intervals with the page gone: a timer still running would have asked again.
	await page.waitForTimeout(1_000);
	expect((await stats(origin, 'polled')).reads - left).toBeLessThanOrEqual(1);
	await page.close();
});

test.fails('an async value re-run by an EventSource message refreshes as quietly as a setInterval poll', async () => {
	const origin = built!.origin;
	const page = await watchedPage();
	await page.goto(`${origin}/`);
	await statsUntil(origin, 'refetched', (now) => now.listening === 1);
	for (let round = 0; round < 3; round++) {
		await bumpAndSee(page, origin, 'refetched');
		// The announcer speaks a beat after a refresh settles; the next event waits for that beat.
		await page.waitForTimeout(500);
	}
	expect(await seen(page)).toEqual({ pending: 0, busy: 0, announced: [] });
	await page.close();
});
