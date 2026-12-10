import { createHash } from 'node:crypto';
import { afterEach, expect, test, vi } from 'vitest';
import {
	BUFFER_FILE_MIN_BYTES,
	createProtocolStatePayload,
	deserializeGraphValue,
	GRAPH_VALUE_BINARY_PROTOCOL_VERSION,
	graphPayloadWithBufferFiles,
	serializeGraphValue,
	servedStateBuffers,
	type BufferFileWriter,
	type SerializedGraphPayload,
} from '../src/index.ts';
import { decodePayloadScripts as decodeValidatedPayloadScripts } from '../src/index.ts';
import { decodePayloadScripts } from '../src/protocol-client.ts';
import { deserializeGraphValueForClient } from '../src/value-decode-client.ts';

afterEach(() => vi.unstubAllGlobals());

const readers = {
	'build-time reader': async (payload: SerializedGraphPayload) => deserializeGraphValue(payload),
	'browser reader': deserializeGraphValueForClient,
};

function encode(value: unknown): SerializedGraphPayload {
	const result = serializeGraphValue(value);
	if (!result.ok) throw new Error(result.diagnostics[0]?.message);
	return JSON.parse(JSON.stringify(result.payload)) as SerializedGraphPayload;
}

function contentFiles(): {
	readonly write: BufferFileWriter;
	readonly files: Map<string, Uint8Array>;
} {
	const files = new Map<string, Uint8Array>();
	return {
		files,
		write(bytes) {
			const digest = createHash('sha256').update(bytes).digest();
			const file = `/assets/${digest.toString('hex').slice(0, 16)}.bin`;
			files.set(file, bytes.slice());
			return { file, integrity: `sha256-${digest.toString('base64')}` };
		},
	};
}

function serveFiles(files: ReadonlyMap<string, Uint8Array>) {
	const fetched: Array<{ readonly url: string; readonly integrity?: string }> = [];
	const buffers: ArrayBuffer[] = [];
	vi.stubGlobal(
		'fetch',
		vi.fn(async (url: string, init?: RequestInit) => {
			fetched.push({ url, integrity: init?.integrity });
			const bytes = files.get(url);
			if (!bytes) return new Response(null, { status: 404 });
			const response = new Response(bytes.slice());
			const read = response.arrayBuffer.bind(response);
			response.arrayBuffer = async () => {
				const buffer = await read();
				buffers.push(buffer);
				return buffer;
			};
			return response;
		}),
	);
	return { fetched, buffers };
}

const typedArrays = {
	Int8Array: new Int8Array([-128, 0, 127]),
	Uint8Array: new Uint8Array([0, 1, 255]),
	Uint8ClampedArray: new Uint8ClampedArray([0, 128, 255]),
	Int16Array: new Int16Array([-32768, 1, 32767]),
	Uint16Array: new Uint16Array([0, 258, 65535]),
	Int32Array: new Int32Array([-2147483648, 7, 2147483647]),
	Uint32Array: new Uint32Array([0, 16909060, 4294967295]),
	Float32Array: new Float32Array([1.5, -0, Number.NaN, Infinity, 3.4028234663852886e38]),
	Float64Array: new Float64Array([Math.PI, -0, Number.NaN, -Infinity, Number.MIN_VALUE]),
	BigInt64Array: new BigInt64Array([-(2n ** 63n), 0n, 2n ** 63n - 1n]),
	BigUint64Array: new BigUint64Array([0n, 1n, 2n ** 64n - 1n]),
};

