// Build-time encoders keyed by media type (specs/framework/15-static-assets.md section 6); nothing here ships to a page.
import { brotliTwin } from './brotli.ts';

/** A file the build owns: its source path, media type and bytes. */
export type FileToEncode = {
	readonly file: string;
	readonly mediaType: string | undefined;
	readonly bytes: Uint8Array;
};

/**
 * One way to send a file in fewer bytes. `decodeOriginal` and `decodeCandidate` give what the page ends up with from
 * each form (bytes, pixels or samples); the candidate is kept only when the two are equal in every byte.
 */
export type FileEncoder = {
	readonly name: string;
	/** Bumped whenever the encoder's output for the same input can change, so stored results are not reused. */
	readonly version: number;
	/** A twin is sent in place of the file to a browser that accepts its content encoding; the file itself is unchanged. */
	readonly contentEncoding: 'br';
	readonly accepts: (mediaType: string | undefined) => boolean;
	readonly encode: (bytes: Uint8Array) => Promise<Uint8Array>;
	readonly decodeOriginal: (bytes: Uint8Array) => Promise<Uint8Array>;
	readonly decodeCandidate: (candidate: Uint8Array) => Promise<Uint8Array>;
};

export type FileEncoding =
	| {
			readonly encoder: string;
			readonly contentEncoding: 'br';
			readonly bytes: Uint8Array;
	  }
	| { readonly encoder: string; readonly declined: string };

export const FILE_ENCODERS: readonly FileEncoder[] = [brotliTwin];

export const DECLINED = {
	notIdentical: 'decoded result differs from the original',
	notSmaller: 'not smaller than the original',
	failed: 'encoder failed: ',
} as const;

/** The encoders that take a file of this media type. */
export function encodersFor(
	mediaType: string | undefined,
	encoders: readonly FileEncoder[] = FILE_ENCODERS,
): FileEncoder[] {
	return encoders.filter((encoder) => encoder.accepts(mediaType));
}

/** Runs one encoder and keeps its output only when it decodes to exactly what the original decodes to and is smaller. */
export async function encodeFile(
	file: FileToEncode,
	encoder: FileEncoder,
	candidate?: Uint8Array,
): Promise<FileEncoding> {
	try {
		const bytes = candidate ?? (await encoder.encode(file.bytes));
		if (bytes.byteLength >= file.bytes.byteLength)
			return { encoder: encoder.name, declined: DECLINED.notSmaller };
		const [original, decoded] = await Promise.all([
			encoder.decodeOriginal(file.bytes),
			encoder.decodeCandidate(bytes),
		]);
		if (!sameBytes(original, decoded))
			return { encoder: encoder.name, declined: DECLINED.notIdentical };
		return { encoder: encoder.name, contentEncoding: encoder.contentEncoding, bytes };
	} catch (error) {
		return {
			encoder: encoder.name,
			declined: `${DECLINED.failed}${error instanceof Error ? error.message : String(error)}`,
		};
	}
}

export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
	if (a.byteLength !== b.byteLength) return false;
	for (let index = 0; index < a.byteLength; index++) if (a[index] !== b[index]) return false;
	return true;
}
