import { promisify } from 'node:util';
import { brotliCompress, brotliDecompress, constants } from 'node:zlib';
import type { FileEncoder } from './index.ts';

const compress = promisify(brotliCompress);
const decompress = promisify(brotliDecompress);

// Types whose bytes are not compressed already; text types get their twins from the host's own precompression.
const UNCOMPRESSED_BINARY = new Set(['application/octet-stream', 'audio/wav', 'model/gltf-binary']);

/** A brotli twin the browser undoes itself, so whatever reads the file gets the original bytes. */
export const brotliTwin: FileEncoder = {
	name: 'brotli',
	version: 1,
	contentEncoding: 'br',
	accepts: (mediaType) => mediaType !== undefined && UNCOMPRESSED_BINARY.has(mediaType),
	encode: async (bytes) =>
		new Uint8Array(
			await compress(bytes, {
				params: {
					[constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
					[constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_GENERIC,
					[constants.BROTLI_PARAM_SIZE_HINT]: bytes.byteLength,
				},
			}),
		),
	decodeOriginal: async (bytes) => bytes,
	decodeCandidate: async (candidate) => new Uint8Array(await decompress(candidate)),
};
