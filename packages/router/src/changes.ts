import { blindToken } from './data-names.ts';
import {
	ANSWERS_PATH_PREFIX,
	CHANGES_META_NAME,
	CHANGES_PATH,
	CHANGES_VIEWER_HEADER,
	CHECK_HEADER,
	HELD_HEADER,
	ONLY_HEADER,
} from '@markless/web/fns/changes-protocol';

export { ANSWERS_PATH_PREFIX, CHANGES_META_NAME, CHANGES_PATH, CHANGES_VIEWER_HEADER, CHECK_HEADER, HELD_HEADER, ONLY_HEADER };

// Api files and the page server entry are separate bundles in one process, so the hub lives on globalThis.
const CHANGES_HUB = Symbol.for('@markless/router/changes');

// Writes heard within this long of the last signal merge into one more signal: four a second at most.
const MERGE_MS = 250;
const KEEP_ALIVE_MS = 15_000;
/** Signal connections one client address may hold, and all clients together; past either, a new one is answered 503. */
export const CLIENT_CONNECTIONS_MAX = 64;
export const CONNECTIONS_MAX = 10_000;

/**
 * A write the framework ran to completion; `viewer` names the page whose own save it was. `touched` holds the tokens of
 * every name the write touched, when the build knows each data source it reaches reports; without it every page asks.
 */
export type ChangeReport = { readonly viewer?: string; readonly touched?: TouchedTokens; readonly write?: WriteSeen };

export type TouchedTokens = { readonly k: string; readonly t: readonly string[] };

/** A write as the server alone keeps it for checking narrowing: its file and the names it touched. Never sent. */
export type WriteSeen = { readonly file: string; readonly names: readonly string[] | 'unknown' };

// Past this many names a signal says only that something changed.
const TOUCHED_MAX = 256;
// The signals whose writes a check can still name.
const SIGNALS_KEPT = 64;
const WRITES_KEPT = 32;

type Socket = { readonly viewer: string; readonly client: string | undefined; readonly send: (event: string) => void };

type Hub = {
	/** Opaque: a new random value at each signal, so a page learns that something changed, never how many writes. */
	version: string;
	readonly sockets: Set<Socket>;
	readonly clients: Map<string, number>;
	readonly hear: Set<(change: ChangeReport) => void>;
	/** The viewers whose own saves are among the writes since the last signal, and whether any other write is. */
	readonly own: Set<string>;
	others: boolean;
	/** The tokens the writes since the last signal touched; null once any of them could not say. */
	touched?: { readonly k: string; readonly t: Set<string> } | null;
	/** The writes since the last signal, then those of each recent signal, by its version. */
	writes: WriteSeen[];
	readonly signalled: Map<string, readonly WriteSeen[]>;
	/** Writes running now, and how many have started in all. */
	writing: number;
	started: number;
	followed: boolean;
	sending: Promise<void>;
	sentAt: number;
	timer?: ReturnType<typeof setTimeout>;
};

function hub(): Hub {
	const scope = globalThis as { [CHANGES_HUB]?: Hub };
	return (scope[CHANGES_HUB] ??= {
		version: newVersion(),
		sockets: new Set(),
		clients: new Map(),
		hear: new Set(),
		own: new Set(),
		others: false,
		writes: [],
		signalled: new Map(),
		writing: 0,
		started: 0,
		followed: false,
		sending: Promise.resolve(),
		sentAt: 0,
	});
}

function newVersion(): string {
	return crypto.randomUUID().slice(0, 8);
}

/** The version a page produced now is stamped with; a page that hears another one asks again for its loaded values. */
export function changesVersion(): string {
	return hub().version;
}

/** Hears a finished write: every open page is told that something changed, and nothing else. */
export function heard(change: ChangeReport): void {
	const state = hub();
	for (const listener of state.hear) listener(change);
	if (change.viewer) state.own.add(change.viewer);
	else state.others = true;
	const { touched } = change;
	if (state.touched === undefined && touched) state.touched = { k: touched.k, t: new Set(touched.t) };
	else if (state.touched && touched?.k === state.touched.k) for (const token of touched.t) state.touched.t.add(token);
	else state.touched = null;
	if (change.write && state.writes.length < WRITES_KEPT) state.writes.push(change.write);
	if (!state.timer) state.timer = setTimeout(signal, Math.max(state.sentAt + MERGE_MS - Date.now(), 0));
}

function signal(): void {
	const state = hub();
	state.timer = undefined;
	state.sentAt = Date.now();
	const previous = state.version;
	const version = (state.version = newVersion());
	// A page whose own save was the only write reloads what it shows itself.
	const only = !state.others && state.own.size === 1 ? state.own.values().next().value : undefined;
	const { touched } = state;
	state.own.clear();
	state.others = false;
	state.touched = undefined;
	state.signalled.set(version, state.writes);
	state.writes = [];
	for (const kept of state.signalled.keys()) {
		if (state.signalled.size <= SIGNALS_KEPT) break;
		state.signalled.delete(kept);
	}
	state.sending = state.sending.then(async () => {
		const text = message(
			touched && touched.t.size <= TOUCHED_MAX ? await narrowedSignal(version, previous, touched) : { v: version },
		);
		for (const socket of state.sockets) if (socket.viewer !== only) socket.send(text);
	});
}

