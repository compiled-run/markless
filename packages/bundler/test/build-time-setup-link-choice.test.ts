import { afterEach, expect, test, vi } from 'vitest';
import { encodeStoredFile } from '../src/build-time-setup/stored-file.ts';
import {
	measuredLink,
	packStoredValue,
	FIRST_LOAD_BYTES_META,
	linkWorker,
	listenForPage,
	pathTimes,
	storedByValues,
	storedInside,
	storedOrComputed,
	storedOrComputedInWorker,
	storedWhenReady,
} from '../src/build-time-setup/stored-setup-runtime.ts';

// A stored result left computable: the page reads its link from requests it already made and fetches the result only
// when that beats the work; a fetch still out when the work would have finished on the fastest machine is dropped.

const entry = (bytes: number, start: number, end: number, transferSize = bytes + 300) => ({
	transferSize,
	encodedBodySize: bytes,
	requestStart: start - 10,
	responseStart: start,
	responseEnd: end,
});
const rateOf = (entries: ReturnType<typeof entry>[]) => measuredLink(entries)?.bytesPerMs;

afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

test('the link rate is bytes over the time the link was busy, from large uncached bodies only', () => {
	expect(rateOf([])).toBeUndefined();
	expect(rateOf([entry(10_000, 20, 21)])).toBeUndefined();
	expect(rateOf([entry(500_000, 20, 120, 0)])).toBeUndefined();
	expect(rateOf([entry(500_000, 20, 120)])).toBe(5_000);
	// Two bodies sharing the link for the same 100 ms delivered 1 MB in it.
	expect(rateOf([entry(500_000, 20, 120), entry(500_000, 20, 120)])).toBe(10_000);
	// An idle gap between two bodies is not link time.
	expect(rateOf([entry(500_000, 20, 120), entry(500_000, 920, 1_020)])).toBe(5_000);
});

test('the round trip is the quickest first byte, small requests included', () => {
	const small = { ...entry(2_000, 50, 51), requestStart: 46 };
	expect(measuredLink([entry(500_000, 20, 120), small])?.roundTripMs).toBe(4);
});

test("a call that reads files over the same link pays the round trip too, so it cancels", () => {
	const link = { bytesPerMs: 1_000, roundTripMs: 40 };
	expect(pathTimes({ resultBytes: 100_000, inputBytes: 10_000, computeMs: 200, decodeMs: 0 }, link)).toEqual({
		computeMs: 250,
		fetchMs: 140,
	});
	expect(pathTimes({ resultBytes: 100_000, inputBytes: 0, computeMs: 120, decodeMs: 0 }, link)).toEqual({
		computeMs: 120,
		fetchMs: 140,
	});
});

test('unpacking the fetched file is part of fetching', () => {
	const link = { bytesPerMs: 1_000, roundTripMs: 40 };
	expect(pathTimes({ resultBytes: 100_000, inputBytes: 0, computeMs: 150, decodeMs: 30 }, link)).toEqual({
		computeMs: 150,
		fetchMs: 170,
	});
});

// Fetching wins on a link of 5,000 bytes per ms or more, once the 10 ms round trip of the entries below is paid.
const known = { resultBytes: 200_000, inputBytes: 0, computeMs: 50, decodeMs: 0 };
const stored = { heights: new Float32Array([1.5, 2.5]), name: 'stored' };
const computed = { heights: new Float32Array([1.5, 2.5]), name: 'computed' };

function stubFetch(delayMs: number) {
	const fetchCalls: string[] = [];
	vi.stubGlobal('fetch', (url: string, init: { signal: AbortSignal }) => {
		fetchCalls.push(url);
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => resolve(new Response(encodeStoredFile(packStoredValue(stored)))), delayMs);
			init.signal.addEventListener('abort', () => {
				clearTimeout(timer);
				reject(new DOMException('aborted', 'AbortError'));
			});
		});
	});
	return fetchCalls;
}

test('a link under the threshold never fetches: the call runs as written', async () => {
	const fetchCalls = stubFetch(0);
	const read = storedOrComputed('/r.bin', 'sha256-x', known, () => [entry(500_000, 0, 200)]);
	expect(await read(async () => computed)).toBe(computed);
	expect(fetchCalls).toEqual([]);
});

test('a page that has not yet timed a large request computes', async () => {
	const fetchCalls = stubFetch(0);
	const read = storedOrComputed('/r.bin', 'sha256-x', known, () => [entry(9_000, 0, 1)]);
	expect(await read(async () => computed)).toBe(computed);
	expect(fetchCalls).toEqual([]);
});

