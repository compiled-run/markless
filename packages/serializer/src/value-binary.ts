import type { SerializedRecord } from './value.ts';
import {
	GRAPH_VALUE_BINARY_PROTOCOL_VERSION,
	GRAPH_VALUE_PROTOCOL_VERSION,
} from './value-constants.ts';

export { GRAPH_VALUE_BINARY_PROTOCOL_VERSION };

export type GraphValueProtocolVersion =
	| typeof GRAPH_VALUE_PROTOCOL_VERSION
	| typeof GRAPH_VALUE_BINARY_PROTOCOL_VERSION;

export type ArrayBufferRecord = Extract<SerializedRecord, { readonly type: 'array-buffer' }>;

const CHARACTER_CHUNK = 0x8000;

type Base64Bytes = Uint8Array & { toBase64?: () => string };
type Base64Constructor = typeof Uint8Array & { fromBase64?: (text: string) => Uint8Array };

export function bytesToBase64(bytes: Uint8Array): string {
	const native = (bytes as Base64Bytes).toBase64;
	if (native) return native.call(bytes);
	let text = '';
	for (let at = 0; at < bytes.length; at += CHARACTER_CHUNK)
		text += String.fromCharCode(...bytes.subarray(at, at + CHARACTER_CHUNK));
	return btoa(text);
}

/** The bytes base64 text spells, in a buffer of exactly their length. */
export function base64ToBytes(text: string): Uint8Array {
	const native = (Uint8Array as Base64Constructor).fromBase64;
	if (native) return native(text);
	const binary = atob(text);
	const bytes = new Uint8Array(binary.length);
	for (let at = 0; at < binary.length; at++) bytes[at] = binary.charCodeAt(at);
	return bytes;
}

/** How many bytes a buffer record holds, without decoding it. */
export function arrayBufferRecordByteLength(record: ArrayBufferRecord): number {
	if ('bytes' in record) return record.bytes.length;
	if ('file' in record) return record.byteLength;
	const text = record.inline;
	const padding = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
	return (text.length / 4) * 3 - padding;
}
