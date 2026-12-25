import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { Duplex } from 'node:stream';
import type { NativeFormPart } from '@markless/serializer';
import { ECHO_SERVER_PORT } from '../../../proofs/ladder.ts';

/** The processes with a TCP socket on a local port, listening or connected, as `lsof` or `ss` names them. */
function portHolder(port: number): string {
	const probes: Array<[string, string[]]> = [
		['lsof', ['-nP', `-iTCP:${port}`]],
		['ss', ['-Htanp', `sport = :${port}`]],
	];
	for (const [command, args] of probes) {
		try {
			const found = execFileSync(command, args, {
				encoding: 'utf8',
				stdio: ['ignore', 'pipe', 'ignore'],
			}).trim();
			if (found) return found;
		} catch {}
	}
	return 'a process neither lsof nor ss could name';
}

/** One request the echo server answered, as the test reads it back. */
export type EchoRequest = {
	readonly method: string;
	readonly url: string;
	readonly contentType: string | null;
	readonly body: string;
};

/**
 * A FormData body as a host sends it, multipart/form-data with `boundary`: each text entry, and each file with its
 * filename and type, its text from `read` for a file a picker chose (by the host's reference) or its own text.
 */
export function multipartText(
	form: NativeFormPart[] | ReadonlyArray<NativeFormPart>,
	boundary: string,
	read: (ref: string) => string,
): string {
	const parts = form.map(([name, value]) =>
		typeof value === 'string'
			? `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`
			: `--${boundary}\r\nContent-Disposition: form-data; name="${name}"; filename="${value.name}"\r\nContent-Type: ${value.type || 'application/octet-stream'}\r\n\r\n${value.ref === undefined ? (value.text ?? '') : read(value.ref)}\r\n`,
	);
	return `${parts.join('')}--${boundary}--\r\n`;
}

/** What the server answers a request with: the request, read back. */
export const echoText = (request: EchoRequest): string =>
	`${request.method} ${request.url} ${request.contentType ?? '-'} ${request.body}`;

/** Where the echo server keeps a cookie session (rung J71): it signs in and out by `Set-Cookie`, and says which cookie came. */
export const COOKIE_PATHS = '/j71/';

/**
 * The echo server's answer to a request under `COOKIE_PATHS`, given the `Cookie` it carried: `login` sets the session
 * cookie, `logout` deletes it (`Max-Age=0`), and `me` names the cookie that came, or `none`. Undefined for another path.
 */
export function cookieAnswer(
	path: string,
	cookie: string | undefined,
): { readonly setCookie?: string; readonly body: string } | undefined {
	if (!path.startsWith(COOKIE_PATHS)) return undefined;
	const name = path.slice(COOKIE_PATHS.length);
	if (name === 'login') return { setCookie: 'session=j71; Path=/; HttpOnly', body: 'signed in' };
	if (name === 'logout') return { setCookie: 'session=; Path=/; Max-Age=0', body: 'signed out' };
	return { body: `cookie: ${cookie || 'none'}` };
}

/** The path whose WebSocket handshake the echo server turns away (403), so the page's socket fails. */
export const REFUSED_SOCKET_PATH = '/j65-refused';

/** The subprotocol the echo server picks from those a socket offers: the last one, so a host that sends only the first is seen. */
export const chosenProtocol = (offered: ReadonlyArray<string>): string => offered.at(-1) ?? '';

/**
 * What the echo server's socket answers a text message with: `{ type: 'echo', text }` back as it came, for
 * `{ type: 'push', count }` that many `{ type: 'push', seq }` messages at once, numbered from 1, and for `{ type: 'cookie' }`
 * the `Cookie` its handshake carried (`none` without one); anything else, nothing.
 */
export function socketReplies(data: string, cookie?: string): string[] {
	let message: { type?: unknown; text?: unknown; count?: unknown };
	try {
		message = JSON.parse(data) as typeof message;
	} catch {
		return [];
	}
	if (message.type === 'echo') return [JSON.stringify({ type: 'echo', text: message.text })];
	if (message.type === 'cookie') return [JSON.stringify({ type: 'cookie', cookie: cookie || 'none' })];
	if (message.type === 'push' && typeof message.count === 'number')
		return Array.from({ length: message.count }, (_, index) =>
			JSON.stringify({ type: 'push', seq: index + 1 }),
		);
	return [];
}

const SOCKET_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

/** A server-to-client frame (RFC 6455 section 5.2): final, unmasked. */
function socketFrame(opcode: number, payload: Buffer): Buffer {
	const length = payload.length;
	const head =
		length < 126
			? Buffer.from([0x80 | opcode, length])
			: length < 0x10000
				? Buffer.from([0x80 | opcode, 126, length >> 8, length & 0xff])
				: Buffer.concat([Buffer.from([0x80 | opcode, 127]), bigLength(length)]);
	return Buffer.concat([head, payload]);
}

const bigLength = (length: number) => {
	const out = Buffer.alloc(8);
	out.writeBigUInt64BE(BigInt(length));
	return out;
};

