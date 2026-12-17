import { AsyncLocalStorage } from 'node:async_hooks';
import { afterEach, expect, test } from 'vitest';
import { heard, openChanges } from '../src/changes.ts';

// What the changes hub must never do across viewers, or let one client make it do. The hub runs no load at all: it
// only tells open pages that something changed, and each page asks again through an ordinary request of its own.

const opened: AbortController[] = [];
afterEach(() => {
	for (const connection of opened.splice(0)) connection.abort();
});

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

function connect(viewer: string, client?: string, person?: string) {
	const controller = new AbortController();
	opened.push(controller);
	const response = openChanges({ viewer, signal: controller.signal, ...(client && { client }), ...(person && { person }) });
	const texts: string[] = [];
	void (async () => {
		for await (const chunk of response.body ?? []) texts.push(new TextDecoder().decode(chunk));
	})().catch(() => {});
	return { controller, texts, response };
}

test('a page that left stays forgotten: later changes send it nothing and keep nothing for it', async () => {
	const page = connect('leaver');
	await tick(20);
	page.controller.abort();
	const before = page.texts.join('');
	for (let change = 0; change < 3; change++) {
		heard({});
		await tick(300);
	}
	expect(page.texts.join('')).toBe(before);
});

test('a write starts no code that could run in the writer’s request context: it only sends a fixed signal', async () => {
	const request = new AsyncLocalStorage<string>();
	const page = await request.run('viewer-a', async () => {
		const connection = connect('a');
		await tick(300);
		return connection;
	});
	const before = page.texts.length;
	request.run('writer-x', () => heard({}));
	await tick(300);
	const signals = page.texts.slice(before).join('');
	expect(signals).toMatch(/^data: \{"v":"[\w-]+","w":\d+\}\n\n$/);
	expect(signals).not.toContain('writer-x');
});

test('a viewer that never wrote learns nothing about how many writes other viewers made', async () => {
	const once = connect('counter-1');
	const thrice = connect('counter-3');
	await tick(300);
	const [onceBefore, thriceBefore] = [once.texts.length, thrice.texts.length];
	heard({});
	await tick(300);
	const afterOne = once.texts.slice(onceBefore).join('');
	const thriceStart = thrice.texts.length;
	heard({});
	heard({});
	heard({});
	await tick(300);
	const afterThree = thrice.texts.slice(thriceStart).join('');
	const shape = (text: string) => text.replace(/"v":"[\w-]+"/g, '"v":"…"');
	expect(shape(afterThree)).toBe(shape(afterOne));
	expect(thriceBefore).toBeGreaterThan(0);
});

test('one client cannot make a change run any load on the server, however many connections it opens', async () => {
	const connections = Array.from({ length: 200 }, (_, index) => connect(`flood-viewer-${index}`, '192.0.2.7', 'one-session'));
	await tick(20);
	expect(connections.filter((connection) => connection.response.status === 503).length).toBeGreaterThan(0);
	const open = connections.filter((connection) => connection.response.status === 200);
	expect(open.length).toBeLessThan(200);
	const before = open.map((connection) => connection.texts.length);
	heard({});
	await tick(300);
	// Each open page gets one small fixed signal; no load runs here, so a write costs no server work per connection.
	for (const [index, connection] of open.entries())
		expect(connection.texts.slice(before[index]).join('')).toMatch(/^data: \{"v":"[\w-]+","w":\d+\}\n\n$/);
});
