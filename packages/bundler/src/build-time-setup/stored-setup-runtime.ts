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

const UNDEFINED = {};

export function unpackStoredValue(buffer: ArrayBuffer, layout = storedFileLayout(new Uint8Array(buffer))): unknown {
	const { spans, tree, start } = layout;
	const value = JSON.parse(tree, (_key, leaf: unknown) => {
		if (!leaf || typeof leaf !== 'object') return leaf;
		const tagged = leaf as Record<string, unknown>;
		if (typeof tagged.$t === 'string') {
			const [offset, count] = spans[tagged.i as number]!;
			return new TYPED_ARRAYS[tagged.$t]!(buffer, start + offset, count);
		}
		if (tagged.$m) return new Map(tagged.$m as [unknown, unknown][]);
		if (tagged.$s) return new Set(tagged.$s as unknown[]);
		if (tagged.$n) return Number(tagged.$n);
		if (tagged.$u) return UNDEFINED;
		// A reviver that returns undefined deletes the key, so a key holding undefined is set here, by its parent.
		for (const key in tagged) if (tagged[key] === UNDEFINED) tagged[key] = undefined;
		return leaf;
	}) as unknown;
	return value === UNDEFINED ? undefined : value;
}

/** The typed arrays' bytes as they are, split into byte planes, or each element's difference from the one before, split. */
export const STORED_FILE_RAW = 0;
export const STORED_FILE_PLANES = 1;
export const STORED_FILE_DELTA_PLANES = 2;
export type StoredFileTransform = typeof STORED_FILE_RAW | typeof STORED_FILE_PLANES | typeof STORED_FILE_DELTA_PLANES;

/** A packed value's header: each typed array's offset and length, and in a stored file its transform and element bytes. */
export type StoredFileLayout = {
	readonly spans: readonly (readonly [offset: number, count: number, transform?: StoredFileTransform, width?: number])[];
	readonly tree: string;
	readonly start: number;
};

export function storedFileLayout(bytes: Uint8Array): StoredFileLayout {
	const headLength = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
	const { spans, tree } = JSON.parse(
		new TextDecoder().decode(bytes.subarray(HEADER_BYTES, HEADER_BYTES + headLength)),
	) as Omit<StoredFileLayout, 'start'>;
	return { spans, tree, start: alignTo8(HEADER_BYTES + headLength) };
}

/** A stored file as fetched, back to the value its call returned: gunzipped, then each array's transform undone. */
export async function decodeStoredFile(file: ArrayBuffer): Promise<unknown> {
	const buffer = await new Response(
		new Blob([file]).stream().pipeThrough(new DecompressionStream('gzip')),
	).arrayBuffer();
	const layout = storedFileLayout(new Uint8Array(buffer));
	for (const [offset, count, transform, width] of layout.spans)
		if (transform && width) undone(buffer, layout.start + offset, count, width, transform === STORED_FILE_DELTA_PLANES);
	return unpackStoredValue(buffer, layout);
}

// Byte planes back into lanes of up to 4 bytes (an 8-byte element is two lanes), then each lane's running sum.
function undone(buffer: ArrayBuffer, at: number, count: number, width: number, summed: boolean) {
	const bytes = new Uint8Array(buffer, at, count * width);
	const planes = width === 1 ? bytes : bytes.slice();
	const laneWidth = Math.min(width, 4);
	const lanes =
		laneWidth === 1
			? bytes
			: laneWidth === 2
				? new Uint16Array(buffer, at, count)
				: new Uint32Array(buffer, at, (count * width) / 4);
	const step = width / laneWidth;
	for (let part = 0; part < step; part++) {
		const plane = (byte: number) => planes.subarray((part * laneWidth + byte) * count, (part * laneWidth + byte + 1) * count);
		let previous = 0;
		if (laneWidth === 4) {
			const [b0, b1, b2, b3] = [plane(0), plane(1), plane(2), plane(3)];
			for (let index = 0; index < count; index++) {
				const lane = (b0[index]! | (b1[index]! << 8) | (b2[index]! << 16) | (b3[index]! << 24)) >>> 0;
				lanes[index * step + part] = previous = summed ? (previous + lane) >>> 0 : lane;
			}
		} else if (laneWidth === 2) {
			const [b0, b1] = [plane(0), plane(1)];
			for (let index = 0; index < count; index++) {
				const lane = b0[index]! | (b1[index]! << 8);
				lanes[index] = previous = summed ? (previous + lane) & 0xffff : lane;
			}
		} else if (summed) for (let index = 0; index < count; index++) lanes[index] = previous = (previous + bytes[index]!) & 0xff;
	}
}

/**
 * A stored result file, fetched from the moment the module that calls for it runs and checked against its hash. Each
 * caller decodes its own copy, so no two callers share a typed array.
 */
