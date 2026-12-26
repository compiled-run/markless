import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createRequire } from 'node:module';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { firstUseSweep, openPage } from '../../../demos/interaction-benchmark/runner/lib/controls.mjs';

const require = createRequire(new URL('../../../demos/news/package.json', import.meta.url));
const { chromium } = require('playwright');

// Like the router's idle tier: one idle period prefetches the worker into the HTTP cache and a page's HTML,
// and only once that HTML arrives, a chained idle period fetches code no control needs.
const PAGE = `<!doctype html><html><body>
<button id="cached" type="button">cached</button>
<button id="network" type="button">network</button>
<script type="module">
requestIdleCallback(() => {
	const link = document.createElement('link');
	link.rel = 'prefetch';
	link.href = '/worker.js';
	document.head.append(link);
	fetch('/slow.html').then(() => requestIdleCallback(() => import('/idle-only.js')));
});
// A busy main thread after load defers that idle period past the moment the network first goes quiet, as on a slow runner.
addEventListener('load', () => setTimeout(() => { const end = performance.now() + 1500; while (performance.now() < end); }));
document.getElementById('cached').addEventListener('click', () => new Worker('/worker.js', { type: 'module' }));
document.getElementById('network').addEventListener('click', () => import('/uncached.js'));
</script>
</body></html>`;

// A control far below the fold whose code loads once it is on screen, and more only when it is pressed.
const SCROLLED_PAGE = `<!doctype html><html><body>
<div style="height: 5000px"></div>
<button id="below" type="button">below</button>
<script type="module">
const below = document.getElementById('below');
new IntersectionObserver(([entry]) => entry.isIntersecting && import('/on-screen.js')).observe(below);
below.addEventListener('click', () => import('/on-press.js'));
</script>
</body></html>`;

// A control something covers until the page is scrolled once more; that second scroll loads code.
const COVERED_PAGE = `<!doctype html><html><body>
<div style="height: 5000px"></div>
<button id="below" type="button">below</button>
<div id="cover" style="position: fixed; inset: 0"></div>
<div style="height: 5000px"></div>
<script type="module">
let scrolls = 0;
addEventListener('scroll', () => {
	if (++scrolls !== 2) return;
	document.getElementById('cover').remove();
	import('/on-screen.js');
});
document.getElementById('below').addEventListener('click', () => (document.title = 'pressed'));
</script>
</body></html>`;

// Idle periods that only ask for the next one, for longer than the guard waits for a request, before one fetches code.
const CHAINED_PAGE = `<!doctype html><html><body>
<script type="module">
const step = (left) => requestIdleCallback(() => (left ? setTimeout(() => step(left - 1), 100) : import('/idle-only.js')));
step(12);
</script>
</body></html>`;

// Like the router's code when it starts late: a page a visitor has just pressed waits a second before it fetches ahead.
const PRESSED_PAGE = `<!doctype html><html><body>
<button id="press" type="button">press</button>
<script type="module">
document.getElementById('press').addEventListener('click', () => (document.title = 'pressed ' + navigator.userActivation.isActive));
await new Promise((done) => (globalThis.start = done));
requestIdleCallback(() => {
	const ahead = () => import('/idle-only.js');
	if (navigator.userActivation.isActive) setTimeout(ahead, 1000);
	else ahead();
});
</script>
</body></html>`;

let server: ReturnType<typeof createServer>;
let origin = '';
let browser: { close(): Promise<void> };

