import {
	ANSWERS_NONE,
	ANSWERS_PATH_PREFIX,
	CHANGES_META_NAME,
	CHANGES_PATH,
	CHANGES_VIEWER_HEADER,
} from '@markless/web/fns/changes-protocol';

export { ANSWERS_NONE, ANSWERS_PATH_PREFIX, CHANGES_META_NAME, CHANGES_PATH, CHANGES_VIEWER_HEADER };

// Api files and the page server entry are separate bundles in one process, so the hub lives on globalThis.
const CHANGES_HUB = Symbol.for('@markless/router/changes');

// Writes heard within this long of the last signal merge into one more signal: four a second at most.
const MERGE_MS = 250;
const KEEP_ALIVE_MS = 15_000;
/** Signal connections one client address may hold, and all clients together; past either, a new one is answered 503. */
export const CLIENT_CONNECTIONS_MAX = 64;
export const CONNECTIONS_MAX = 10_000;

/** A write the framework ran to completion; `viewer` names the page whose own save it was. */
export type ChangeReport = { readonly viewer?: string };

/** A change as it travels between server instances, or from a request to the object holding the connections. */
export type RelayedChange = { readonly from: string; readonly seq: number; readonly viewer?: string };

/**
 * What a deploy target supplies when one process does not see every write and hold every connection. The target's
 * generated entry installs it; with none installed, writes signal this process's pages only.
 */
export type ChangesTarget = {
	/** Hands a write this instance ran to every other instance, or to the object that holds the connections. */
	readonly relay?: (change: RelayedChange) => void;
	/** False where the connections live elsewhere: a write here is only relayed, and signals where it is received. */
	readonly holdsConnections?: boolean;
	/** Where the connections live elsewhere, hands a page's changes connection there. */
	readonly connect?: (request: Request, connection: ChangesConnection) => Promise<Response>;
};

type Socket = { readonly viewer: string; readonly client: string | undefined; readonly send: (event: string) => void };

type Hub = {
	/** Opaque: a new random value at each signal, so a page learns that something changed, never how many writes. */
	version?: string;
	readonly sockets: Set<Socket>;
	readonly clients: Map<string, number>;
	readonly hear: Set<(change: ChangeReport) => void>;
	/** Names this instance in what it relays, so a channel's echo of its own write is not counted twice. */
	instance?: string;
	relayed: number;
	target: ChangesTarget | undefined;
	/** The viewers whose own saves are among the writes since the last signal, and whether any other write is. */
	readonly own: Set<string>;
	others: boolean;
	sentAt: number;
	timer?: ReturnType<typeof setTimeout>;
};

function hub(): Hub {
	const scope = globalThis as { [CHANGES_HUB]?: Hub };
	return (scope[CHANGES_HUB] ??= {
		sockets: new Set(),
		clients: new Map(),
		hear: new Set(),
		relayed: 0,
		target: undefined,
		own: new Set(),
		others: false,
		sentAt: 0,
	});
}

function newVersion(): string {
	return crypto.randomUUID().slice(0, 8);
}

/** The version a page produced now is stamped with; a page that hears another one asks again for its loaded values. */
export function changesVersion(): string {
	// A Worker refuses random values outside a request, so the first is made when a request first needs one.
	return (hub().version ??= newVersion());
}

function instanceName(state: Hub): string {
	return (state.instance ??= newVersion());
}

/** Installs the deploy target's change relay; undefined returns to one process. */
export function useChangesTarget(target: ChangesTarget | undefined): void {
	hub().target = target;
}

/** Hears a finished write: it is relayed where the target says, and every open page here is told that something changed. */
export function heard(change: ChangeReport): void {
	const state = hub();
	for (const listener of state.hear) listener(change);
	const { target } = state;
	target?.relay?.({ from: instanceName(state), seq: ++state.relayed, ...(change.viewer && { viewer: change.viewer }) });
	if (target?.holdsConnections !== false) queue(change);
}

/**
 * A change heard from elsewhere: relayed by another instance, or read from a store's own log. It signals this instance's
 * pages and is never relayed again; this instance's own write, echoed back by the channel, was signalled already.
 */
export function receiveChange(change: RelayedChange | ChangeReport): void {
	const state = hub();
	if ('from' in change && change.from === instanceName(state) && state.target?.holdsConnections !== false) return;
	queue(change.viewer ? { viewer: change.viewer } : {});
}

