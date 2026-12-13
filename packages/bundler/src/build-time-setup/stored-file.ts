import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync, gzipSync } from 'node:zlib';
import {
	STORED_FILE_DELTA_PLANES,
	STORED_FILE_PLANES,
	STORED_FILE_RAW,
	storedFileLayout,
	type StoredFileTransform,
} from './stored-setup-runtime.ts';

// A transform is picked by how well a few evenly spread slices of the array compress, not the whole array.
const SAMPLE_SLICES = 4;
const SAMPLE_BYTES = 64 * 1024;
const FILE_GZIP_LEVEL = 6;
// Part of each kept file's name, so a build after the form changes never reads an older encoding.
const FORMAT = 'v1';

const ELEMENT_BYTES: Record<string, number> = {
	Float32Array: 4,
	Float64Array: 8,
	Int8Array: 1,
	Int16Array: 2,
	Int32Array: 4,
	Uint8Array: 1,
	Uint16Array: 2,
	Uint32Array: 4,
	Uint8ClampedArray: 1,
};

/**
 * A stored result as the page downloads it: each typed array's bytes in the exact, invertible form that compresses
 * best (as they are, split into byte planes, or the difference from the element before split into byte planes), the
 * whole file gzipped. Hosts send `.bin` files as they are, so these are the bytes on the wire on every host.
 */
export function encodeStoredFile(packed: Uint8Array): Uint8Array {
	const layout = storedFileLayout(packed);
	const widths = arrayWidths(layout.tree);
	const transformed = layout.spans.map(([offset, count], index) => {
		const width = widths[index]!;
		const bytes = packed.subarray(layout.start + offset, layout.start + offset + count * width);
		return best(bytes, width);
	});
	const head = new TextEncoder().encode(
		JSON.stringify({
			spans: layout.spans.map(([offset, count], index) => [offset, count, transformed[index]!.transform, widths[index]]),
			tree: layout.tree,
		}),
	);
	const start = alignTo8(4 + head.length);
	const end = layout.spans.reduce((last, [offset, count], index) => Math.max(last, offset + alignTo8(count * widths[index]!)), 0);
	const out = new Uint8Array(start + end);
	new DataView(out.buffer).setUint32(0, head.length, true);
	out.set(head, 4);
	layout.spans.forEach(([offset], index) => out.set(transformed[index]!.bytes, start + offset));
	return gzipSync(out, { level: FILE_GZIP_LEVEL });
}

/** The encoded file of a run's result, kept in the work folder by the result's hash: a rebuild encodes nothing again. */
export function storedFileOf(workDir: string, packed: Uint8Array): Uint8Array {
	const dir = join(workDir, 'wire');
	const file = join(dir, `${FORMAT}-${createHash('sha256').update(packed).digest('hex').slice(0, 32)}.bin.gz`);
	if (existsSync(file)) return readFileSync(file);
	const encoded = encodeStoredFile(packed);
	mkdirSync(dir, { recursive: true });
	writeFileSync(file, encoded);
	return encoded;
}

const alignTo8 = (bytes: number) => Math.ceil(bytes / 8) * 8;

function arrayWidths(tree: string): number[] {
	const widths: number[] = [];
	JSON.parse(tree, (_key, leaf: unknown) => {
		const tagged = leaf as { $t?: unknown; i?: number } | null;
		if (tagged && typeof tagged === 'object' && typeof tagged.$t === 'string') widths[tagged.i!] = ELEMENT_BYTES[tagged.$t]!;
		return leaf;
	});
	return widths;
}

function best(bytes: Uint8Array, width: number): { transform: StoredFileTransform; bytes: Uint8Array } {
	const options: StoredFileTransform[] =
		width === 1 ? [STORED_FILE_RAW, STORED_FILE_DELTA_PLANES] : [STORED_FILE_RAW, STORED_FILE_PLANES, STORED_FILE_DELTA_PLANES];
	if (bytes.length < SAMPLE_BYTES) return { transform: STORED_FILE_RAW, bytes };
	let chosen = { transform: STORED_FILE_RAW as StoredFileTransform, size: Infinity };
	for (const transform of options) {
		const size = sampled(bytes, width).reduce((total, slice) => total + deflateRawSync(applied(slice, width, transform), { level: 6 }).length, 0);
		if (size < chosen.size) chosen = { transform, size };
	}
	return { transform: chosen.transform, bytes: applied(bytes, width, chosen.transform) };
}

function sampled(bytes: Uint8Array, width: number): Uint8Array[] {
	const length = Math.floor(SAMPLE_BYTES / width) * width;
	const slices: Uint8Array[] = [];
	for (let slice = 0; slice < SAMPLE_SLICES; slice++) {
		const at = Math.floor(((bytes.length - length) * slice) / (SAMPLE_SLICES - 1) / width) * width;
		slices.push(bytes.subarray(at, at + length));
	}
	return slices;
}

function applied(bytes: Uint8Array, width: number, transform: StoredFileTransform): Uint8Array {
	if (transform === STORED_FILE_RAW) return bytes;
	const own = new Uint8Array(bytes);
	if (transform === STORED_FILE_DELTA_PLANES) delta(own, width);
	return planes(own, width);
}

// Each element minus the one before, lane by lane, wrapping: exact for any bit pattern, floats included.
function delta(bytes: Uint8Array, width: number) {
	const lanes = width === 1 ? bytes : width === 2 ? new Uint16Array(bytes.buffer) : new Uint32Array(bytes.buffer);
	const step = width === 8 ? 2 : 1;
	for (let index = lanes.length - 1; index >= step; index--) lanes[index] = lanes[index]! - lanes[index - step]!;
}

function planes(bytes: Uint8Array, width: number): Uint8Array {
	if (width === 1) return bytes;
	const count = bytes.length / width;
	const out = new Uint8Array(bytes.length);
	for (let plane = 0; plane < width; plane++) {
		const base = plane * count;
		for (let index = 0; index < count; index++) out[base + index] = bytes[index * width + plane]!;
	}
	return out;
}
