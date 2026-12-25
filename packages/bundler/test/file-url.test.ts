import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { expect, test } from 'vitest';
import { yieldToEventLoop } from '../src/event-loop.ts';
import { filePathFrom, fileUrlFor } from '../src/file-url.ts';

const PATHS = [
	'/app/pages/index.js',
	'/app/pages/[slug]/a b.js',
	'/app/50%/100%25.js',
	'/app/what?/c#/d.js',
	'/app/back\\slash/tab\t/line\nreturn\r.js',
	'/app/é/日本/😀.js',
	"/app/~!@$&'()*+,;=:|^`{}\"<>.js",
];

test('a file URL round-trips and names the same file Node says it does', () => {
	for (const path of PATHS) {
		expect(fileURLToPath(fileUrlFor(path)), path).toBe(path);
		expect(filePathFrom(fileUrlFor(path)), path).toBe(path);
		expect(filePathFrom(pathToFileURL(path).href), path).toBe(path);
	}
});

test('a drive path keeps its drive', () => {
	expect(fileUrlFor('C:/app/a b.js')).toBe('file:///C:/app/a%20b.js');
	expect(filePathFrom('file:///C:/app/a%20b.js')).toBe('C:/app/a b.js');
});

test('a chain of compiles that yields between modules lets a waiting request in', async () => {
	const server = createServer((_request, response) => response.end('served'));
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	try {
		const { port } = server.address() as AddressInfo;
		let answered = false;
		const answer = fetch(`http://127.0.0.1:${port}/`).then(() => (answered = true));
		let turns = 0;
		while (!answered && turns < 100_000) {
			await yieldToEventLoop();
			turns++;
		}
		expect(answered).toBe(true);
		await answer;
	} finally {
		server.closeAllConnections();
		await new Promise((resolve) => server.close(resolve));
	}
});
