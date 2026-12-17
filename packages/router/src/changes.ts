import { blindToken } from './data-names.ts';
import {
	ANSWERS_NONE,
	ANSWERS_PARAM,
	CHANGES_META_NAME,
	CHANGES_PATH,
	CHANGES_VIEWER_HEADER,
} from '@markless/web/fns/changes-protocol';

export { ANSWERS_NONE, ANSWERS_PARAM, CHANGES_META_NAME, CHANGES_PATH, CHANGES_VIEWER_HEADER };

/**
 * Marks an answer one run gave every viewer who cannot differ, for the host's last look at the response, which removes
 * it and makes any other answer private, whatever a route rule added.
 */
export const SHARED_ANSWER_HEADER = 'x-markless-shared-answer';

// Api files and the page server entry are separate bundles in one process, so the hub lives on globalThis.
const CHANGES_HUB = Symbol.for('@markless/router/changes');

/** The shortest time between two signals: however many writes arrive, at most four signals a second. */
export const MERGE_MS = 250;
/**
 * The asks a second one process's open pages are spread to after a signal: each page asks at a random moment within
 * `pages / ASKS_PER_SECOND` seconds, and the next signal waits until that window ends, so writes at any rate cost at
 * most this many asks a second (more only past `SPREAD_MAX_MS` worth of pages).
 */
export const ASKS_PER_SECOND = 250;
export const SPREAD_MAX_MS = 30_000;
// Versions are rounded up to this, so a signal tells when the newest write happened only to a quarter of a second.
const VERSION_GRAIN_MS = 250;
// Between instances clocks may differ by this much, so a page produced there counts as produced this much earlier.
const INSTANCE_SKEW_MS = 1_000;
const KEEP_ALIVE_MS = 15_000;
// A browser reconnects after `retry` milliseconds; each connection gets its own, so a restart is not met all at once.
const RETRY_MIN_MS = 1_000;
const RETRY_SPREAD_MS = 4_000;
/**
 * Bounds on signal connections, the same on every target: per person (the cookies and authorization a connection
 * carries), per client address (generous, since a proxy or a carrier's NAT puts many people behind one), and per process.
 * Past any of them a new connection is answered 503.
 */
export const PERSON_CONNECTIONS_MAX = 32;
export const ADDRESS_CONNECTIONS_MAX = 1_000;
export const CONNECTIONS_MAX = 10_000;

/**
 * A write the framework ran to completion; `viewer` names the page whose own save it was. `touched` holds the tokens of
 * every name the write touched, when the build knows each data source it reaches reports; without it every page asks.
 * `at` is when it finished, in milliseconds; a write elsewhere carries its own.
 */
export type ChangeReport = { readonly viewer?: string; readonly touched?: TouchedTokens; readonly at?: number };

export type TouchedTokens = { readonly k: string; readonly t: readonly string[] };

// Past this many names a signal says only that something changed.
const TOUCHED_MAX = 256;

/** A change as it travels between server instances, or from a request to the object holding the connections. */
export type RelayedChange = {
	readonly from: string;
	readonly seq: number;
	readonly at: number;
	readonly viewer?: string;
	readonly touched?: TouchedTokens;
};

/**
 * What a deploy target supplies when one process does not see every write and hold every connection. The target's
 * generated entry installs it; with none installed, writes signal this process's pages only.
 */
export type ChangesTarget = {
	/** Hands a write this instance ran to every other instance, or to the object that holds the connections. */
	readonly relay?: (change: RelayedChange) => void;
	/** False where the connections live elsewhere: a write here is only relayed, and signals where it is received. */
	readonly holdsConnections?: boolean;
};

type Socket = { readonly viewer: string; readonly send: (event: string) => void };