export function storedSetupFile(url: string, integrity: string): () => Promise<unknown> {
	const bytes = fetchStoredBytes(url, integrity);
	return async () => decodeStoredFile(await bytes);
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
	/** Unpacking the fetched file, timed at the fastest machine measured. */
	readonly decodeMs: number;
};

/**
 * How long the call takes on this link, fetching its inputs first, and how long fetching its stored result takes. The
 * page's own first-load bytes share the link: a fetched result arrives after them, while the call can run beside them.
 */
export function pathTimes(known: StoredOrComputed, link: Link, pageBytes = 0) {
	const inputsMs = known.inputBytes > 0 ? link.roundTripMs + known.inputBytes / link.bytesPerMs : 0;
	return {
		computeMs: Math.max(pageBytes / link.bytesPerMs, known.computeMs + inputsMs),
		fetchMs: link.roundTripMs + (pageBytes + known.resultBytes) / link.bytesPerMs + known.decodeMs,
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
 * The same choice in a Web Worker, which cannot time the page's requests: at the call it asks the page that started it,
 * through `linkWorker`, for its link and first-load bytes. A worker no page linked decides by its own requests.
 */
export function storedOrComputedInWorker(
	url: string,
	integrity: string,
	known: StoredOrComputed,
	ask: () => Promise<PageLink | undefined> = askPage,
	entries: () => readonly Timed[] = pageEntries,
): (compute: () => Promise<unknown>) => Promise<unknown> {
	let fetched: ReturnType<typeof fetchedIfQuicker>;
	return readFetchedOr(
		async () =>
			(fetched ??= fetchedIfQuicker(url, integrity, known, (await ask()) ?? { link: measuredLink(entries()), pageBytes: 0 })),
	);
}

function fetchedIfQuicker(url: string, integrity: string, known: StoredOrComputed, { link, pageBytes }: PageLink) {
	if (!link) return undefined;
	const times = pathTimes(known, link, pageBytes);
	return times.fetchMs < times.computeMs ? fetchWithin(url, integrity, times.computeMs) : undefined;
}

function readFetchedOr(
	fetched: () => Promise<(() => Promise<ArrayBuffer | undefined>) | undefined>,
): (compute: () => Promise<unknown>) => Promise<unknown> {
	return async (compute) => {
		const buffer = await (await fetched())?.();
		return buffer ? decodeStoredFile(buffer) : compute();
	};
}

// The field of the first message a linked worker receives, carrying the port it asks the page through.
const LINK = 'marklessLink';
let pagePort: MessagePort | undefined;

/** The page side of a worker that reads a result left computable: hands it, before any app message, a port to ask on. */
export function linkWorker<W extends Worker>(worker: W): W {
	const { port1, port2 } = new MessageChannel();
	port1.onmessage = (event) =>
		event.ports[0]?.postMessage({ link: measuredLink(pageEntries()), pageBytes: documentFirstLoadBytes() } satisfies PageLink);
	worker.postMessage({ [LINK]: true }, [port2]);
	return worker;
}

/** In a worker, before app code listens: keeps the port a linking page sends first, unseen by app listeners. */
export function listenForPage(target: EventTarget = globalThis): void {
	target.addEventListener('message', (event) => {
		const { data, ports } = event as MessageEvent;
		if (pagePort || (data as Record<string, unknown> | null | undefined)?.[LINK] !== true || !ports[0]) return;
		event.stopImmediatePropagation();
		pagePort = ports[0];
	});
}

function askPage(): Promise<PageLink | undefined> {
	const page = pagePort;
	if (!page) return Promise.resolve(undefined);
	const { port1, port2 } = new MessageChannel();
	return new Promise((answered) => {
		port1.onmessage = (event) => {
			port1.close();
			answered(event.data as PageLink);
		};
		page.postMessage(null, [port2]);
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

/** What the build knows of a sync result read when ready: its file, unpacking, its work, and the head start it gets. */
export type StoredWhenReady = Omit<StoredOrComputed, 'inputBytes'> & {
	/** The bytes the call whose result it takes waits on, during which its file can arrive. */
	readonly aheadBytes: number;
};

/**
 * Whether to fetch a result read when ready on this link: its bytes and unpacking must take less than the work and fit
 * in the earlier call's wait, which the file lengthens by its own bytes while they share the link.
 */
export function fetchedWhenReady(known: StoredWhenReady, link: Link): boolean {
	const fileMs = known.resultBytes / link.bytesPerMs;
	return fileMs + known.decodeMs < known.computeMs && fileMs + known.decodeMs <= known.aheadBytes / link.bytesPerMs;
}

/**
 * A sync call's result too large to carry inline, fetched and unpacked from the moment its combination is known. At the
 * call the page uses it if it is unpacked by then, and otherwise drops the fetch and runs the call: it never waits.
 */
export function storedWhenReady(
	url: string,
	integrity: string,
	known: StoredWhenReady,
	link: () => Promise<PageLink | undefined> = pageLink,
): (compute: () => unknown) => unknown {
	const controller = new AbortController();
	let state: 'deciding' | 'fetching' | 'dropped' = 'deciding';
	let bytes: ArrayBuffer | undefined;
	let ready: { readonly value: unknown } | undefined;
	const unpack = (file: ArrayBuffer) =>
		decodeStoredFile(file).then(
			(value) => void (ready = { value }),
			() => undefined,
		);
	void link().then((page) => {
		if (state !== 'deciding') return;
		if (!page?.link || !fetchedWhenReady(known, page.link)) return void (state = 'dropped');
		state = 'fetching';
		return fetch(url, { integrity, signal: controller.signal })
			.then((response) => (response.ok ? response.arrayBuffer() : undefined))
			.then((file) => file && unpack((bytes = file)))
			.catch(() => undefined);
	});
	return (compute) => {
		if (ready) {
			const { value } = ready;
			// Each call gets its own value, as each call made one: the next is unpacked from the kept bytes.
			ready = undefined;
			void unpack(bytes!);
			return value;
		}
		if (!bytes) {
			state = 'dropped';
			controller.abort();
		}
		return compute();
	};
}

/** The same reader in a Web Worker, which asks the page that started it for its link. */
export function storedWhenReadyInWorker(url: string, integrity: string, known: StoredWhenReady) {
	return storedWhenReady(url, integrity, known, async () => (await askPage()) ?? { link: measuredLink(pageEntries()), pageBytes: 0 });
}

const pageLink = async (): Promise<PageLink> => ({ link: measuredLink(pageEntries()), pageBytes: 0 });

type Reader = ((compute: () => unknown) => unknown) | (() => unknown);

/**
 * The stored results of one call whose arguments come from fixed sets, picked by the page's own values of those
 * arguments, after the values of the `const`s that picked the results it takes (`keys`). Each combination's reader is
 * made, and its file fetched, only when the page picks it; a combination the build did not store runs the call as written.
 * Picking a combination also starts the readers, read when ready, of later calls that take this one's result, and,
 * when the page computes it, those of calls made inside it (`ahead`).
 */
export function storedByValues(
	indices: readonly number[],
	entries: readonly (readonly [values: string, make: () => Reader, computable: boolean])[],
	ahead: readonly (readonly [values: string, later: readonly (() => unknown)[], inside: readonly (() => unknown)[]])[] = [],
): <A extends unknown[], R>(call: (...args: A) => R, ...keys: unknown[]) => (...args: A) => R {
	const byValues = new Map(entries.map(([values, make, computable]) => [values, { make, computable, read: undefined as Reader | undefined }]));
	const starts = new Map(ahead.map(([values, later, inside]) => [values, { later, inside }]));
	return (call, ...keys) =>
		(...args) => {
			const values = JSON.stringify([...keys, ...indices.map((index) => args[index])]);
			const start = starts.get(values);
			for (const make of start?.later ?? []) make();
			const compute = () => {
				for (const make of start?.inside ?? []) make();
				return call(...args);
			};
			const stored = byValues.get(values);
			if (!stored) return compute();
			const read = (stored.read ??= stored.make());
			return (stored.computable ? read(compute) : (read as () => unknown)()) as ReturnType<typeof call>;
		};
}

const COMPUTE = Symbol();

/**
 * A call made inside a function the build ran, its results stored per the values that function was called with
 * (`params`), each read when ready. A stored result is what the call returned and the typed arrays it wrote in its
 * arguments: the page writes those values into the same arrays, or runs the call if any is missing or a different size.
 */
export function storedInside(
	entries: readonly (readonly [values: string, make: () => unknown])[],
	atLoad = false,
): <A extends unknown[], R>(call: (...args: A) => R, ...params: unknown[]) => (...args: A) => R {
	const byValues = new Map(entries);
	if (atLoad) for (const [, make] of entries) make();
	return (call, ...params) =>
		(...args) => {
			const make = byValues.get(JSON.stringify(params));
			const stored = make ? (make() as (compute: () => unknown) => unknown)(() => COMPUTE) : COMPUTE;
			if (stored !== COMPUTE && wroteInto(stored as InsideResult, args)) return (stored as InsideResult).returned as ReturnType<typeof call>;
			return call(...args);
		};
}

type InsideResult = {
	readonly returned: unknown;
	readonly writes: readonly (readonly [path: readonly (string | number)[], values: Typed])[];
};

function wroteInto({ writes }: InsideResult, args: readonly unknown[]): boolean {
	const targets = writes.map(([path, values]) => {
		let at: unknown = args;
		for (const key of path) at = (at as Record<string | number, unknown> | null | undefined)?.[key];
		return at instanceof (values.constructor as typeof Uint8Array) && (at as Typed).length === values.length ? (at as Typed) : undefined;
	});
	if (targets.some((target) => !target)) return false;
	targets.forEach((target, index) => (target as Uint8Array).set(writes[index]![1] as Uint8Array));
	return true;
}
