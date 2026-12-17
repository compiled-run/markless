import { AsyncLocalStorage } from 'node:async_hooks';
import { afterEach, expect, test } from 'vitest';
import { heard, hearChanges, openChanges } from '../src/changes.ts';

// What the changes channel must never do across viewers, or let one client make it do. The channel carries only a mark,
// so each of these holds because the server runs no page code for a viewer when a write lands.

const opened: AbortController[] = [];
afterEach(() => {
	for (const connection of opened.splice(0)) connection.abort();
});

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

function connect() {
	const controller = new AbortController();
	opened.push(controller);
	const response = openChanges(controller.signal);
	const events: Array<Record<string, unknown>> = [];
	void (async () => {
		let buffer = '';
		for await (const chunk of response.body!) {
			buffer += new TextDecoder().decode(chunk);
			let cut: number;
			while ((cut = buffer.indexOf('\n\n')) >= 0) {
				const data = /^data: (.*)$/m.exec(buffer.slice(0, cut))?.[1];
				buffer = buffer.slice(cut + 2);
				if (data) events.push(JSON.parse(data) as Record<string, unknown>);
			}
		}
	})().catch(() => {});
	return { controller, events };
}

test('a page that left is sent nothing at later changes', async () => {
	const page = connect();
	await tick(300);
	page.controller.abort();
	const seen = page.events.length;
	for (let change = 0; change < 3; change++) {
		heard();
		await tick(300);
	}
	expect(page.events).toHaveLength(seen);
});

test('a write runs no viewer’s code: what it sends is a mark, the same to every page, and nothing else', async () => {
	const request = new AsyncLocalStorage<string>();
	const pages = request.run('viewer-a', () => [connect(), connect()]);
	await tick(300);
	request.run('writer-x', () => heard());
	await tick(50);
	const [first, second] = pages.map((page) => page.events.at(-1));
	expect(first).toEqual(second);
	expect(Object.keys(first!).sort()).toEqual(['at', 'spread']);
});

test('a viewer learns that something was written, not how many writes or which', async () => {
	await tick(300);
	const page = connect();
	await tick(20);
	const before = page.events.length;
	for (let write = 0; write < 5; write++) heard();
	await tick(400);
	const marks = page.events.slice(before).map((event) => event.at as string);
	// The first write signals at once; the four inside its window merge into one more.
	expect(marks).toHaveLength(2);
	for (const mark of marks) expect(mark).toMatch(/^[a-z0-9]+$/);
	expect(marks[0]).not.toBe(marks[1]);
});

test('one client holding many connections makes a write run nothing on the server but the signal', async () => {
	const runs: unknown[] = [];
	const stop = hearChanges((change) => runs.push(change));
	for (let index = 0; index < 200; index++) connect();
	await tick(300);
	heard();
	await tick(50);
	stop();
	expect(runs).toHaveLength(1);
});
