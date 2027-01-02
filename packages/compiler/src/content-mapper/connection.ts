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
	let pending: Uint8Array = new Uint8Array(0);
	let answered = Promise.resolve();
	return (chunk) => {
		pending = pending.length > 0 ? joined(pending, chunk) : chunk;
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
			pending = pending.subarray(bodyEnd);
			const { id, method, params } = fields(message);
			if (id === undefined || id === null) continue;
			answered = answered.then(async () => {
				const reply = await answer(mapper, method, fields(params));
				const body = encoder.encode(
					`{"jsonrpc":"2.0","id":${JSON.stringify(id)},${reply}}`,
				);
				send(joined(encoder.encode(`Content-Length: ${body.length}${HEADER_END}`), body));
			});
		}
	};
}

function joined(first: Uint8Array, second: Uint8Array): Uint8Array {
	const both = new Uint8Array(first.length + second.length);
	both.set(first);
	both.set(second, first.length);
	return both;
}

async function answer(mapper: ContentMapper, method: unknown, params: Fields): Promise<string> {
	const result = (value: object | null) => `"result":${JSON.stringify(value)}`;
	const failure = (code: number, message: string) =>
		`"error":${JSON.stringify({ code, message })}`;
	try {
		switch (method) {
			case 'initialize': {
				const encodings = params.positionEncodings;
				return result(mapper.initialize(Array.isArray(encodings) ? encodings : []));
			}
			case 'openProject':
				return result(
					mapper.openProject({
						handle: String(params.projectHandle),
						configFile: String(params.configFileName ?? ''),
						compilerOptions: params.compilerOptions,
						options: params.options,
					}),
				);
			case 'closeProject':
				mapper.closeProject(String(params.projectHandle));
				return result(null);
			case 'transform':
				return `"result":${await mapper.answer(
					String(params.fileName),
					String(params.content),
					String(params.projectHandle),
				)}`;
			default:
				return failure(-32601, `Unknown method ${String(method)}`);
		}
	} catch (error) {
		return failure(
			-32603,
			error instanceof Error ? (error.stack ?? error.message) : String(error),
		);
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
