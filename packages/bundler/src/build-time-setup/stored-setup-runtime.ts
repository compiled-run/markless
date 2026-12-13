// A stored result file: a 4-byte little-endian header length, a UTF-8 JSON header (array spans and the value's JSON
// tree, typed arrays by index), then each typed array's bytes, each starting on an 8-byte boundary.
type Typed =
	| Float32Array
	| Float64Array
	| Int8Array
	| Int16Array
	| Int32Array
	| Uint8Array
	| Uint16Array
	| Uint32Array
	| Uint8ClampedArray;

const TYPED_ARRAYS: Record<
	string,
	new (buffer: ArrayBuffer, offset: number, length: number) => Typed
> = {
	Float32Array,
	Float64Array,
	Int8Array,
	Int16Array,
	Int32Array,
	Uint8Array,
	Uint16Array,
	Uint32Array,
	Uint8ClampedArray,
};

const HEADER_BYTES = 4;
const alignTo8 = (bytes: number) => Math.ceil(bytes / 8) * 8;

function encodeLeaf(arrays: Typed[], value: unknown): unknown {
	if (ArrayBuffer.isView(value))
		return { $t: value.constructor.name, i: arrays.push(value as Typed) - 1 };
	if (value instanceof Map) return { $m: [...value] };
	if (value instanceof Set) return { $s: [...value] };
	if (typeof value === 'number' && !Number.isFinite(value)) return { $n: String(value) };
	if (value === undefined) return { $u: 1 };
	return value;
}

export function packStoredValue(value: unknown): Uint8Array {
	const arrays: Typed[] = [];
	const tree = JSON.stringify(value, (_key, leaf: unknown) => encodeLeaf(arrays, leaf));
	const spans: [number, number][] = [];
	let length = 0;
	for (const array of arrays) {
		spans.push([length, array.length]);
		length += alignTo8(array.byteLength);
	}
	const head = new TextEncoder().encode(JSON.stringify({ spans, tree }));
	const start = alignTo8(HEADER_BYTES + head.length);
	const out = new Uint8Array(start + length);
	new DataView(out.buffer).setUint32(0, head.length, true);
	out.set(head, HEADER_BYTES);
	arrays.forEach((array, index) =>
		out.set(
			new Uint8Array(array.buffer, array.byteOffset, array.byteLength),
			start + spans[index]![0],
		),
	);
	return out;
}

export function unpackStoredValue(buffer: ArrayBuffer): unknown {
	const headLength = new DataView(buffer).getUint32(0, true);
	const { spans, tree } = JSON.parse(
		new TextDecoder().decode(new Uint8Array(buffer, HEADER_BYTES, headLength)),
	) as {
		spans: [number, number][];
		tree: string;
	};
	const start = alignTo8(HEADER_BYTES + headLength);
	return JSON.parse(tree, (_key, leaf: unknown) => {
		if (!leaf || typeof leaf !== 'object') return leaf;
		const tagged = leaf as Record<string, unknown>;
		if (typeof tagged.$t === 'string') {
			const [offset, count] = spans[tagged.i as number]!;
			return new TYPED_ARRAYS[tagged.$t]!(buffer, start + offset, count);
		}
		if (tagged.$m) return new Map(tagged.$m as [unknown, unknown][]);
		if (tagged.$s) return new Set(tagged.$s as unknown[]);
		if (tagged.$n) return Number(tagged.$n);
		if (tagged.$u) return undefined;
		return leaf;
	});
}

/**
 * A stored result file, fetched from the moment the module that calls for it runs and checked against its hash. The first
 * caller views the fetched bytes in place; a later caller gets its own copy, so no two callers share a typed array.
 */
export function storedSetupFile(url: string, integrity: string): () => Promise<unknown> {
	const bytes = fetchStoredBytes(url, integrity);
	let viewedInPlace = false;
	return async () => {
		const buffer = await bytes;
		const own = viewedInPlace ? buffer.slice(0) : buffer;
		viewedInPlace = true;
		return unpackStoredValue(own);
	};
}

async function fetchStoredBytes(url: string, integrity: string): Promise<ArrayBuffer> {
	const response = await fetch(url, { integrity });
	if (!response.ok)
		throw new Error(`MARKLESS_BUILD_RESULT_MISSING: ${url} answered ${response.status}`);
	return response.arrayBuffer();
}

