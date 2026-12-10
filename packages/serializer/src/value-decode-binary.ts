import type { SerializedGraphPayload } from './value.ts';
import type { ValueDecodeExtensions } from './value-decode-client.ts';
import {
	base64ToBytes,
	GRAPH_VALUE_BINARY_PROTOCOL_VERSION,
	type ArrayBufferRecord,
} from './value-binary.ts';

type FileRecord = Extract<ArrayBufferRecord, { readonly file: string }>;
type FileRead = { readonly fetched: Promise<ArrayBuffer>; handedOut: boolean };

// Reads of one file that overlap share its fetch; the first takes the fetched buffer, later ones a copy made before any code runs.
const fileReadsInFlight = new Map<string, FileRead>();

/** The decoders a version 2 payload needs: each buffer record read first, by record id. */
export async function withBuffers(
	payload: SerializedGraphPayload,
	extensions: ValueDecodeExtensions | undefined,
): Promise<ValueDecodeExtensions> {
	const buffersById = await readPayloadBuffers(payload);
	return {
		recordShell: (record, shells) =>
			buffersById.get(record.id) ?? extensions?.recordShell(record, shells),
		slot: (slot) => extensions?.slot(slot),
	};
}

async function readPayloadBuffers(
	payload: SerializedGraphPayload,
): Promise<ReadonlyMap<number, ArrayBuffer>> {
	if (payload.version > GRAPH_VALUE_BINARY_PROTOCOL_VERSION)
		throw new Error(
			`MARKLESS_VALUE_PROTOCOL_VERSION_UNSUPPORTED: version ${String(payload.version)}; this reader reads up to ${String(GRAPH_VALUE_BINARY_PROTOCOL_VERSION)}.`,
		);
	const buffersById = new Map<number, ArrayBuffer>();
	const reads = payload.records.map(async (record) => {
		if (record.type !== 'array-buffer') return;
		buffersById.set(record.id, await readBuffer(record));
	});
	await Promise.all(reads);
	return buffersById;
}

async function readBuffer(record: ArrayBufferRecord): Promise<ArrayBuffer> {
	if ('bytes' in record) return new Uint8Array(record.bytes).buffer;
	if ('inline' in record) return base64ToBytes(record.inline).buffer as ArrayBuffer;
	return readFile(record);
}

async function readFile(record: FileRecord): Promise<ArrayBuffer> {
	let read = fileReadsInFlight.get(record.file);
	if (!read) {
		read = { fetched: fetchFile(record), handedOut: false };
		fileReadsInFlight.set(record.file, read);
	}
	const buffer = await read.fetched;
	if (buffer.byteLength !== record.byteLength)
		throw new Error(
			`MARKLESS_VALUE_BUFFER_FILE_LENGTH: ${record.file} holds ${String(buffer.byteLength)} bytes, expected ${String(record.byteLength)}.`,
		);
	if (read.handedOut) return buffer.slice(0);
	read.handedOut = true;
	return buffer;
}

async function fetchFile(record: FileRecord): Promise<ArrayBuffer> {
	try {
		const response = await fetch(record.file, { integrity: record.integrity });
		if (!response.ok)
			throw new Error(
				`MARKLESS_VALUE_BUFFER_FILE_FETCH: ${record.file} answered ${String(response.status)}.`,
			);
		return await response.arrayBuffer();
	} finally {
		fileReadsInFlight.delete(record.file);
	}
}
