import { gunzipSync, gzipSync } from 'node:zlib';
import { describe, expect, test } from 'vitest';
import { encodeStoredFile } from '../src/build-time-setup/stored-file.ts';
import {
	STORED_FILE_DELTA_PLANES,
	STORED_FILE_RAW,
	decodeStoredFile,
	packStoredValue,
	storedFileLayout,
} from '../src/build-time-setup/stored-setup-runtime.ts';

const CELLS = 256 * 256;

function field(make: (index: number) => number, Kind: new (length: number) => ArrayLike<number> & { [index: number]: number }) {
	const array = new Kind(CELLS);
	for (let index = 0; index < CELLS; index++) array[index] = make(index);
	return array;
}

const value = {
	heights: field((index) => 120 + 40 * Math.sin(index / 900) + Math.cos(index / 7) * 0.01, Float32Array),
	smooth: field((index) => Math.sqrt(index) * 1.5, Float64Array),
	ids: field((index) => index * 3, Uint32Array),
	kinds: field((index) => (index >> 9) & 7, Uint8Array),
	tilts: field((index) => (index % 513) - 256, Int16Array),
	odd: new Float64Array([Number.NaN, -0, Infinity, -Infinity, 5e-324, Number.MAX_VALUE, 1]),
	small: new Int8Array([1, -1, 3]),
	notes: { look: 'a', counts: [1, undefined, 3], far: Infinity, none: undefined },
};

const asBuffer = (bytes: Uint8Array) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

describe('a stored file', () => {
	const packed = packStoredValue(value);
	const file = encodeStoredFile(packed);

	test('unpacks to the exact value, every bit of every typed array', async () => {
		const back = await decodeStoredFile(asBuffer(file));
		expect(Buffer.from(packStoredValue(back))).toEqual(Buffer.from(packed));
		const odd = (back as typeof value).odd;
		expect(Object.is(odd[1], -0)).toBe(true);
		expect(Number.isNaN(odd[0])).toBe(true);
		expect(Object.keys((back as typeof value).notes)).toEqual(['look', 'counts', 'far', 'none']);
		expect(1 in (back as typeof value).notes.counts).toBe(true);
	});

	test('is the same bytes in every build of one value', () => {
		expect(Buffer.from(encodeStoredFile(packed))).toEqual(Buffer.from(file));
	});

	test('picks for each array the exact form that compresses best, and is smaller than the gzipped value', () => {
		const { spans } = storedFileLayout(gunzipSync(file));
		const forms = spans.map(([, , transform]) => transform);
		expect(forms.slice(0, 5)).toEqual(Array(5).fill(STORED_FILE_DELTA_PLANES));
		expect(forms.slice(5)).toEqual([STORED_FILE_RAW, STORED_FILE_RAW]);
		expect(file.length).toBeLessThan(gzipSync(packed).length / 2);
	});
});