type Hub = {
	/**
	 * Milliseconds, no earlier than the newest write this hub has signalled; at first, when the hub started, since it
	 * cannot know of writes before that. Made when first needed, as a Worker's clock stands still outside a request.
	 */
	version?: number;
	readonly sockets: Set<Socket>;
	readonly people: Map<string, number>;
	readonly addresses: Map<string, number>;
	readonly hear: Set<(change: ChangeReport) => void>;
	/** Names this instance in what it relays, so a channel's echo of its own write is not counted twice. */
	instance?: string;
	relayed: number;
	target: ChangesTarget | undefined;
	/** The viewers whose own saves are among the writes since the last signal, and whether any other write is. */
	readonly own: Set<string>;
	others: boolean;
	/** The newest finish time among the writes since the last signal. */
	pending: number;
	/** The tokens the writes since the last signal touched; null once any of them could not say. */
	touched?: { readonly k: string; readonly t: Set<string> } | null;
	followed: boolean;
	sending: Promise<void>;
	/** When the next signal may go: the end of the last one's window. */
	nextAt: number;
	timer?: ReturnType<typeof setTimeout>;
};

function hub(): Hub {
	const scope = globalThis as { [CHANGES_HUB]?: Hub };
	return (scope[CHANGES_HUB] ??= {
		sockets: new Set(),
		people: new Map(),
		addresses: new Map(),
		hear: new Set(),
		relayed: 0,
		target: undefined,
		own: new Set(),
		others: false,
		pending: 0,
		followed: false,
		sending: Promise.resolve(),
		nextAt: 0,
	});
}

function randomName(): string {
	return crypto.randomUUID().slice(0, 8);
}

function currentVersion(state: Hub): number {
	return (state.version ??= Date.now());
}

function roundUp(ms: number): number {
	return Math.ceil(ms / VERSION_GRAIN_MS) * VERSION_GRAIN_MS;
}

const versionText = (ms: number) => ms.toString(36);

/** The newest version this process has signalled; an ask naming it may share a run with others naming it. */
export function changesVersion(): string {
	return versionText(currentVersion(hub()));
}

/**
 * The version values produced from now on are stamped with: what a page holds is no older than the moment its loads
 * began, so a later signal makes it ask and an earlier one does not. Where instances share writes, it allows for their
 * clocks differing.
 */
export function producedVersion(): string {
	const state = hub();
	currentVersion(state);
	return versionText(Date.now() - (state.target ? INSTANCE_SKEW_MS : 0));
}

/** Installs the deploy target's change relay; undefined returns to one process. */
export function useChangesTarget(target: ChangesTarget | undefined): void {
	hub().target = target;
}

/**
 * Hears a finished write: it is relayed where the target says, and every open page here is told that something
 * changed. A write the build and its data sources show touched nothing tells no one.
 */
export function heard(change: ChangeReport): void {
	const state = hub();
	for (const listener of state.hear) listener(change);
	if (change.touched?.t.length === 0) return;
	const at = change.at ?? Date.now();
	const { target } = state;
	target?.relay?.({
		from: (state.instance ??= randomName()),
		seq: ++state.relayed,
		at,
		...(change.viewer && { viewer: change.viewer }),
		...(change.touched && { touched: change.touched }),
	});
	if (target?.holdsConnections !== false) queue({ ...change, at });
}

/**
 * A change heard from elsewhere: relayed by another instance, or read from a store's own log. It signals this instance's
 * pages and is never relayed again; this instance's own write, echoed back by the channel, was signalled already.
 */
export function receiveChange(change: RelayedChange | ChangeReport): void {
	const state = hub();
	if ('from' in change && change.from === (state.instance ??= randomName()) && state.target?.holdsConnections !== false) return;
	if (change.touched?.t.length === 0) return;
	queue({
		at: change.at ?? Date.now(),
		...(change.viewer && { viewer: change.viewer }),
		...(change.touched && { touched: change.touched }),
	});
}

/** The relay may have dropped changes, as on a reconnect: every open page here asks again. */
export function resyncChanges(): void {
	queue({ at: Date.now() });
}