beforeAll(async () => {
	server = createServer((request, response) => {
		if (request.url === '/') {
			response.setHeader('content-type', 'text/html');
			return response.end(PAGE);
		}
		if (request.url === '/scrolled') {
			response.setHeader('content-type', 'text/html');
			return response.end(SCROLLED_PAGE);
		}
		if (request.url === '/covered') {
			response.setHeader('content-type', 'text/html');
			return response.end(COVERED_PAGE);
		}
		if (request.url === '/chained') {
			response.setHeader('content-type', 'text/html');
			return response.end(CHAINED_PAGE);
		}
		if (request.url === '/pressed') {
			response.setHeader('content-type', 'text/html');
			return response.end(PRESSED_PAGE);
		}
		if (request.url === '/slow.html') {
			response.setHeader('content-type', 'text/html');
			return void setTimeout(() => response.end('<p>next page</p>'), 1000);
		}
		response.setHeader('content-type', 'text/javascript');
		response.setHeader('cache-control', 'public, max-age=31536000, immutable');
		response.end('export {};');
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	browser = await chromium.launch();
});

afterAll(async () => {
	await browser?.close();
	await new Promise((resolve) => server?.close(resolve));
});

test('a first use counts the JS it fetches from the network, after the page went idle', async () => {
	const sweep = await firstUseSweep(browser, `${origin}/`);
	const fetched = Object.fromEntries(
		sweep.controls.map((control: { key: string; inputJs: string[] }) => [
			control.key,
			control.inputJs.map((url) => new URL(url).pathname),
		]),
	);
	expect(fetched).toEqual({
		'button:cached': [],
		'button:network': ['/uncached.js'],
	});
}, 60_000);

test('what scrolling to a control fetches is counted apart from what pressing it fetches', async () => {
	const sweep = await firstUseSweep(browser, `${origin}/scrolled`);
	const [control] = sweep.controls;
	const paths = (urls: string[]) => urls.map((url) => new URL(url).pathname);
	expect(paths(control.scrollJs)).toEqual(['/on-screen.js']);
	expect(paths(control.inputJs)).toEqual(['/on-press.js']);
}, 60_000);

test('scrolling again to reach a covered control is counted as the scroll, not the press', async () => {
	const [control] = (await firstUseSweep(browser, `${origin}/covered`)).controls;
	const paths = (urls: string[]) => urls.map((url) => new URL(url).pathname);
	expect({ scroll: paths(control.scrollJs), input: paths(control.inputJs), error: control.inputError }).toEqual({ scroll: ['/on-screen.js'], input: [], error: null });
}, 60_000);

test('a page counts as idle only once the work its idle periods start has finished', async () => {
	const visit = await openPage(browser);
	try {
		await visit.goto(`${origin}/`);
		await visit.idle();
		expect(visit.state.js.load.map((url: string) => new URL(url).pathname)).toContain('/idle-only.js');
	} finally {
		await visit.close();
	}
}, 60_000);

test('a page whose idle periods still ask for more is not idle, though none of them fetched yet', async () => {
	const visit = await openPage(browser);
	try {
		await visit.goto(`${origin}/chained`);
		await visit.idle();
		expect(visit.state.js.load.map((url: string) => new URL(url).pathname)).toContain('/idle-only.js');
	} finally {
		await visit.close();
	}
}, 60_000);

test("the guard's own reads of a page are not a visitor's press, and a click is", async () => {
	const visit = await openPage(browser);
	try {
		await visit.goto(`${origin}/pressed`);
		await visit.page.evaluate(() => (globalThis as unknown as { start(): void }).start());
		await visit.idle();
		expect(visit.state.js.load.map((url: string) => new URL(url).pathname)).toContain('/idle-only.js');
		await visit.page.click('#press');
		expect(await visit.page.title()).toBe('pressed true');
	} finally {
		await visit.close();
	}
}, 60_000);

test('a script request whose headers can no longer be read, as when its page closed, leaves nothing unhandled', async () => {
	const listeners = new Map<string, Array<(value: unknown) => void>>();
	const page = {
		on: (name: string, listener: (value: unknown) => void) =>
			listeners.set(name, [...(listeners.get(name) ?? []), listener]),
		mainFrame: () => 'main',
	};
	const context = { addInitScript: async () => {}, newPage: async () => page, close: async () => {} };
	const visit = await openPage({ newContext: async () => context });
	const unhandled: unknown[] = [];
	const record = (reason: unknown) => unhandled.push(reason);
	process.on('unhandledRejection', record);
	try {
		for (const listener of listeners.get('request') ?? [])
			listener({
				url: () => 'http://fixture.local/closing.js',
				isNavigationRequest: () => false,
				frame: () => 'main',
				headerValue: () => Promise.reject(new Error('Target page, context or browser has been closed')),
			});
		await visit.close();
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(unhandled).toEqual([]);
	} finally {
		process.off('unhandledRejection', record);
	}
});