/** Accepts a WebSocket on `socket`, answering each text message with `socketReplies` and a close with the same close. */
function acceptSocket(socket: Duplex, key: string, offered: ReadonlyArray<string>, cookie?: string): void {
	const accept = createHash('sha1')
		.update(key + SOCKET_GUID)
		.digest('base64');
	const protocol = chosenProtocol(offered);
	socket.write(
		`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}${protocol ? `\r\nSec-WebSocket-Protocol: ${protocol}` : ''}\r\n\r\n`,
	);
	let buffered = Buffer.alloc(0);
	let message: Buffer[] = [];
	let closed = false;
	socket.on('error', () => socket.destroy());
	socket.on('data', (chunk: Buffer) => {
		buffered = Buffer.concat([buffered, chunk]);
		for (;;) {
			if (buffered.length < 2) return;
			const fin = (buffered[0]! & 0x80) !== 0;
			const opcode = buffered[0]! & 0x0f;
			const masked = (buffered[1]! & 0x80) !== 0;
			let length = buffered[1]! & 0x7f;
			let at = 2;
			if (length === 126) {
				if (buffered.length < 4) return;
				length = buffered.readUInt16BE(2);
				at = 4;
			} else if (length === 127) {
				if (buffered.length < 10) return;
				length = Number(buffered.readBigUInt64BE(2));
				at = 10;
			}
			const mask = masked ? buffered.subarray(at, at + 4) : null;
			if (masked) at += 4;
			if (buffered.length < at + length) return;
			const payload = Buffer.from(buffered.subarray(at, at + length));
			buffered = buffered.subarray(at + length);
			if (mask)
				for (let index = 0; index < payload.length; index++)
					payload[index]! ^= mask[index % 4]!;
			if (opcode === 0x8) {
				if (!closed) socket.write(socketFrame(0x8, payload));
				closed = true;
				socket.end();
				return;
			}
			if (opcode === 0x9) {
				socket.write(socketFrame(0xa, payload));
				continue;
			}
			if (opcode !== 0x0 && opcode !== 0x1) continue;
			message.push(payload);
			if (!fin) continue;
			const text = Buffer.concat(message).toString('utf8');
			message = [];
			if (closed) continue;
			socket.write(
				Buffer.concat(
					socketReplies(text, cookie).map((reply) =>
						socketFrame(0x1, Buffer.from(reply, 'utf8')),
					),
				),
			);
		}
	});
}

/**
 * The test's server for rungs that fetch: it answers every request with `<method> <path and query> <content type> <body>`
 * as text, readable from any origin, and keeps each request so a test can name what the app sent. It takes WebSockets
 * too, on any path but `REFUSED_SOCKET_PATH` (`socketReplies`).
 */
export async function startEchoServer(port = ECHO_SERVER_PORT): Promise<{
	readonly requests: ReadonlyArray<EchoRequest>;
	readonly close: () => Promise<void>;
}> {
	const requests: EchoRequest[] = [];
	const server = createServer((request, response) => {
		const chunks: Buffer[] = [];
		request.on('data', (chunk: Buffer) => chunks.push(chunk));
		request.on('end', () => {
			const body = Buffer.concat(chunks).toString('utf8');
			const contentType = request.headers['content-type'] ?? null;
			const seen: EchoRequest = {
				method: request.method ?? 'GET',
				url: request.url ?? '/',
				contentType,
				body,
			};
			requests.push(seen);
			const session = cookieAnswer(new URL(seen.url, 'http://localhost').pathname, request.headers.cookie);
			if (session) {
				// A page's credentialed request reads the answer only when it names the page's origin and allows credentials.
				response.writeHead(200, {
					'content-type': 'text/plain; charset=utf-8',
					'access-control-allow-origin': request.headers.origin ?? '*',
					'access-control-allow-credentials': 'true',
					vary: 'Origin',
					...(session.setCookie ? { 'set-cookie': session.setCookie } : {}),
				});
				response.end(request.method === 'OPTIONS' ? '' : session.body);
				return;
			}
			response.writeHead(200, {
				'content-type': 'text/plain; charset=utf-8',
				'access-control-allow-origin': '*',
				'access-control-allow-headers': '*',
				'access-control-allow-methods': '*',
			});
			response.end(request.method === 'OPTIONS' ? '' : echoText(seen));
		});
	});
	const sockets = new Set<Duplex>();
	server.on('upgrade', (request, socket: Duplex) => {
		sockets.add(socket);
		socket.on('close', () => sockets.delete(socket));
		const key = request.headers['sec-websocket-key'];
		const path = new URL(request.url ?? '/', 'http://localhost').pathname;
		if (path === REFUSED_SOCKET_PATH || typeof key !== 'string') {
			socket.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
			return;
		}
		const offered = (request.headers['sec-websocket-protocol'] ?? '')
			.split(',')
			.map((protocol) => protocol.trim())
			.filter((protocol) => protocol !== '');
		acceptSocket(socket, key, offered, request.headers.cookie);
	});
	await new Promise<void>((resolve, reject) => {
		server.once('error', (error: NodeJS.ErrnoException) =>
			reject(
				error.code === 'EADDRINUSE'
					? new Error(
							`the echo server cannot listen on 127.0.0.1:${port}: it is in use by ${portHolder(port)}`,
							{ cause: error },
						)
					: error,
			),
		);
		server.listen(port, '127.0.0.1', () => resolve());
	});
	return {
		requests,
		close: () =>
			new Promise<void>((resolve) => {
				for (const socket of sockets) socket.destroy();
				server.close(() => resolve());
			}),
	};
}