function queue(change: ChangeReport): void {
	const state = hub();
	currentVersion(state);
	if (change.viewer) state.own.add(change.viewer);
	else state.others = true;
	state.pending = Math.max(state.pending, change.at ?? Date.now());
	const { touched } = change;
	if (state.touched === undefined && touched) state.touched = { k: touched.k, t: new Set(touched.t) };
	else if (state.touched && touched?.k === state.touched.k) for (const token of touched.t) state.touched.t.add(token);
	else state.touched = null;
	// On a quarter-second boundary, so when a signal arrives says no more about a write than its version does.
	const now = Date.now();
	if (!state.timer) state.timer = setTimeout(() => signal(state), Math.max(state.nextAt, roundUp(now)) - now);
}

/** How long the open pages' asks after one signal are spread over. */
export function askSpreadMs(pages: number): number {
	return Math.min(Math.ceil((pages * 1000) / ASKS_PER_SECOND), SPREAD_MAX_MS);
}

function signal(state: Hub): void {
	state.timer = undefined;
	const previous = currentVersion(state);
	// Strictly newer than the last signal, so a page that skipped that one by its tokens still hears this one.
	const version = (state.version = Math.max(roundUp(state.pending), previous + 1));
	// A page whose own save was the only write reloads what it shows itself.
	const only = !state.others && state.own.size === 1 ? state.own.values().next().value : undefined;
	const { touched } = state;
	state.own.clear();
	state.others = false;
	state.pending = 0;
	state.touched = undefined;
	const spread = askSpreadMs(state.sockets.size);
	state.nextAt = Date.now() + Math.max(MERGE_MS, spread);
	const v = versionText(version);
	state.sending = state.sending.then(async () => {
		const text = message(
			touched && touched.t.size <= TOUCHED_MAX
				? { ...(await narrowedSignal(v, versionText(previous), touched)), w: spread }
				: { v, w: spread },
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
	const s = randomName() + randomName();
	const t = await Promise.all([...touched.t].map((token) => blindToken(s, token)));
	let size = 4;
	while (size < t.length) size *= 2;
	while (t.length < size) t.push(await blindToken(s, randomName()));
	return { v, p, k: touched.k, s, t: t.sort() };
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

/** What a signal connection says about itself; it names no page. */
export type ChangesConnection = {
	readonly viewer: string;
	/** A digest of the cookies and authorization the connection carries, for the bound per person. */
	readonly person?: string;
	/** The address the connection came from, for the bound per address. */
	readonly client?: string;
	readonly signal: AbortSignal;
};

function busy(): Response {
	return new Response('Too many open pages are following changes now.', {
		status: 503,
		headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '30' },
	});
}

function count(map: Map<string, number>, key: string | undefined, by: 1 | -1): void {
	if (key === undefined) return;
	const held = (map.get(key) ?? 0) + by;
	if (held > 0) map.set(key, held);
	else map.delete(key);
}

/**
 * The event stream a page holds to hear that something changed, or a 503 once a bound on connections is reached.
 * It is never encoded here: a host that encodes responses itself, as a Worker does, would encode it twice.
 */
export function openChanges(connection: ChangesConnection): Response {
	const state = hub();
	const { client, person } = connection;
	if (
		state.sockets.size >= CONNECTIONS_MAX ||
		(client !== undefined && (state.addresses.get(client) ?? 0) >= ADDRESS_CONNECTIONS_MAX) ||
		(person !== undefined && (state.people.get(person) ?? 0) >= PERSON_CONNECTIONS_MAX)
	)
		return busy();
	const encoder = new TextEncoder();
	let keepAlive: ReturnType<typeof setInterval> | undefined;
	let socket: Socket | undefined;
	const close = () => {
		clearInterval(keepAlive);
		if (!socket) return;
		state.sockets.delete(socket);
		count(state.addresses, client, -1);
		count(state.people, person, -1);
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
			socket = { viewer: connection.viewer, send };
			state.followed = true;
			state.sockets.add(socket);
			count(state.addresses, client, 1);
			count(state.people, person, 1);
			// The current version: a page produced before it asks again, spread as a signal's asks are.
			const retry = RETRY_MIN_MS + Math.floor(Math.random() * RETRY_SPREAD_MS);
			send(`retry: ${retry}\n${message({ v: changesVersion(), w: askSpreadMs(state.sockets.size) })}`);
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