for (const [reader, read] of Object.entries(readers)) {
	test(`${reader}: every typed array kind comes back with its exact bytes`, async () => {
		const decoded = (await read(encode(typedArrays))) as typeof typedArrays;
		for (const [name, original] of Object.entries(typedArrays)) {
			const copy = decoded[name as keyof typeof typedArrays];
			expect(copy.constructor.name).toBe(name);
			expect(new Uint8Array(copy.buffer)).toEqual(new Uint8Array(original.buffer));
		}
		expect(Object.is(decoded.Float64Array[1], -0)).toBe(true);
		expect(decoded.Float32Array[2]).toBeNaN();
	});

	test(`${reader}: a bare ArrayBuffer, a DataView and empty buffers round-trip`, async () => {
		const buffer = new Uint8Array([9, 8, 7, 6]).buffer;
		const value = {
			buffer,
			view: new DataView(buffer, 1, 2),
			empty: new ArrayBuffer(0),
			emptyFloats: new Float32Array(0),
			emptyView: new DataView(new ArrayBuffer(0)),
		};
		const decoded = (await read(encode(value))) as typeof value;
		expect([...new Uint8Array(decoded.buffer)]).toEqual([9, 8, 7, 6]);
		expect(decoded.view.buffer).toBe(decoded.buffer);
		expect([decoded.view.byteOffset, decoded.view.byteLength]).toEqual([1, 2]);
		expect(decoded.empty.byteLength).toBe(0);
		expect(decoded.emptyFloats).toBeInstanceOf(Float32Array);
		expect(decoded.emptyFloats.length).toBe(0);
		expect(decoded.emptyView.byteLength).toBe(0);
	});

	test(`${reader}: views over one buffer resume as views over one buffer`, async () => {
		const buffer = new ArrayBuffer(32);
		const value = {
			heights: new Float32Array(buffer, 8, 4),
			header: new Uint32Array(buffer, 0, 2),
			raw: new DataView(buffer, 4, 20),
			again: new Uint8Array(buffer),
		};
		value.heights.set([1, 2, 3, 4]);
		value.header.set([0xdeadbeef, 7]);
		const payload = encode(value);
		expect(payload.records.filter((record) => record.type === 'array-buffer')).toHaveLength(1);
		const decoded = (await read(payload)) as typeof value;
		const shared = decoded.heights.buffer;
		for (const view of Object.values(decoded)) expect(view.buffer).toBe(shared);
		expect([decoded.heights.byteOffset, decoded.heights.length]).toEqual([8, 4]);
		expect([decoded.raw.byteOffset, decoded.raw.byteLength]).toEqual([4, 20]);
		decoded.again.fill(0, 8, 12);
		expect(decoded.heights[0]).toBe(0);
	});

	test(`${reader}: a version 1 payload, bytes as numbers, still reads`, async () => {
		const decoded = (await read({
			version: 1,
			root: { $ref: 0 },
			records: [
				{ id: 0, type: 'object', fields: [['words', { $ref: 2 }]] },
				{ id: 1, type: 'array-buffer', bytes: [1, 0, 2, 0] },
				{
					id: 2,
					type: 'typed-array',
					arrayType: 'Uint16Array',
					buffer: { $ref: 1 },
					byteOffset: 0,
					length: 2,
				},
			],
		})) as { readonly words: Uint16Array };
		expect([...new Uint8Array(decoded.words.buffer)]).toEqual([1, 0, 2, 0]);
	});

	test(`${reader}: a version it does not know is refused by name`, async () => {
		await expect(async () =>
			read({
				...encode(new Uint8Array([1])),
				version: 3,
			} as unknown as SerializedGraphPayload),
		).rejects.toThrow('MARKLESS_VALUE_PROTOCOL_VERSION_UNSUPPORTED');
	});
}

test('the bytes are stored in memory order, so a reader of either byte order gets back what was written', async () => {
	const view = new DataView(new ArrayBuffer(4));
	view.setUint16(0, 0x0102, false);
	view.setUint16(2, 0x0102, true);
	const payload = encode(view);
	const buffer = payload.records.find((record) => record.type === 'array-buffer');
	expect(buffer).toMatchObject({ inline: btoa(String.fromCharCode(1, 2, 2, 1)) });
	const decoded = (await deserializeGraphValueForClient(payload)) as DataView;
	expect(decoded.getUint16(0, false)).toBe(0x0102);
	expect(decoded.getUint16(2, true)).toBe(0x0102);
});

test('a value with no buffer keeps version 1 and its served form', () => {
	expect(encode({ when: new Date(0), tags: new Set(['a']), n: 1 })).toEqual({
		version: 1,
		root: { $ref: 0 },
		records: [
			{
				id: 0,
				type: 'object',
				fields: [
					['when', { $ref: 1 }],
					['tags', { $ref: 2 }],
					['n', 1],
				],
			},
			{ id: 1, type: 'date', value: '1970-01-01T00:00:00.000Z' },
			{ id: 2, type: 'set', values: ['a'] },
		],
	});
	expect(encode(new Uint8Array([1])).version).toBe(GRAPH_VALUE_BINARY_PROTOCOL_VERSION);
});

test('base64 inline costs 4 characters per 3 bytes, where numbers cost up to 4 per byte', () => {
	const bytes = new Uint8Array(3000).map((_, index) => (index * 151) % 256);
	const inline = JSON.stringify(encode(bytes)).length;
	const numbers = JSON.stringify([...bytes]).length;
	expect(inline).toBeLessThan(4000 + 200);
	expect(numbers / inline).toBeGreaterThan(2.5);
});