/** The stored result of a sync call, carried in the module as base64. */
export function inlineSetup(base64: string): unknown {
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);
	for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
	return unpackStoredValue(bytes.buffer);
}

// Smaller bodies arrive within a round trip or two, so their timing says more about latency than about the link.
const LINK_SAMPLE_MIN_BYTES = 64 * 1024;
const LINK_SAMPLE_RECENT = 64;

type Timed = Pick<
	PerformanceResourceTiming,
	'transferSize' | 'encodedBodySize' | 'requestStart' | 'responseStart' | 'responseEnd'
>;

export type Link = {
	/** Bytes per millisecond of time the link was busy with the page's own recent large requests. */
	readonly bytesPerMs: number;
	/** The quickest wait from asking to the first byte among those requests. */
	readonly roundTripMs: number;
};

/**
 * The link as the page's own recent requests saw it; undefined until one large enough has come over the network.
 * Requests that share the link make each look slower, so the rate errs low.
 */
export function measuredLink(entries: readonly Timed[]): Link | undefined {
	const spans: [number, number][] = [];
	let bytes = 0;
	let roundTripMs = Infinity;
	for (let index = Math.max(0, entries.length - LINK_SAMPLE_RECENT); index < entries.length; index++) {
		const entry = entries[index]!;
		if (entry.transferSize === 0 || entry.requestStart === 0) continue;
		roundTripMs = Math.min(roundTripMs, entry.responseStart - entry.requestStart);
		if (entry.encodedBodySize < LINK_SAMPLE_MIN_BYTES || entry.responseEnd <= entry.responseStart) continue;
		spans.push([entry.responseStart, entry.responseEnd]);
		bytes += entry.encodedBodySize;
	}
	if (spans.length === 0) return undefined;
	spans.sort((a, b) => a[0] - b[0]);
	let busy = 0;
	let [from, to] = spans[0]!;
	for (const [start, end] of spans) {
		if (start > to) {
			busy += to - from;
			from = start;
			to = end;
		} else if (end > to) to = end;
	}
	return { bytesPerMs: bytes / (busy + to - from), roundTripMs };
}

/** What the build knows of a stored result left computable: its bytes, the app files the call reads, and its work. */
export type StoredOrComputed = {
	readonly resultBytes: number;
	readonly inputBytes: number;
	/** The call's counted work timed at the fastest machine measured. */
	readonly computeMs: number;
};

/**
 * How long the call takes on this link, fetching its inputs first, and how long fetching its stored result takes. The
 * page's own first-load bytes share the link: a fetched result arrives after them, while the call can run beside them.
 */
export function pathTimes(known: StoredOrComputed, link: Link, pageBytes = 0) {
	const inputsMs = known.inputBytes > 0 ? link.roundTripMs + known.inputBytes / link.bytesPerMs : 0;
	return {
		computeMs: Math.max(pageBytes / link.bytesPerMs, known.computeMs + inputsMs),
		fetchMs: link.roundTripMs + (pageBytes + known.resultBytes) / link.bytesPerMs,
	};
}

/** The `<meta>` a page that reads a result left computable carries: the bytes its route loads before its first input. */
export const FIRST_LOAD_BYTES_META = 'markless-first-load-bytes';

// A worker, or a page reached by client-side navigation, has no such number for itself: 0 prices the link as free.
const documentFirstLoadBytes = (): number =>
	Number(globalThis.document?.querySelector(`meta[name="${FIRST_LOAD_BYTES_META}"]`)?.getAttribute('content')) || 0;

const pageEntries = (): Timed[] => [
	...(performance.getEntriesByType('navigation') as PerformanceResourceTiming[]),
	...(performance.getEntriesByType('resource') as PerformanceResourceTiming[]),
];

type PageLink = { readonly link: Link | undefined; readonly pageBytes: number };

/**
 * A stored result the page fetches only when, on its own link, fetching beats running the call on the fastest machine
 * measured; otherwise the call runs as written. The page decides when the reader loads, and again at a call if it had
 * not yet timed a large request. A fetch still out when the call would have finished is dropped and the call runs.
 */
