// Plays a host that calls a function: serves its files first, then calls the built app the way that host does.
import { existsSync, readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import Module from 'node:module';
import { join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';

const [by, files, entry] = process.argv.slice(2);

const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json' };

// Azure's routing file sends some addresses to the function even when a file of that name exists.
const rewritten = new Set(
	by === 'azure'
		? JSON.parse(readFileSync('staticwebapp.config.json', 'utf8')).routes.flatMap((route) =>
				route.rewrite ? [route.route] : [],
			)
		: [],
);

function fileFor(pathname) {
	if (rewritten.has(pathname)) return;
	for (const name of [pathname, `${pathname}.html`, join(pathname, 'index.html')]) {
		const file = join(resolve(files), name);
		if (existsSync(file) && statSync(file).isFile()) return file;
	}
}

async function appHandler() {
	if (by === 'files') return () => new Response('Not found', { status: 404 });
	let azure;
	if (by === 'azure') {
		// Azure's own process provides this module and receives each function the app registers.
		const host = { setProgrammingModel() {}, registerHook() {}, registerFunction: (_, handler) => (azure = handler) };
		const load = Module._load;
		Module._load = (id, ...rest) => (id === '@azure/functions-core' ? host : load(id, ...rest));
	}
	if (by === 'node-server') {
		// The server picks a fixed port, so its requests are handed to it instead.
		const listen = http.Server.prototype.listen;
		const started = new Promise((ready) => {
			http.Server.prototype.listen = function () {
				http.Server.prototype.listen = listen;
				ready((request, response) => this.emit('request', request, response));
				return this;
			};
		});
		await import(pathToFileURL(resolve(entry)).href);
		return { listener: await started };
	}
	const app = await import(pathToFileURL(resolve(entry)).href);
	if (by === 'node-handler') return { listener: app.default };
	const byHost = {
		fetch: (request) => (app.default.fetch ?? app.default)(request, {}, { waitUntil() {} }),
		lambda: async (request, url) => {
			const answer = await app.handler(
				{
					version: '2.0',
					rawPath: url.pathname,
					rawQueryString: url.search.slice(1),
					headers: { host: url.host },
					requestContext: { domainName: url.host, http: { method: request.method, path: url.pathname } },
					isBase64Encoded: false,
				},
				{},
			);
			return new Response(answer.isBase64Encoded ? Buffer.from(answer.body, 'base64') : answer.body, {
				status: answer.statusCode,
				headers: answer.headers,
			});
		},
		stormkit: async (request, url) => {
			const answer = await app.handler({ url: url.href, method: request.method, headers: { host: url.host } }, {});
			return new Response(answer.buffer ? Buffer.from(answer.buffer, 'base64') : answer.body, {
				status: answer.statusCode,
				headers: answer.headers,
			});
		},
		azure: async (request) => {
			const answer = await azure(request, {});
			return new Response(answer.body, { status: answer.status, headers: answer.headers });
		},
	};
	return byHost[by];
}

const handler = await appHandler();

const server = http.createServer(async (incoming, outgoing) => {
	const url = new URL(incoming.url, `http://${incoming.headers.host}`);
	const file = fileFor(url.pathname);
	if (file) {
		outgoing.setHeader('content-type', TYPES[file.split('.').pop()] ?? 'application/octet-stream');
		outgoing.end(readFileSync(file));
		return;
	}
	if (handler.listener) return handler.listener(incoming, outgoing);
	try {
		const body = ['GET', 'HEAD'].includes(incoming.method) ? undefined : Readable.toWeb(incoming);
		const request = new Request(url, { method: incoming.method, headers: incoming.headers, body, duplex: 'half' });
		const answer = await handler(request, url);
		outgoing.writeHead(answer.status, Object.fromEntries(answer.headers));
		// Sent on as it comes, so a page that streams from the function streams to the visitor.
		for await (const chunk of answer.body ?? []) outgoing.write(chunk);
		outgoing.end();
	} catch (error) {
		console.error(error);
		outgoing.writeHead(500).end(String(error));
	}
});
server.listen(0, '127.0.0.1', () => console.log(`Listening on: http://127.0.0.1:${server.address().port}`));
