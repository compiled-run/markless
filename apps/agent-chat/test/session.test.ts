import assert from 'node:assert/strict';
import { createServer, type RequestListener } from 'node:http';
import { test } from 'node:test';
import { linkToken, readSession } from '../lib/session.ts';

async function serving(answer: RequestListener, ask: (origin: string) => Promise<void>) {
	const server = createServer(answer);
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	const { port } = server.address() as { port: number };
	try {
		await ask(`http://127.0.0.1:${port}`);
	} finally {
		server.closeAllConnections();
		server.close();
	}
}
const says = (authenticated: boolean): RequestListener => (_, response) => response.end(JSON.stringify({ authenticated }));

test('a browser the server knows is paired, any other is not', async () => {
	await serving(says(true), async (origin) => assert.equal(await readSession(origin), 'paired'));
	await serving(says(false), async (origin) => assert.equal(await readSession(origin), 'unpaired'));
});

test('a server that starts late is waited for', async () => {
	let asked = 0;
	const late: RequestListener = (request, response) => {
		asked++;
		if (asked === 1) return void request.socket.destroy();
		if (asked === 2) return void response.writeHead(503).end();
		says(true)(request, response);
	};
	await serving(late, async (origin) => assert.equal(await readSession(origin), 'paired'));
	assert.equal(asked, 3);
});

test('no answer, a silent server and an error are all told as unreachable', async () => {
	assert.equal(await readSession('http://127.0.0.1:1', 700), 'unreachable');
	await serving(() => {}, async (origin) => assert.equal(await readSession(origin, 700), 'unreachable'));
	await serving((_, response) => void response.writeHead(500).end(), async (origin) => assert.equal(await readSession(origin), 'unreachable'));
});

test('a pairing link carries its token behind the #', () => {
	assert.equal(linkToken('#token=abc-1'), 'abc-1');
	assert.equal(linkToken('#other=1'), '');
	assert.equal(linkToken(''), '');
});