test('a link over the threshold fetches the stored result and never runs the call', async () => {
	const fetchCalls = stubFetch(5);
	const read = storedOrComputed('/r.bin', 'sha256-x', known, () => [entry(500_000, 0, 50)]);
	const compute = vi.fn(async () => computed);
	const value = (await read(compute)) as typeof stored;
	expect(value.name).toBe('stored');
	expect([...value.heights]).toEqual([1.5, 2.5]);
	expect(compute).not.toHaveBeenCalled();
	expect(fetchCalls).toEqual(['/r.bin']);
	const again = (await read(compute)) as typeof stored;
	expect(again.heights).not.toBe(value.heights);
});

test('a fetch still out when the work would have finished is dropped and the call runs', async () => {
	vi.useFakeTimers();
	stubFetch(10_000);
	const read = storedOrComputed('/r.bin', 'sha256-x', known, () => [entry(500_000, 0, 50)]);
	const value = read(async () => computed);
	await vi.advanceTimersByTimeAsync(50);
	expect(await value).toBe(computed);
});

test('a failed or tampered fetch falls back to the call', async () => {
	vi.stubGlobal('fetch', async () => {
		throw new TypeError('integrity mismatch');
	});
	const read = storedOrComputed('/r.bin', 'sha256-x', known, () => [entry(500_000, 0, 50)]);
	expect(await read(async () => computed)).toBe(computed);
});

test('a reader that loaded before any large request decides again at the call', async () => {
	const fetchCalls = stubFetch(1);
	const seen: ReturnType<typeof entry>[] = [];
	const read = storedOrComputed('/r.bin', 'sha256-x', known, () => seen);
	expect(fetchCalls).toEqual([]);
	seen.push(entry(500_000, 0, 50));
	expect(((await read(async () => computed)) as typeof stored).name).toBe('stored');
});

test("the page's first-load bytes share the link: fetching waits behind them, computing runs beside them", () => {
	const link = { bytesPerMs: 10_000, roundTripMs: 4 };
	expect(pathTimes(known, link)).toEqual({ computeMs: 50, fetchMs: 24 });
	expect(pathTimes(known, link, 300_000)).toEqual({ computeMs: 50, fetchMs: 54 });
	expect(pathTimes(known, link, 2_000_000)).toEqual({ computeMs: 200, fetchMs: 224 });
});

test('a page whose head says it loads 2 MB before its first input computes where a bare link would fetch', async () => {
	vi.stubGlobal('document', {
		querySelector: (selector: string) =>
			selector === `meta[name="${FIRST_LOAD_BYTES_META}"]` ? { getAttribute: () => '2000000' } : null,
	});
	const fetchCalls = stubFetch(5);
	const read = storedOrComputed('/r.bin', 'sha256-x', known, () => [entry(500_000, 0, 50)]);
	expect(await read(async () => computed)).toBe(computed);
	expect(fetchCalls).toEqual([]);
});

test("a worker asks the page for its link at the call: the page's link and first-load bytes decide", async () => {
	const fetchCalls = stubFetch(5);
	const fast = { link: { bytesPerMs: 10_000, roundTripMs: 10 }, pageBytes: 0 };
	const read = storedOrComputedInWorker('/r.bin', 'sha256-x', known, async () => fast);
	expect(((await read(async () => computed)) as typeof stored).name).toBe('stored');
	expect(fetchCalls).toEqual(['/r.bin']);
	for (const answer of [{ link: undefined, pageBytes: 0 }, { ...fast, pageBytes: 2_000_000 }]) {
		const compute = storedOrComputedInWorker('/r.bin', 'sha256-x', known, async () => answer);
		expect(await compute(async () => computed)).toBe(computed);
	}
	expect(fetchCalls).toEqual(['/r.bin']);
});

test('a worker no page linked decides by its own requests, as it would without the link', async () => {
	const fetchCalls = stubFetch(5);
	const own = storedOrComputedInWorker('/r.bin', 'sha256-x', known, async () => undefined, () => [entry(500_000, 0, 50)]);
	expect(((await own(async () => computed)) as typeof stored).name).toBe('stored');
	const none = storedOrComputedInWorker('/r.bin', 'sha256-x', known, async () => undefined, () => []);
	expect(await none(async () => computed)).toBe(computed);
	expect(fetchCalls).toEqual(['/r.bin']);
});

