import { brotliDecompressSync } from 'node:zlib';
import { describe, expect, test } from 'vitest';
import { brotliTwin } from '../src/brotli.ts';
import { DECLINED, encodeFile, encodersFor, type FileEncoder } from '../src/index.ts';

const model = (size: number) =>
	new Uint8Array(size).map((_, index) => (index % 97 < 40 ? index % 7 : (index * 31) % 251));

// Bytes with no pattern to find: a seeded generator, so the test reads the same input every run.
const noise = (size: number) => {
	let seed = 0x2545f491;
	return new Uint8Array(size).map(() => {
		seed ^= seed << 13;
		seed ^= seed >>> 17;
		seed ^= seed << 5;
		return seed & 0xff;
	});
};

describe('encoders keyed by file type', () => {
	test('a binary type that is not compressed already gets the brotli twin; compressed and text types do not', () => {
		expect(encodersFor('model/gltf-binary').map((encoder) => encoder.name)).toEqual(['brotli']);
		expect(encodersFor('audio/wav').map((encoder) => encoder.name)).toEqual(['brotli']);
		for (const mediaType of [
			'image/png',
			'image/jpeg',
			'audio/mpeg',
			'font/woff2',
			'text/plain',
			undefined,
		])
			expect(encodersFor(mediaType)).toEqual([]);
	});

	test('the brotli twin is kept when it is smaller, and decompresses to exactly the original bytes', async () => {
		const bytes = model(200_000);
		const encoded = await encodeFile(
			{ file: 'level.glb', mediaType: 'model/gltf-binary', bytes },
			brotliTwin,
		);
		if (!('bytes' in encoded)) throw new Error(`declined: ${encoded.declined}`);
		expect(encoded.contentEncoding).toBe('br');
		expect(encoded.bytes.byteLength).toBeLessThan(bytes.byteLength);
		expect(new Uint8Array(brotliDecompressSync(encoded.bytes))).toEqual(bytes);
	});

	test('the same input gives the same twin, byte for byte', async () => {
		const bytes = model(50_000);
		const [first, second] = await Promise.all(
			[0, 1].map(() =>
				encodeFile({ file: 'a.wav', mediaType: 'audio/wav', bytes }, brotliTwin),
			),
		);
		expect(first).toEqual(second);
	});

	test('a twin that is not smaller is declined and the original is kept', async () => {
		const encoded = await encodeFile(
			{ file: 'noise.bin', mediaType: 'application/octet-stream', bytes: noise(20_000) },
			brotliTwin,
		);
		expect(encoded).toEqual({ encoder: 'brotli', declined: DECLINED.notSmaller });
	});

	test('a smaller candidate that decodes to anything but the original is declined', async () => {
		const bytes = model(20_000);
		const shortened = await brotliTwin.encode(bytes.subarray(0, 19_000));
		expect(
			await encodeFile(
				{ file: 'level.glb', mediaType: 'model/gltf-binary', bytes },
				brotliTwin,
				shortened,
			),
		).toEqual({ encoder: 'brotli', declined: DECLINED.notIdentical });
		const flipped = model(20_000);
		flipped[12_345]! ^= 1;
		expect(
			await encodeFile(
				{ file: 'level.glb', mediaType: 'model/gltf-binary', bytes },
				brotliTwin,
				await brotliTwin.encode(flipped),
			),
		).toEqual({ encoder: 'brotli', declined: DECLINED.notIdentical });
	});

	test('an encoder that throws is declined with its reason, never fails the build', async () => {
		const broken: FileEncoder = {
			...brotliTwin,
			name: 'broken',
			encode: async () => {
				throw new Error('no output');
			},
		};
		expect(
			await encodeFile(
				{ file: 'level.glb', mediaType: 'model/gltf-binary', bytes: model(5000) },
				broken,
			),
		).toEqual({ encoder: 'broken', declined: `${DECLINED.failed}no output` });
	});
});