export function storedOrComputed(
	url: string,
	integrity: string,
	known: StoredOrComputed,
	entries: () => readonly Timed[] = pageEntries,
	pageBytes: () => number = documentFirstLoadBytes,
): (compute: () => Promise<unknown>) => Promise<unknown> {
	const decide = () => fetchedIfQuicker(url, integrity, known, { link: measuredLink(entries()), pageBytes: pageBytes() });
	let fetched = decide();
	return readFetchedOr(async () => (fetched ??= decide()));
}

/**
 * The same choice in a Web Worker the page started, which cannot time the page's requests: at the call, it asks the page
 * for its link and first-load bytes. Only workers every page starts through `linkWorker` read their results this way.
 */
export function storedOrComputedAskingPage(
	url: string,
	integrity: string,
	known: StoredOrComputed,
	ask: () => Promise<PageLink> = askPage,
): (compute: () => Promise<unknown>) => Promise<unknown> {
	let fetched: ReturnType<typeof fetchedIfQuicker>;
	return readFetchedOr(async () => (fetched ??= fetchedIfQuicker(url, integrity, known, await ask())));
}

function fetchedIfQuicker(url: string, integrity: string, known: StoredOrComputed, { link, pageBytes }: PageLink) {
	if (!link) return undefined;
	const times = pathTimes(known, link, pageBytes);
	return times.fetchMs < times.computeMs ? fetchWithin(url, integrity, times.computeMs) : undefined;
}

function readFetchedOr(
	fetched: () => Promise<(() => Promise<ArrayBuffer | undefined>) | undefined>,
): (compute: () => Promise<unknown>) => Promise<unknown> {
	let viewedInPlace = false;
	return async (compute) => {
		const buffer = await (await fetched())?.();
		if (!buffer) return compute();
		const own = viewedInPlace ? buffer.slice(0) : buffer;
		viewedInPlace = true;
		return unpackStoredValue(own);
	};
}

// The field a worker's ask carries; the page's answer comes back over the port the ask hands it.
const LINK_ASK = 'marklessLinkAsk';

/** The page side of a worker that reads a result left computable: answers its asks for the page's link, unseen by app code. */
export function linkWorker<W extends Worker>(worker: W): W {
	worker.addEventListener('message', (event) => {
		if ((event.data as Record<string, unknown> | null | undefined)?.[LINK_ASK] !== true) return;
		event.stopImmediatePropagation();
		event.ports[0]?.postMessage({ link: measuredLink(pageEntries()), pageBytes: documentFirstLoadBytes() } satisfies PageLink);
	});
	return worker;
}

function askPage(): Promise<PageLink> {
	const { port1, port2 } = new MessageChannel();
	return new Promise((answered) => {
		port1.onmessage = (event) => {
			port1.close();
			answered(event.data as PageLink);
		};
		(globalThis as unknown as Worker).postMessage({ [LINK_ASK]: true }, [port2]);
	});
}

function fetchWithin(url: string, integrity: string, ms: number) {
	const controller = new AbortController();
	const bytes = fetch(url, { integrity, signal: controller.signal })
		.then((response) => (response.ok ? response.arrayBuffer() : undefined))
		.catch(() => undefined);
	return () => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const late = new Promise<undefined>((done) => {
			timer = setTimeout(() => {
				controller.abort();
				done(undefined);
			}, ms);
		});
		return Promise.race([bytes, late]).finally(() => clearTimeout(timer));
	};
}

type Reader = ((compute: () => unknown) => unknown) | (() => unknown);

/**
 * The stored results of one call whose arguments come from fixed sets, picked by the page's own values of those
 * arguments, after the values of the `const`s that picked the results it takes (`keys`). Each combination's reader is
 * made, and its file fetched, only when the page picks it; a combination the build did not store runs the call as written.
 */
export function storedByValues(
	indices: readonly number[],
	entries: readonly (readonly [values: string, make: () => Reader, computable: boolean])[],
): <A extends unknown[], R>(call: (...args: A) => R, ...keys: unknown[]) => (...args: A) => R {
	const byValues = new Map(entries.map(([values, make, computable]) => [values, { make, computable, read: undefined as Reader | undefined }]));
	return (call, ...keys) =>
		(...args) => {
			const stored = byValues.get(JSON.stringify([...keys, ...indices.map((index) => args[index])]));
			if (!stored) return call(...args);
			const read = (stored.read ??= stored.make());
			return (stored.computable ? read(() => call(...args)) : (read as () => unknown)()) as ReturnType<typeof call>;
		};
}
