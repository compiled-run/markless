import { afterEach, expect, test } from 'vitest';
import {
	ADDRESS_CONNECTIONS_MAX,
	answerDigest,
	askSpreadMs,
	ASKS_PER_SECOND,
	changesVersion,
	CONNECTIONS_MAX,
	heard,
	MERGE_MS,
	openChanges,
	PERSON_CONNECTIONS_MAX,
	producedVersion,
	SPREAD_MAX_MS,
} from '../src/changes.ts';
import { asksAgain } from '@markless/web/fns/changes-protocol';

const opened: AbortController[] = [];
afterEach(() => {
	for (const connection of opened.splice(0)) connection.abort();
});

type Heard = { readonly v?: string; readonly w?: number };

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

function connect(viewer: string, client?: string, person?: string) {
	const controller = new AbortController();
	opened.push(controller);
	const response = openChanges({ viewer, signal: controller.signal, ...(client && { client }), ...(person && { person }) });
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
	expect(page.messages).toEqual([{ v: changesVersion(), w: expect.any(Number) }]);
});

test('a write tells every open page that something changed, with a newer version, the spread of their asks, and no data', async () => {
	const first = connect('a');
	const second = connect('b');
	await tick(300);
	const before = changesVersion();
	heard({});
	await tick(MERGE_MS + 50);
	expect(asksAgain(before, changesVersion())).toBe(true);
	expect(first.messages.at(-1)).toEqual({ v: changesVersion(), w: expect.any(Number) });
	expect(second.messages.at(-1)).toEqual({ v: changesVersion(), w: expect.any(Number) });
});

test('a page produced after a write does not ask for it, and one produced before does', async () => {
	await tick(MERGE_MS + 50);
	const before = producedVersion();
	await tick(5);
	heard({});
	// Versions are rounded up to a quarter of a second, so a page produced within that time of a write asks once.
	await tick(300);
	const after = producedVersion();
	expect(asksAgain(before, changesVersion())).toBe(true);
	expect(asksAgain(after, changesVersion())).toBe(false);
});

test('the asks one signal causes are spread so a process answers at most its rate, up to a ceiling', () => {
	expect(askSpreadMs(1)).toBeLessThan(10);
	expect(askSpreadMs(1_000)).toBe((1_000 * 1_000) / ASKS_PER_SECOND);
	expect(askSpreadMs(CONNECTIONS_MAX)).toBe(SPREAD_MAX_MS);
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
	expect(page.messages.at(-1)).toMatchObject({ v: changesVersion() });
});

test('the page whose own save was the only write is not signalled, while every other page is', async () => {
	const saver = connect('saver');
	const other = connect('other');
	await tick(300);
	const saverBefore = saver.messages.length;
	heard({ viewer: 'saver' });
	await tick(MERGE_MS + 50);
	expect(saver.messages).toHaveLength(saverBefore);
	expect(other.messages.at(-1)).toMatchObject({ v: changesVersion() });

	await tick(300);
	heard({});
	await tick(MERGE_MS + 50);
	expect(saver.messages.at(-1)).toMatchObject({ v: changesVersion() });
});

test('many people behind one address each connect; past the bound on one address, its next connection is refused 503', async () => {
	for (let index = 0; index < ADDRESS_CONNECTIONS_MAX; index++)
		expect(connect(`behind-${index}`, '203.0.113.9', `person-${index}`).response.status).toBe(200);
	const refused = connect('behind-over', '203.0.113.9', 'person-over');
	expect(refused.response.status).toBe(503);
	expect(refused.response.headers.get('retry-after')).toBe('30');
	expect(connect('neighbour', '203.0.113.10').response.status).toBe(200);
	expect(CONNECTIONS_MAX).toBeGreaterThan(ADDRESS_CONNECTIONS_MAX);
});

test('one person’s connections are bounded wherever they come from', () => {
	for (let index = 0; index < PERSON_CONNECTIONS_MAX; index++)
		expect(connect(`tab-${index}`, `198.51.100.${index}`, 'one-person').response.status).toBe(200);
	expect(connect('tab-over', '198.51.100.250', 'one-person').response.status).toBe(503);
	expect(connect('someone-else', '198.51.100.250', 'another-person').response.status).toBe(200);
});

test('a closed connection frees its place under the bound', async () => {
	const pages = Array.from({ length: PERSON_CONNECTIONS_MAX }, (_, index) => connect(`slot-${index}`, '198.51.100.4', 'slot-person'));
	expect(connect('slot-over', '198.51.100.4', 'slot-person').response.status).toBe(503);
	pages[0]!.close();
	await tick(20);
	expect(connect('slot-again', '198.51.100.4', 'slot-person').response.status).toBe(200);
});

test('a digest names an answer by its content alone', () => {
	const open = { status: 'fulfilled', key: null, value: { job: 'open' } };
	expect(answerDigest(open)).toBe(answerDigest({ ...open }));
	expect(answerDigest(open)).not.toBe(answerDigest({ ...open, value: { job: 'closed' } }));
	expect(answerDigest(open)).toMatch(/^[\da-z]{1,11}$/);
});
