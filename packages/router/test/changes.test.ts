import { afterEach, expect, test } from 'vitest';
import { answerDigest, changesVersion, CONNECTIONS_MAX, CLIENT_CONNECTIONS_MAX, heard, openChanges } from '../src/changes.ts';

const opened: AbortController[] = [];
afterEach(() => {
	for (const connection of opened.splice(0)) connection.abort();
});

type Heard = { readonly v?: string; readonly at?: number };

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

function connect(viewer: string, client?: string) {
	const controller = new AbortController();
	opened.push(controller);
	const response = openChanges({ viewer, signal: controller.signal, ...(client && { client }) });
	const messages: Heard[] = [];
	const raw: string[] = [];
	void (async () => {
		let buffer = '';
		for await (const chunk of response.body ?? []) {
			buffer += new TextDecoder().decode(chunk);
			raw.push(new TextDecoder().decode(chunk));
			let cut: number;
			while ((cut = buffer.indexOf('\n\n')) >= 0) {
				const data = buffer
					.slice(0, cut)
					.split('\n')
					.filter((line) => line.startsWith('data: '))
					.map((line) => line.slice(6))
					.join('');
				buffer = buffer.slice(cut + 2);
				if (data) messages.push(JSON.parse(data) as Heard);
			}
		}
	})().catch(() => {});
	return { messages, raw, response, close: () => controller.abort() };
}

test('a connection hears the current version at once, and nothing else', async () => {
	const page = connect('a');
	await tick(20);
	expect(page.response.headers.get('content-type')).toBe('text/event-stream');
	expect(page.messages).toEqual([{ v: changesVersion(), at: expect.any(Number) }]);
});

test('a write tells every open page that something changed, with a new opaque version and no data', async () => {
	const first = connect('a');
	const second = connect('b');
	await tick(300);
	const before = changesVersion();
	heard({});
	await tick(20);
	expect(changesVersion()).not.toBe(before);
	expect(first.messages.at(-1)).toEqual({ v: changesVersion(), at: expect.any(Number) });
	expect(second.messages.at(-1)).toEqual({ v: changesVersion(), at: expect.any(Number) });
});

test('writes heard in one turn send one signal', async () => {
	const page = connect('a');
	await tick(300);
	const before = page.messages.length;
	for (let write = 0; write < 50; write++) heard({});
	await tick(400);
	expect(page.messages.length - before).toBe(1);
});

test('a burst spread over a second sends at most four signals a second, and the last write is signalled', async () => {
	const page = connect('a');
	await tick(300);
	const before = page.messages.length;
	for (let write = 0; write < 50; write++) {
		heard({});
		await tick(20);
	}
	await tick(400);
	expect(page.messages.length - before).toBeLessThanOrEqual(6);
	expect(page.messages.at(-1)).toEqual({ v: changesVersion(), at: expect.any(Number) });
});

test('the page whose own save was the only write is not signalled, while every other page is', async () => {
	const saver = connect('saver');
	const other = connect('other');
	await tick(300);
	const saverBefore = saver.messages.length;
	heard({ viewer: 'saver' });
	await tick(20);
	expect(saver.messages).toHaveLength(saverBefore);
	expect(other.messages.at(-1)).toEqual({ v: changesVersion(), at: expect.any(Number) });

	await tick(300);
	heard({});
	await tick(20);
	expect(saver.messages.at(-1)).toEqual({ v: changesVersion(), at: expect.any(Number) });
});

test('past the bound on one client’s connections, its next connection is refused 503 while other clients connect', async () => {
	for (let index = 0; index < CLIENT_CONNECTIONS_MAX; index++)
		expect(connect(`flood-${index}`, '203.0.113.9').response.status).toBe(200);
	const refused = connect('flood-over', '203.0.113.9');
	expect(refused.response.status).toBe(503);
	expect(refused.response.headers.get('retry-after')).toBe('30');
	expect(connect('neighbour', '203.0.113.10').response.status).toBe(200);
	expect(CONNECTIONS_MAX).toBeGreaterThan(CLIENT_CONNECTIONS_MAX);
});

test('a closed connection frees its place under the bound', async () => {
	const pages = Array.from({ length: CLIENT_CONNECTIONS_MAX }, (_, index) => connect(`slot-${index}`, '198.51.100.4'));
	expect(connect('slot-over', '198.51.100.4').response.status).toBe(503);
	pages[0]!.close();
	await tick(20);
	expect(connect('slot-again', '198.51.100.4').response.status).toBe(200);
});

test('a digest names an answer by its content alone', () => {
	const open = { status: 'fulfilled', key: null, value: { job: 'open' } };
	expect(answerDigest(open)).toBe(answerDigest({ ...open }));
	expect(answerDigest(open)).not.toBe(answerDigest({ ...open, value: { job: 'closed' } }));
	expect(answerDigest(open)).toMatch(/^[\da-z]{1,11}$/);
});