test("a linked worker's first message is the page's port, kept from app listeners; asks over it get the page's link", async () => {
	vi.stubGlobal('performance', {
		getEntriesByType: (type: string) => (type === 'resource' ? [entry(500_000, 0, 50)] : []),
	});
	const posted: { data: unknown; ports: MessagePort[] }[] = [];
	linkWorker({ postMessage: (data: unknown, ports: MessagePort[]) => posted.push({ data, ports }) } as unknown as Worker);
	const worker = new EventTarget();
	listenForPage(worker);
	const seen: unknown[] = [];
	worker.addEventListener('message', (event) => seen.push((event as MessageEvent).data));
	worker.dispatchEvent(new MessageEvent('message', { data: posted[0]!.data, ports: posted[0]!.ports }));
	worker.dispatchEvent(new MessageEvent('message', { data: { unit: 'minutes' } }));
	expect(seen).toEqual([{ unit: 'minutes' }]);
	const fetchCalls = stubFetch(5);
	const read = storedOrComputedInWorker('/r.bin', 'sha256-x', known, undefined, () => []);
	expect(((await read(async () => computed)) as typeof stored).name).toBe('stored');
	expect(fetchCalls).toEqual(['/r.bin']);
	posted[0]!.ports[0]!.close();
});

// A sync result too large to carry inline, read when ready: fetched from the moment its combination is known, used at
// the call only if it is unpacked by then. 300 KB the earlier call waits on, a 50 KB file, 40 ms of work.
const ready = { resultBytes: 50_000, computeMs: 40, decodeMs: 1, aheadBytes: 300_000 };
const linkAt = (bytesPerMs: number) => async () => ({ link: { bytesPerMs, roundTripMs: 10 }, pageBytes: 0 });
const settled = () => new Promise((done) => setTimeout(done, 20));

test('a file that arrived and unpacked before the call is used, and the call never runs; the next call gets its own copy', async () => {
	const fetchCalls = stubFetch(0);
	const read = storedWhenReady('/r.bin', 'sha256-x', ready, linkAt(5_000));
	await settled();
	const compute = vi.fn(() => computed);
	const value = read(compute) as typeof stored;
	expect(value.name).toBe('stored');
	expect(compute).not.toHaveBeenCalled();
	await settled();
	expect((read(compute) as typeof stored).heights).not.toBe(value.heights);
	expect(fetchCalls).toEqual(['/r.bin']);
});

test('a call reached before the file arrives computes at once and drops the fetch', async () => {
	const signals: AbortSignal[] = [];
	vi.stubGlobal('fetch', (_url: string, init: { signal: AbortSignal }) => {
		signals.push(init.signal);
		return new Promise(() => {});
	});
	const read = storedWhenReady('/r.bin', 'sha256-x', ready, linkAt(5_000));
	await settled();
	expect(read(() => computed)).toBe(computed);
	expect(signals.map((signal) => signal.aborted)).toEqual([true]);
});

test('a link too slow for the bytes to beat the work, or too fast for the file to arrive in the wait, never fetches', async () => {
	const fetchCalls = stubFetch(0);
	// 50 KB at 1,000 B/ms is 50 ms, over the 40 ms of work.
	const slow = storedWhenReady('/r.bin', 'sha256-x', ready, linkAt(1_000));
	// At 500,000 B/ms the 300 KB wait is 0.6 ms: the file and its unpacking do not fit in it.
	const fast = storedWhenReady('/r.bin', 'sha256-x', ready, linkAt(500_000));
	const unknown = storedWhenReady('/r.bin', 'sha256-x', ready, async () => undefined);
	await settled();
	for (const read of [slow, fast, unknown]) expect(read(() => computed)).toBe(computed);
	expect(fetchCalls).toEqual([]);
});

test("picking a combination starts later calls' readers; computing it starts the readers of calls inside it", () => {
	const started: string[] = [];
	const pick = storedByValues(
		[0],
		[],
		[
			['["a"]', [() => started.push('dress a')], [() => started.push('cover a')]],
			['["b"]', [() => started.push('dress b')], []],
		],
	);
	const land = pick((look: string) => `land ${look}`);
	expect(land('a')).toBe('land a');
	expect(land('c')).toBe('land c');
	expect(started).toEqual(['dress a', 'cover a']);
});

test('a call inside reads its stored writes into the arrays it is handed, or runs when they do not fit or nothing is ready', () => {
	const writes = { returned: 3, writes: [[[0, 'cover'], new Uint8Array([9, 9])]] };
	const ready = () => () => writes;
	const notReady = () => (compute: () => unknown) => compute();
	const inside = storedInside([['["a",true]', ready], ['["b",true]', notReady]]);
	let ran = 0;
	const fill = (made: { cover: Uint8Array }) => {
		ran++;
		made.cover.fill(1);
		return 4;
	};
	const made = { cover: new Uint8Array(2) };
	expect(inside(fill, 'a', true)(made)).toBe(3);
	expect([...made.cover]).toEqual([9, 9]);
	expect(inside(fill, 'a', true)({ cover: new Uint8Array(3) })).toBe(4);
	expect(inside(fill, 'b', true)(made)).toBe(4);
	expect(inside(fill, 'c', true)(made)).toBe(4);
	expect(ran).toBe(3);
});
