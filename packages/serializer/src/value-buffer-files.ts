import type { SerializedGraphPayload, SerializedRecord } from './value.ts';
import {
	arrayBufferRecordByteLength,
	base64ToBytes,
	GRAPH_VALUE_BINARY_PROTOCOL_VERSION,
} from './value-binary.ts';
import { GRAPH_VALUE_PROTOCOL_VERSION } from './value-constants.ts';
import {
	envelopesOf,
	withEnvelopes,
	type Envelope,
	type SharedRecordsState,
} from './protocol-shared-records.ts';

/** A buffer of at least this many bytes travels as a file of its own instead of inside the page. */
export const BUFFER_FILE_MIN_BYTES = 64 * 1024;

/** Where a page fetches a buffer the host wrote: a URL, and the file's `sha256-<base64>` integrity hash. */
export type BufferFile = { readonly file: string; readonly integrity: string };

/**
 * Writes one buffer's bytes as a file named by their content and says where the page fetches it.
 * The same bytes must give the same file, so a buffer several values or pages hold is stored once.
 */
export type BufferFileWriter = (bytes: Uint8Array) => BufferFile;

export type ServedBuffers = {
	/** Without a writer every buffer stays in the page. */
	readonly file?: BufferFileWriter;
	/**
	 * The page's inline boot reads cell values before the page wakes (a sync policy that reads state),
	 * and it reads buffers only in the version 1 form.
	 */
	readonly readBeforeWake?: boolean;
};

/** A state payload's buffers in the form its page is served with. A payload with no buffer comes back as it was. */
export function servedStateBuffers<T extends object>(state: T, served: ServedBuffers): T {
	const rewritten = new Map<Envelope, Envelope>();
	for (const envelope of envelopesOf(state as SharedRecordsState)) {
		const payload = envelope as unknown as SerializedGraphPayload;
		const servedPayload = servedGraphPayload(payload, served);
		if (servedPayload !== payload)
			rewritten.set(envelope, servedPayload as unknown as Envelope);
	}
	if (rewritten.size === 0) return state;
	return withEnvelopes(state, rewritten);
}

function servedGraphPayload(
	payload: SerializedGraphPayload,
	served: ServedBuffers,
): SerializedGraphPayload {
	if (payload.version !== GRAPH_VALUE_BINARY_PROTOCOL_VERSION) return payload;
	if (served.readBeforeWake) return graphPayloadWithByteNumbers(payload);
	if (served.file) return graphPayloadWithBufferFiles(payload, served.file);
	return payload;
}

/** The payload with each buffer of at least `BUFFER_FILE_MIN_BYTES` written by `write` and fetched when the value is read. */
export function graphPayloadWithBufferFiles(
	payload: SerializedGraphPayload,
	write: BufferFileWriter,
	minBytes: number = BUFFER_FILE_MIN_BYTES,
): SerializedGraphPayload {
	const records = payload.records.map((record) => recordAsFile(record, write, minBytes));
	const changed = records.some((record, index) => record !== payload.records[index]);
	if (!changed) return payload;
	return { ...payload, records };
}

function recordAsFile(
	record: SerializedRecord,
	write: BufferFileWriter,
	minBytes: number,
): SerializedRecord {
	if (record.type !== 'array-buffer' || !('inline' in record)) return record;
	const byteLength = arrayBufferRecordByteLength(record);
	if (byteLength < minBytes) return record;
	const { file, integrity } = write(base64ToBytes(record.inline));
	return { id: record.id, type: 'array-buffer', file, byteLength, integrity };
}

function graphPayloadWithByteNumbers(payload: SerializedGraphPayload): SerializedGraphPayload {
	const records = payload.records.map((record): SerializedRecord => {
		if (record.type !== 'array-buffer' || !('inline' in record)) return record;
		return { id: record.id, type: 'array-buffer', bytes: [...base64ToBytes(record.inline)] };
	});
	return { ...payload, version: GRAPH_VALUE_PROTOCOL_VERSION, records };
}
