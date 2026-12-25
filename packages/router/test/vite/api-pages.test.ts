import { createServer, type Server } from 'node:http';
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { fragmentPageUrl } from '../../src/vite/fragment-navigation.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A site whose content lives at /api/: page files in pages/api/ are pages, the files in api/
// stay endpoints, and the build stops only when one address is answered by both. An endpoint
// refuses a write the browser says another site sent.

vi.setConfig({ testTimeout: 30_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const roots: string[] = [];
let server: BuiltServer | undefined;
let browser: Browser | undefined;
let otherSite: Server | undefined;

async function app(files: Record<string, string> = {}): Promise<string> {
	const root = await mkdtemp(join(tmpdir(), 'markless-api-pages-'));
	roots.push(root);
	await cp(resolve(import.meta.dirname, '../fixtures/api-page-app'), root, { recursive: true });
	for (const [file, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	return root;
}

beforeAll(async () => {
	const root = await app();
	await buildFixture({ root });
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	browser = await launchBrowser(chromium);
}, 120_000);

afterAll(async () => {
	await browser?.close();
	otherSite?.close();
	server?.close();
	await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
});

test('a page in pages/api/ answers /api while the endpoints in api/ keep answering', async () => {
	const page = await fetch(`${server!.origin}/api`);
	expect(page.status).toBe(200);
	expect(page.headers.get('content-type')).toContain('text/html');
	expect(await page.text()).toContain('<h1>API reference</h1>');
	expect(await (await fetch(`${server!.origin}/api/x`)).json()).toEqual({ endpoint: 'x' });
	expect(await (await fetch(`${server!.origin}/api/contact`)).text()).toContain(
		'data-page="contact"',
	);
	const posted = await fetch(`${server!.origin}/api/contact`, { method: 'POST' });
	expect(await posted.json()).toEqual({ posted: true });
	expect((await fetch(`${server!.origin}/api/missing`)).status).toBe(404);
});

test('a method no endpoint answers at an endpoint address gets 405 and the methods that do', async () => {
	const at = (path: string, method: string) => fetch(`${server!.origin}${path}`, { method });
	for (const method of ['POST', 'DELETE', 'PATCH', 'OPTIONS']) {
		const refused = await at('/api/stock', method);
		expect(refused.status).toBe(405);
		expect(refused.headers.get('allow')).toBe('GET, HEAD, PUT');
	}
	const get = await at('/api/tally', 'GET');
	expect(get.status).toBe(405);
	expect(get.headers.get('allow')).toBe('POST');
	expect((await at('/api/stock', 'PUT')).status).toBe(200);
	expect((await at('/api/missing', 'POST')).status).toBe(404);
	expect((await at('/api/contact', 'GET')).status).toBe(200);
});

test('HEAD at a GET endpoint answers as GET, without a body', async () => {
	const { request } = await import('node:http');
	const head = await new Promise<{ status: number; headers: Record<string, unknown>; bytes: number }>(
		(done, fail) => {
			const sent = request(`${server!.origin}/api/stock`, { method: 'HEAD' }, (response) => {
				let bytes = 0;
				response.on('data', (chunk: Buffer) => (bytes += chunk.length));
				response.on('end', () =>
					done({ status: response.statusCode!, headers: response.headers, bytes }),
				);
			});
			sent.on('error', fail);
			sent.end();
		},
	);
	expect(head.status).toBe(200);
	expect(head.headers['x-stock']).toBe('counted');
	expect(head.headers['content-type']).toContain('application/json');
	expect(head.bytes).toBe(0);
});

test('HEAD at a GET endpoint beside a catch-all is answered by the GET endpoint, and a .query file answers QUERY', async () => {
	const answer = (name: string) =>
		`export default () => new Response('${name}', { headers: { 'x-answered-by': '${name}' } });\n`;
	const root = await app({
		'api/shop/stock.get.ts': answer('stock.get'),
		'api/shop/[...x].ts': answer('catch-all'),
		'api/shop/search.query.ts': answer('search.query'),
	});
	await buildFixture({ root });
	const built = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	const answeredBy = async (path: string, method: string) =>
		(await fetch(`${built.origin}${path}`, { method })).headers.get('x-answered-by');
	try {
		expect(await answeredBy('/api/shop/stock', 'GET')).toBe('stock.get');
		expect(await answeredBy('/api/shop/stock', 'HEAD')).toBe('stock.get');
		expect(await answeredBy('/api/shop/stock', 'DELETE')).toBe('catch-all');
		expect(await answeredBy('/api/shop/search', 'QUERY')).toBe('search.query');
		expect(await answeredBy('/api/shop/other', 'HEAD')).toBe('catch-all');
	} finally {
		await built.close();
	}
}, 120_000);

test('an address no endpoint answers stays 404 and a wrong method 405 once Nitro also routes a websocket', async () => {
	const root = await app({
		'live.ts': "export default { websocket: {}, fetch: () => new Response('live') };\n",
	});
	await buildFixture({
		root,
		nitro: { handlers: [{ route: '/live', handler: join(root, 'live.ts'), ws: true }] },
	});
	const live = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
	try {
		expect((await fetch(`${live.origin}/api/missing`)).status).toBe(404);
		const refused = await fetch(`${live.origin}/api/stock`, { method: 'DELETE' });
		expect(refused.status).toBe(405);
		expect(refused.headers.get('allow')).toBe('GET, HEAD, PUT');
	} finally {
		await live.close();
	}
}, 120_000);

test.each([undefined, { features: { websocket: true } }])(
	'a .ws endpoint file stops the build and names the file, with nitro %o',
	async (nitro) => {
		const root = await app({ 'api/live.ws.ts': 'export default {};\n' });
		await expect(buildFixture({ root, ...(nitro && { nitro }) })).rejects.toThrow(
			'Markless does not support .ws files yet, so api/live.ws.ts cannot answer websockets.',
		);
	},
	120_000,
);

test('a link to a page under /api navigates by fragment and the page resumes', async () => {
	const tab = await browser!.newPage();
	const errors: string[] = [];
	const requests: string[] = [];
	tab.on('pageerror', (error) => errors.push(String(error)));
	tab.on('request', (request) => {
		const requested = new URL(request.url());
		const fragment = fragmentPageUrl(requested);
		requests.push(`${(fragment ?? requested).pathname}${fragment ? ' fragment' : ''}`);
	});
	await tab.goto(`${server!.origin}/`);
	await tab.locator('[data-nav="api"]').click();
	await tab.waitForSelector('[data-page="api"]');
	await tab.locator('[data-open]').click();
	await expect.poll(() => tab.locator('[data-opened]').textContent()).toBe('1');
	expect(requests).toContain('/api fragment');
	expect(requests).not.toContain('/api');
	expect(errors).toEqual([]);
	await tab.close();
});

test('the build stops when a page and an endpoint answer one address', async () => {
	const root = await app({
		'api/index.ts': 'export default function index() {\n\treturn Response.json({});\n}\n',
	});
	await expect(buildFixture({ root })).rejects.toThrow(
		'Route conflict: /api is answered by both a page and an endpoint:\n- pages/api/index.tsrx\n- api/index.ts',
	);
});

test('an endpoint refuses a write the browser marks cross-site and accepts its own site and servers', async () => {
	const origin = server!.origin;
	const send = (method: string, headers: Record<string, string> = {}, path = '/api/x') =>
		fetch(`${origin}${path}`, { method, headers });
	for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
		for (const site of ['cross-site', 'same-site']) {
			const refused = await send(method, { 'sec-fetch-site': site, origin: 'https://evil.example' });
			expect(refused.status).toBe(403);
			expect((await refused.text()).startsWith('MARKLESS_ROUTER_CROSS_SITE_WRITE_REFUSED: ')).toBe(true);
		}
		expect((await send(method, { 'sec-fetch-site': 'same-origin', origin })).status).toBe(200);
		expect((await send(method, { 'sec-fetch-site': 'none' })).status).toBe(200);
		expect((await send(method, { origin: 'https://evil.example' })).status).toBe(403);
		expect((await send(method, { origin })).status).toBe(200);
		expect((await send(method)).status).toBe(200);
	}
	for (const method of ['GET', 'HEAD', 'OPTIONS'])
		expect(
			(await send(method, { 'sec-fetch-site': 'cross-site', origin: 'https://evil.example' })).status,
		).toBe(200);
});

test('a cached endpoint refuses a cross-site write too', async () => {
	const accepted = await fetch(`${server!.origin}/api/tally`, { method: 'POST' });
	expect(accepted.status).toBe(200);
	const refused = await fetch(`${server!.origin}/api/tally`, {
		method: 'POST',
		headers: { 'sec-fetch-site': 'cross-site', origin: 'https://evil.example' },
	});
	expect(refused.status).toBe(403);
});

test('a form on one of the app pages posts to an endpoint with JavaScript off', async () => {
	const context = await browser!.newContext({ javaScriptEnabled: false });
	const tab = await context.newPage();
	await tab.goto(`${server!.origin}/api/contact`);
	const [response] = await Promise.all([
		tab.waitForResponse((response) => response.request().method() === 'POST'),
		tab.getByRole('button', { name: 'Send' }).click(),
	]);
	expect(response.status()).toBe(200);
	expect(await response.json()).toEqual({ posted: true });
	await context.close();
});

test('a form on another site that posts to an endpoint is refused', async () => {
	const target = `${server!.origin}/api/contact`;
	otherSite = createServer((_request, response) => {
		response.setHeader('content-type', 'text/html');
		response.end(
			`<form method="post" action="${target}"><input name="note" value="x"><button>Send</button></form>`,
		);
	});
	await new Promise<void>((listening) => otherSite!.listen(0, 'localhost', listening));
	const { port } = otherSite.address() as { port: number };
	const tab = await browser!.newPage();
	await tab.goto(`http://localhost:${port}/`);
	const [response] = await Promise.all([
		tab.waitForResponse((response) => response.url() === target),
		tab.getByRole('button', { name: 'Send' }).click(),
	]);
	expect((await response.request().allHeaders())['sec-fetch-site']).toBe('cross-site');
	expect(response.status()).toBe(403);
	await tab.close();
});