test('a buffer below the threshold stays in the page; one at it travels as its own file', () => {
	const { write, files } = contentFiles();
	const small = encode(new Uint8Array(BUFFER_FILE_MIN_BYTES - 1));
	expect(graphPayloadWithBufferFiles(small, write)).toBe(small);
	const large = graphPayloadWithBufferFiles(encode(new Uint8Array(BUFFER_FILE_MIN_BYTES)), write);
	const record = large.records.find((entry) => entry.type === 'array-buffer');
	expect(record).toEqual({
		id: 0,
		type: 'array-buffer',
		file: [...files.keys()][0],
		byteLength: BUFFER_FILE_MIN_BYTES,
		integrity: expect.stringMatching(/^sha256-/),
	});
	expect(JSON.stringify(large).length).toBeLessThan(400);
});

test('a buffer several values hold is one file', () => {
	const { write, files } = contentFiles();
	const heights = new Float32Array(BUFFER_FILE_MIN_BYTES / 4).map((_, index) => Math.sin(index));
	const state = createProtocolStatePayload({
		cells: [
			{ graphNodeId: 'state:a', name: 'a', valueKind: 'object', value: { heights } },
			{ graphNodeId: 'state:b', name: 'b', valueKind: 'object', value: heights.slice() },
		],
	});
	const served = servedStateBuffers(state, { file: write });
	expect(files.size).toBe(1);
	const [a, b] = served.cells.map((cell) =>
		(cell.value as SerializedGraphPayload).records.find(
			(record) => record.type === 'array-buffer',
		),
	);
	expect(a).toMatchObject({ file: [...files.keys()][0] });
	expect(b).toMatchObject({ file: [...files.keys()][0] });
});

test('a state payload with no buffer comes back as the same object', () => {
	const state = createProtocolStatePayload({
		cells: [{ graphNodeId: 'state:a', name: 'a', valueKind: 'object', value: { open: true } }],
	});
	expect(servedStateBuffers(state, { file: contentFiles().write })).toBe(state);
	expect(servedStateBuffers(state, { readBeforeWake: true })).toBe(state);
});

test('a page whose boot reads values before it wakes is served the version 1 form', () => {
	const state = createProtocolStatePayload({
		cells: [
			{
				graphNodeId: 'state:a',
				name: 'a',
				valueKind: 'object',
				value: new Uint16Array([258]),
			},
		],
	});
	const served = servedStateBuffers(state, { readBeforeWake: true, file: contentFiles().write });
	expect(JSON.stringify(served.cells[0]?.value)).toBe(
		'{"version":1,"root":{"$ref":1},"records":[{"id":0,"type":"array-buffer","bytes":[2,1]},{"id":1,"type":"typed-array","arrayType":"Uint16Array","buffer":{"$ref":0},"byteOffset":0,"length":1}]}',
	);
});

test('a file buffer is fetched when the value is decoded, never before, and viewed in place', async () => {
	const { write, files } = contentFiles();
	const heights = new Float32Array(BUFFER_FILE_MIN_BYTES).map((_, index) => index / 7);
	const state = servedStateBuffers(
		createProtocolStatePayload({
			cells: [
				{
					graphNodeId: 'state:land',
					name: 'land',
					valueKind: 'object',
					value: { heights },
				},
			],
		}),
		{ file: write },
	);
	const { fetched, buffers } = serveFiles(files);
	const scripts = {
		stateScript: `<script type="markless/state">${JSON.stringify(state)}</script>`,
		viewScript: `<script type="markless/view">${JSON.stringify({ version: 1, locators: [], events: [], domUpdates: [], behaviors: [], elementHandles: [], asyncBoundaries: [] })}</script>`,
	};
	const decoded = decodePayloadScripts(scripts);
	expect(fetched).toEqual([]);

	const value = (await deserializeGraphValueForClient(
		decoded.state.cells[0]!.value as SerializedGraphPayload,
	)) as { readonly heights: Float32Array };
	expect(fetched).toEqual([
		{ url: [...files.keys()][0], integrity: expect.stringMatching(/^sha256-/) },
	]);
	expect(value.heights.buffer).toBe(buffers[0]);
	expect(value.heights).toEqual(heights);
});

