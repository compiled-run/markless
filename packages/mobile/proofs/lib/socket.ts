let socket: WebSocket | null = null;

/** Opens the page's one socket to the test's echo server, offering two subprotocols. */
export function connect(url: string): WebSocket {
	socket = new WebSocket(url, ['chat.v1', 'chat.v2']);
	return socket;
}

export function sendJson(message: unknown): void {
	socket?.send(JSON.stringify(message));
}

export function closeSocket(code: number, reason: string): void {
	socket?.close(code, reason);
}
