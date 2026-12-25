import { createServer as createHttpServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, beforeAll, expect, test } from 'vitest';

const fixture = fileURLToPath(new URL('../../fixtures/router-app/', import.meta.url));

let target: Server;
let dev: ViteDevServer;
let origin: string;

const listening = (server: Server) =>
	new Promise<number>((done) =>
		server.listen(0, '127.0.0.1', () => done((server.address() as AddressInfo).port)),
	);

beforeAll(async () => {
	target = createHttpServer((req, res) => {
		res.setHeader('content-type', 'application/json');
		res.end(JSON.stringify({ from: 'target', method: req.method, url: req.url }));
	});
	const targetOrigin = `http://127.0.0.1:${await listening(target)}`;
	dev = await createServer({
		root: fixture,
		configFile: `${fixture}vite.config.ts`,
		logLevel: 'silent',
		server: {
			host: '127.0.0.1',
			port: 0,
			strictPort: false,
			ws: false,
			watch: null,
			proxy: {
				'/api': targetOrigin,
				'^/feeds/[a-z]+$': { target: targetOrigin, changeOrigin: true },
			},
		},
	});
	await dev.listen();
	origin = `http://127.0.0.1:${(dev.httpServer!.address() as AddressInfo).port}`;
	// The first page also waits for the server's first compile.
	await (await fetch(`${origin}/`, { headers: { accept: 'text/html' } })).text();
}, 120_000);

afterAll(async () => {
	await dev?.close();
	await new Promise((done) => target?.close(done));
});

test('a path under a server.proxy prefix key reaches the proxy target, not the router', async () => {
	const get = await fetch(`${origin}/api/session?x=1`);
	expect(get.status).toBe(200);
	expect(await get.json()).toEqual({ from: 'target', method: 'GET', url: '/api/session?x=1' });

	const post = await fetch(`${origin}/api/messages`, { method: 'POST', body: '{}' });
	expect(await post.json()).toEqual({ from: 'target', method: 'POST', url: '/api/messages' });
});

test('a path matching a ^ regular-expression server.proxy key reaches the proxy target', async () => {
	const res = await fetch(`${origin}/feeds/latest`);
	expect(await res.json()).toEqual({ from: 'target', method: 'GET', url: '/feeds/latest' });
});

test('paths outside every server.proxy key stay with the router', async () => {
	const page = await fetch(`${origin}/`, { headers: { accept: 'text/html' } });
	expect(page.status).toBe(200);
	expect(page.headers.get('content-type')).toMatch(/text\/html/);

	const missing = await fetch(`${origin}/feeds/latest/more`, { headers: { accept: 'text/html' } });
	expect(missing.status).toBe(404);
	expect(missing.headers.get('content-type')).toMatch(/text\/html/);
});
