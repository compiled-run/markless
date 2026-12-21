// The encoder hook (specs/framework/15-static-assets.md section 6): each tracked file meets the encoders of its media type.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'pathe';
import type { FileEncoder } from '@markless/file-encoders';
import type { TrackedFile, TrackedFileEncoding, TrackedFilesRecord } from './tracked-files.ts';

/** A file written beside a tracked file, which the host sends in its place to a browser that accepts the encoding. */
export type EncodedTwin = { readonly fileName: string; readonly source: Uint8Array };

const ENCODED_CACHE = 'node_modules/.cache/markless/encoded';

/**
 * Runs the encoders on every tracked file and returns the record with each file's `encodedBy` and the twins to emit.
 * The encoder package loads only when the app has a tracked file, and is skipped when it is not installed.
 */
export async function encodeTrackedFiles(
	record: TrackedFilesRecord,
	bytesOf: (file: TrackedFile) => Promise<Uint8Array | undefined>,
	root: string,
): Promise<{ readonly record: TrackedFilesRecord; readonly twins: readonly EncodedTwin[] }> {
	const encoders = await import('@markless/file-encoders').catch(() => undefined);
	if (!encoders) return { record, twins: [] };
	const twins: EncodedTwin[] = [];
	const files = await Promise.all(
		record.files.map(async (file) => {
			const accepting = encoders.encodersFor(file.mediaType);
			if (!accepting.length) return file;
			const bytes = await bytesOf(file);
			if (!bytes) return file;
			const encodedBy: TrackedFileEncoding[] = [];
			for (const encoder of accepting) {
				const input = { file: file.file, mediaType: file.mediaType, bytes };
				const stored = await storedCandidate(root, encoder, bytes);
				let encoded = await encoders.encodeFile(input, encoder, stored);
				if (stored && 'declined' in encoded)
					encoded = await encoders.encodeFile(input, encoder);
				if ('declined' in encoded) {
					encodedBy.push({ encoder: encoded.encoder, declined: encoded.declined });
					continue;
				}
				if (encoded.bytes !== stored)
					await storeCandidate(root, encoder, bytes, encoded.bytes);
				const fileName = `${file.emitted}.${encoded.contentEncoding}`;
				twins.push({ fileName, source: encoded.bytes });
				encodedBy.push({
					encoder: encoded.encoder,
					contentEncoding: encoded.contentEncoding,
					emitted: fileName,
					bytes: encoded.bytes.byteLength,
				});
			}
			return { ...file, encodedBy };
		}),
	);
	return { record: { ...record, files }, twins };
}

// An encoder's output for the same bytes is stored, so an unchanged file is encoded once; the proof still runs every build.
const candidatePath = (root: string, encoder: FileEncoder, bytes: Uint8Array) =>
	join(
		root,
		ENCODED_CACHE,
		`${encoder.name}-${encoder.version}-${createHash('sha256').update(bytes).digest('base64url')}`,
	);

async function storedCandidate(root: string, encoder: FileEncoder, bytes: Uint8Array) {
	const stored = await readFile(candidatePath(root, encoder, bytes)).catch(() => undefined);
	return stored && new Uint8Array(stored);
}

async function storeCandidate(
	root: string,
	encoder: FileEncoder,
	bytes: Uint8Array,
	candidate: Uint8Array,
) {
	await mkdir(join(root, ENCODED_CACHE), { recursive: true });
	await writeFile(candidatePath(root, encoder, bytes), candidate);
}
