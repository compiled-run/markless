import { gunzipSync, constants } from 'node:zlib';
import { afterEach, expect, test } from 'vitest';
import { changesAt, heard, openChanges, recordServed, type CheckedAnswer } from '../src/changes.ts';

// What the server keeps and sends per viewer, as the number of viewers on one page grows.

const opened: AbortController[] = [];
afterEach(() => {
	for (const connection of opened.splice(0)) connection.abort();
});

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

type Hub = {
	readonly served: Map<string, Map<string, string>>;
	readonly parked: Map<string, { readonly held: Map<string, string> | undefined }>;
};
const hub = () => (globalThis as Record<symbol, Hub>)[Symbol.for('@markless/router/changes')]!;

let loads = 0;
const distinctLoad = () => `fanout-load-${loads++}`;

function answer(rows: number, mark: string): CheckedAnswer[] {
	const value = Array.from({ length: rows }, (_, index) => ({
		id: index,
		text: `row ${index} ${mark}`.padEnd(80, '.'),
	}));
	return [
		{
			graphNodeId: 'computed:list',
			snapshot: { status: 'fulfilled', key: null, value } as never,
		},
	];
}

/** A connection that keeps every chunk its body delivers, as the bytes went out. */
function connect(load: string, viewer: string, data: { current: CheckedAnswer[] }, gzip = false) {
	const at = changesAt();
	recordServed(load, at, data.current);
	const controller = new AbortController();
	opened.push(controller);
	const response = openChanges({
		load,
		viewer,
		at,
		signal: controller.signal,
		gzip,
		check: async () => data.current,
	});
	const chunks: Uint8Array[] = [];
	void (async () => {
		for await (const chunk of response.body!) chunks.push(chunk);
	})().catch(() => {});
	return { chunks, response };
}

test('what the server keeps for a page it served, and for a page that was hidden, does not grow with the answers', async () => {
	const load = distinctLoad();
	const data = { current: answer(2_000, 'first') };
	connect(load, 'hidden-later', data);
	await tick(50);
	opened.pop()!.abort();
	await tick(50);

	const kept = [...hub().served.values(), hub().parked.get('hidden-later')!.held!];
	for (const held of kept)
		for (const text of held.values()) expect(text.length).toBeLessThanOrEqual(16);
});

test('viewers that held the same answers are sent one encoding of the new ones', async () => {
	const load = distinctLoad();
	const data = { current: answer(20, 'first') };
	const viewers = ['a', 'b', 'c'].map((id) => connect(load, id, data));
	await tick(300);
	const before = viewers.map((viewer) => viewer.chunks.length);

	data.current = answer(20, 'second');
	heard({});
	await tick(300);
	const sent = viewers.map((viewer, index) =>
		viewer.chunks.slice(before[index]).filter((chunk) => chunk.length > 100),
	);
	expect(sent.map((chunks) => chunks.length)).toEqual([1, 1, 1]);
	expect(sent[1]![0]).toBe(sent[0]![0]);
	expect(sent[2]![0]).toBe(sent[0]![0]);
});

test('a shared encoding still reaches each gzip connection as its own readable gzip stream', async () => {
	const load = distinctLoad();
	const data = { current: answer(20, 'first') };
	const viewers = ['a', 'b'].map((id) => connect(load, id, data, true));
	await tick(300);
	expect(viewers[0]!.response.headers.get('content-encoding')).toBe('gzip');

	data.current = answer(20, 'second');
	heard({});
	await tick(300);
	for (const viewer of viewers) {
		const text = gunzipSync(Buffer.concat(viewer.chunks), {
			finishFlush: constants.Z_SYNC_FLUSH,
		}).toString('utf8');
		expect(text).toContain('row 19 second');
	}
});