/** The relay may have dropped changes, as on a reconnect: every open page here asks again. */
export function resyncChanges(): void {
	queue({});
}

function queue(change: ChangeReport): void {
	const state = hub();
	if (change.viewer) state.own.add(change.viewer);
	else state.others = true;
	if (!state.timer) state.timer = setTimeout(signal, Math.max(state.sentAt + MERGE_MS - Date.now(), 0));
}

function signal(): void {
	const state = hub();
	state.timer = undefined;
	state.sentAt = Date.now();
	state.version = newVersion();
	// A page whose own save was the only write reloads what it shows itself.
	const only = !state.others && state.own.size === 1 ? state.own.values().next().value : undefined;
	state.own.clear();
	state.others = false;
	const text = message({ v: state.version, at: state.sentAt });
	for (const socket of state.sockets) if (socket.viewer !== only) socket.send(text);
}

function message(body: object): string {
	return `data: ${JSON.stringify(body)}\n\n`;
}

/** What a signal connection says about itself; it names no page and no identity. */
export type ChangesConnection = {
	readonly viewer: string;
	/** The address the connection came from, for the bound on connections per client. */
	readonly client?: string;
	readonly signal: AbortSignal;
};

/**
 * The event stream a page holds to hear that something changed, or a 503 once the bounds on connections are reached.
 * It is never encoded here: a host that encodes responses itself, as a Worker does, would encode it twice.
 */
export function openChanges(connection: ChangesConnection): Response {
	const state = hub();
	const { client } = connection;
	if (state.sockets.size >= CONNECTIONS_MAX || (client !== undefined && (state.clients.get(client) ?? 0) >= CLIENT_CONNECTIONS_MAX))
		return new Response('Too many open pages are following changes now.', {
			status: 503,
			headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '30' },
		});
	const encoder = new TextEncoder();
	let keepAlive: ReturnType<typeof setInterval> | undefined;
	let socket: Socket | undefined;
	const close = () => {
		clearInterval(keepAlive);
		if (!socket) return;
		state.sockets.delete(socket);
		if (client !== undefined) {
			const held = (state.clients.get(client) ?? 1) - 1;
			if (held > 0) state.clients.set(client, held);
			else state.clients.delete(client);
		}
		socket = undefined;
	};
	const body = new ReadableStream<Uint8Array>({
		start(controller) {
			const send = (text: string) => {
				try {
					controller.enqueue(encoder.encode(text));
				} catch {
					close();
				}
			};
			socket = { viewer: connection.viewer, client, send };
			state.sockets.add(socket);
			if (client !== undefined) state.clients.set(client, (state.clients.get(client) ?? 0) + 1);
			// The current version: a page produced at another one asks again at once.
			// The version, and when this hub last signalled: a page rendered after that, by any instance, has nothing to ask.
			send(`retry: 1000\n${message({ v: changesVersion(), at: state.sentAt })}`);
			keepAlive = setInterval(() => send(': keep-alive\n\n'), KEEP_ALIVE_MS);
			connection.signal.addEventListener('abort', () => {
				close();
				try {
					controller.close();
				} catch {}
			});
		},
		cancel: close,
	});
	return new Response(body, {
		headers: {
			'content-type': 'text/event-stream',
			'cache-control': 'no-store',
			'x-accel-buffering': 'no',
		},
	});
}

/** A page's changes connection: held here, or handed to where the deploy target keeps the connections. */
export function connectChanges(request: Request, connection: ChangesConnection): Response | Promise<Response> {
	const connect = hub().target?.connect;
	return connect ? connect(request, connection) : openChanges(connection);
}

/** Listens for every change this process hears; the call it returns stops listening. */
export function hearChanges(listener: (change: ChangeReport) => void): () => void {
	const { hear } = hub();
	hear.add(listener);
	return () => hear.delete(listener);
}

/**
 * A short digest of one loaded value's answer in payload form, for comparing what a page shows with what it would be
 * served: 53 bits of a fast string hash, so two answers that differ collide about once in 9 * 10^15 comparisons.
 */
export function answerDigest(snapshot: unknown): string {
	const text = JSON.stringify(snapshot);
	let h1 = 0xdeadbeef;
	let h2 = 0x41c6ce57;
	for (let index = 0; index < text.length; index++) {
		const code = text.charCodeAt(index);
		h1 = Math.imul(h1 ^ code, 2654435761);
		h2 = Math.imul(h2 ^ code, 1597334677);
	}
	h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
	h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
	return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