/**
 * A signal that names what changed, readable only by a page that holds one of its tokens: each token is hashed with a
 * salt of this signal's own and the list is padded to a power of two, so a page learns whether data it was shown
 * changed, and of anything else only roughly how much changed.
 */
async function narrowedSignal(v: string, p: string, touched: { readonly k: string; readonly t: ReadonlySet<string> }) {
	const s = newVersion() + newVersion();
	const t = await Promise.all([...touched.t].map((token) => blindToken(s, token)));
	let size = 4;
	while (size < t.length) size *= 2;
	while (t.length < size) t.push(await blindToken(s, newVersion()));
	return { v, p, k: touched.k, s, t: t.sort() };
}

/** Marks a write as running until the call it returns, so a check never blames a value's change on the writes before it. */
export function writeRunning(): () => void {
	const state = hub();
	state.writing++;
	state.started++;
	let ended = false;
	return () => {
		if (!ended) state.writing--;
		ended = true;
	};
}

/** Where the writes stand when no write is running or waiting for its signal; undefined otherwise. */
export function changesAtRest(): string | undefined {
	const state = hub();
	return state.writing > 0 || state.timer || state.writes.length > 0 ? undefined : `${state.version} ${state.started}`;
}

/**
 * The writes behind the signals `versions` names, when a page at `at` can still be told what changed under it: no write
 * ran from `rest` (a value of changesAtRest taken before the values were run) until now, and each version is kept.
 * Otherwise undefined, as a value may differ from a write not yet signalled.
 */
export function signalledWrites(at: string, versions: readonly string[], rest: string | undefined): readonly WriteSeen[] | undefined {
	const state = hub();
	if (!rest || rest !== changesAtRest() || at !== state.version) return undefined;
	const writes: WriteSeen[] = [];
	for (const version of versions) {
		const kept = state.signalled.get(version);
		if (!kept) return undefined;
		writes.push(...kept);
	}
	return writes;
}

/** Whether this process has shown a loaded value or held a changes connection; until then no request records its data. */
export function followingChanges(): boolean {
	return hub().followed;
}

/** Marks this process as one whose pages follow changes, so requests from now on record what they read and wrote. */
export function markFollowing(): void {
	hub().followed = true;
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
	/** Whether the connection request accepts a gzip body. */
	readonly gzip?: boolean;
};

type Zlib = {
	createGzip(): {
		write(chunk: Uint8Array): void;
		flush(kind: number, done: () => void): void;
		on(event: 'data', listener: (chunk: Uint8Array) => void): void;
		end(): void;
	};
	readonly constants: { readonly Z_SYNC_FLUSH: number };
};

// The keep-alives repeat, so gzip folds them; a host without zlib sends them plain.
function hostZlib(): Zlib | undefined {
	const host = (globalThis as { process?: { getBuiltinModule?: (name: string) => unknown } }).process;
	return host?.getBuiltinModule?.('node:zlib') as Zlib | undefined;
}

/** The event stream a page holds to hear that something changed, or a 503 once the bounds on connections are reached. */
export function openChanges(connection: ChangesConnection): Response {
	const state = hub();
	const { client } = connection;
	if (state.sockets.size >= CONNECTIONS_MAX || (client !== undefined && (state.clients.get(client) ?? 0) >= CLIENT_CONNECTIONS_MAX))
		return new Response('Too many open pages are following changes now.', {
			status: 503,
			headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '30' },
		});
	const encoder = new TextEncoder();
	const zlib = connection.gzip ? hostZlib() : undefined;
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
			const gzip = zlib?.createGzip();
			gzip?.on('data', (chunk) => {
				try {
					controller.enqueue(chunk);
				} catch {
					close();
				}
			});
			const send = (text: string) => {
				try {
					if (!gzip) return controller.enqueue(encoder.encode(text));
					gzip.write(encoder.encode(text));
					gzip.flush(zlib!.constants.Z_SYNC_FLUSH, () => {});
				} catch {
					close();
				}
			};
			socket = { viewer: connection.viewer, client, send };
			state.followed = true;
			state.sockets.add(socket);
			if (client !== undefined) state.clients.set(client, (state.clients.get(client) ?? 0) + 1);
			// The current version: a page produced at another one asks again at once.
			send(`retry: 1000\n${message({ v: state.version })}`);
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
			...(zlib && { 'content-encoding': 'gzip', vary: 'accept-encoding' }),
		},
	});
}

/** Listens for every change this process hears; the call it returns stops listening. */
export function hearChanges(listener: (change: ChangeReport) => void): () => void {
	const { hear } = hub();
	hear.add(listener);
	return () => hear.delete(listener);
}

/** A short digest of one loaded value's answer in payload form, for comparing what a page shows with what it would be served. */
export async function answerDigest(snapshot: unknown): Promise<string> {
	const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(snapshot))));
	let text = '';
	for (const byte of bytes.subarray(0, 12)) text += String.fromCharCode(byte);
	return btoa(text).replace(/\+/g, '-').replace(/\//g, '_');
}