test('overlapping reads of one file fetch it once and each get their own buffer', async () => {
	const { write, files } = contentFiles();
	const payload = graphPayloadWithBufferFiles(
		encode(new Uint8Array(BUFFER_FILE_MIN_BYTES).fill(3)),
		write,
	);
	const { fetched } = serveFiles(files);
	const [first, second] = (await Promise.all([
		deserializeGraphValueForClient(payload),
		deserializeGraphValueForClient(payload),
	])) as [Uint8Array, Uint8Array];
	expect(fetched).toHaveLength(1);
	expect(first.buffer).not.toBe(second.buffer);
	first[0] = 9;
	expect(second[0]).toBe(3);
});

test('a file that does not hold the bytes the record names is refused', async () => {
	const { write, files } = contentFiles();
	const payload = graphPayloadWithBufferFiles(
		encode(new Uint8Array(BUFFER_FILE_MIN_BYTES)),
		write,
	);
	const file = [...files.keys()][0]!;
	files.set(file, new Uint8Array(4));
	serveFiles(files);
	await expect(deserializeGraphValueForClient(payload)).rejects.toThrow(
		'MARKLESS_VALUE_BUFFER_FILE_LENGTH',
	);
	files.delete(file);
	await expect(deserializeGraphValueForClient(payload)).rejects.toThrow(
		'MARKLESS_VALUE_BUFFER_FILE_FETCH',
	);
});

test('the build-time reader names a file buffer it cannot read', () => {
	const { write } = contentFiles();
	const payload = graphPayloadWithBufferFiles(
		encode(new Uint8Array(BUFFER_FILE_MIN_BYTES)),
		write,
	);
	expect(() => deserializeGraphValue(payload)).toThrow('MARKLESS_VALUE_BUFFER_FILE_UNREAD');
});

function servedCell(value: unknown) {
	return {
		stateScript: `<script type="markless/state">${JSON.stringify({ version: 1, cells: [{ graphNodeId: 'state:a', name: 'a', valueKind: 'object', value }], computed: [] })}</script>`,
		viewScript: `<script type="markless/view">${JSON.stringify({ version: 1, locators: [], events: [], domUpdates: [], behaviors: [], elementHandles: [], asyncBoundaries: [] })}</script>`,
	};
}

const floats = (buffer: Record<string, unknown>, version = 2, length = 2) => ({
	version,
	root: { $ref: 1 },
	records: [
		{ id: 0, type: 'array-buffer', ...buffer },
		{
			id: 1,
			type: 'typed-array',
			arrayType: 'Float32Array',
			buffer: { $ref: 0 },
			byteOffset: 0,
			length,
		},
	],
});

test('the validating reader accepts both version 2 buffer forms', () => {
	const integrity = `sha256-${'A'.repeat(43)}=`;
	for (const buffer of [{ inline: 'AAAAAAAAAAA=' }, { file: '/a.bin', byteLength: 8, integrity }])
		expect(() => decodeValidatedPayloadScripts(servedCell(floats(buffer)))).not.toThrow();
});

test.each([
	[
		'a version 1 buffer spelled the version 2 way',
		floats({ inline: 'AAAAAAAAAAA=' }, 1),
		'expected bytes array',
	],
	['text that is not base64', floats({ inline: 'not base64!' }), 'expected base64 text'],
	[
		'a file with no integrity hash',
		floats({ file: '/a.bin', byteLength: 8, integrity: 'md5-x' }),
		'expected integrity',
	],
	[
		'a view past the end of inline bytes',
		floats({ inline: 'AAAAAAAAAAA=' }, 2, 3),
		'byte range exceeds',
	],
	[
		'a view past the end of a file',
		floats({ file: '/a.bin', byteLength: 4, integrity: `sha256-${'A'.repeat(43)}=` }),
		'byte range exceeds',
	],
	['a version no reader knows', floats({ inline: 'AAAAAAAAAAA=' }, 3), 'expected version 1 or 2'],
])('the validating reader refuses %s', (_name, value, message) => {
	expect(() => decodeValidatedPayloadScripts(servedCell(value))).toThrow(message);
});

test('the browser payload reader takes version 2 envelopes and refuses later ones', () => {
	expect(() =>
		decodePayloadScripts(servedCell(floats({ inline: 'AAAAAAAAAAA=' }))),
	).not.toThrow();
	expect(() => decodePayloadScripts(servedCell(floats({ inline: 'AAAAAAAAAAA=' }, 3)))).toThrow(
		'expected version 1 or 2',
	);
});
