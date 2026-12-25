import type { ContentMapper } from './mapper.ts';

type Fields = { readonly [name: string]: unknown };

const HEADER_END = '\r\n\r\n';
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Answers TypeScript's `Content-Length` framed JSON-RPC requests, handed over as they arrive. */
export function connect(
	mapper: ContentMapper,
	send: (bytes: Uint8Array) => void,
): (chunk: Uint8Array) => void {
	let pending = new Uint8Array(0);
	return (chunk) => {
		const joined = new Uint8Array(pending.length + chunk.length);
		joined.set(pending);
		joined.set(chunk, pending.length);
		pending = joined;
		for (;;) {
			const headerLength = headerEnd(pending);
			if (headerLength < 0) return;
			const bodyStart = headerLength + HEADER_END.length;
			const bodyEnd =
				bodyStart + contentLength(decoder.decode(pending.subarray(0, headerLength)));
			if (pending.length < bodyEnd) return;
			const message: unknown = JSON.parse(
				decoder.decode(pending.subarray(bodyStart, bodyEnd)),
			);
			pending = pending.slice(bodyEnd);
			const { id, method, params } = fields(message);
			if (id === undefined || id === null) continue;
			const body = encoder.encode(
				JSON.stringify({ jsonrpc: '2.0', id, ...answer(mapper, method, fields(params)) }),
			);
			send(encoder.encode(`Content-Length: ${body.length}${HEADER_END}`));
			send(body);
		}
	};
}

function answer(mapper: ContentMapper, method: unknown, params: Fields): Fields {
	try {
		switch (method) {
			case 'initialize': {
				const encodings = params.positionEncodings;
				return { result: mapper.initialize(Array.isArray(encodings) ? encodings : []) };
			}
			case 'openProject':
				return { result: mapper.openProject(params.options) };
			case 'closeProject':
				return { result: null };
			case 'transform':
				return {
					result: mapper.transform(String(params.fileName), String(params.content)),
				};
			default:
				return { error: { code: -32601, message: `Unknown method ${String(method)}` } };
		}
	} catch (error) {
		const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
		return { error: { code: -32603, message } };
	}
}

function fields(value: unknown): Fields {
	return value && typeof value === 'object' ? { ...value } : {};
}

function headerEnd(bytes: Uint8Array): number {
	for (let index = bytes.indexOf(13); index >= 0; index = bytes.indexOf(13, index + 1))
		if (bytes[index + 1] === 10 && bytes[index + 2] === 13 && bytes[index + 3] === 10)
			return index;
	return -1;
}

function contentLength(header: string): number {
	for (const line of header.split('\r\n')) {
		const [name, value] = line.split(':');
		if (name?.toLowerCase() === 'content-length') return Number(value);
	}
	throw new Error(`A message without a Content-Length header: ${header}`);
}
