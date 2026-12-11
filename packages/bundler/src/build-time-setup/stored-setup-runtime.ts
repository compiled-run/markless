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
