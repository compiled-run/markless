import { CHANGES_META_NAME, CHANGES_PATH, LOADS_HELD_PARAM, LOADS_PATH_PREFIX, LOADS_SIGNAL_PARAM } from '@markless/web/fns/changes-protocol';

export { CHANGES_META_NAME, CHANGES_PATH, LOADS_HELD_PARAM, LOADS_PATH_PREFIX, LOADS_SIGNAL_PARAM };

// Api files, tasks and the page server entry are separate bundles in one process, so the hub lives on globalThis.
const CHANGES_HUB = Symbol.for('@markless/router/changes');
// Where a deploy target's generated code places its change channel; none means this process alone.
const CHANGES_CHANNEL = Symbol.for('@markless/router/changes-channel');

// Writes heard within this long of a signal merge into one more signal at the window's end: four a second at most.
const MERGE_MS = 250;
const KEEP_ALIVE_MS = 15_000;
// Each open page fetches at a random moment within this many milliseconds per open connection, up to SPREAD_MAX_MS.
const SPREAD_PER_CONNECTION_MS = 1;
const SPREAD_MAX_MS = 2_000;

/** A write the framework ran to completion. */
export type ChangeReport = Record<string, never>;

/** Carries "something was written" between every instance that serves the app, the one that heard the write included. */
export type ChangeChannel = {
	publish(): void;
	/** Hears every publish, and calls `onChange` too when deliveries may have been missed (a reconnect). */
	subscribe(onChange: () => void): () => void;
};

type Hub = {
	at: string;
	connections: number;
	signalled: number;
	timer?: ReturnType<typeof setTimeout>;
	readonly listeners: Set<(at: string, spread: number) => void>;
	readonly hear: Set<(change: ChangeReport) => void>;
	channel?: ChangeChannel;
	unsubscribe?: () => void;
};

function hub(): Hub {
	const scope = globalThis as { [CHANGES_HUB]?: Hub; [CHANGES_CHANNEL]?: ChangeChannel };
	const state = (scope[CHANGES_HUB] ??= { at: mark(), connections: 0, signalled: 0, listeners: new Set(), hear: new Set() });
	if (scope[CHANGES_CHANNEL] && state.channel !== scope[CHANGES_CHANNEL]) useChangeChannel(scope[CHANGES_CHANNEL], state);
	return state;
}

// Opaque, so a signal says only that something was written, not how many writes or which.
function mark(): string {
	return Math.random().toString(36).slice(2, 10);
}

/** The signal answers produced now belong to. */
export function changesAt(): string {
	return hub().at;
}

/** Routes this process's writes through `channel` and signals on what it delivers; undefined signals in process only. */
export function useChangeChannel(channel: ChangeChannel | undefined, state = hub()): void {
	state.unsubscribe?.();
	state.channel = channel;
	state.unsubscribe = channel?.subscribe(signal);
}

/** Records a finished write: every open page that shows loaded values is told something changed. */
export function heard(change: ChangeReport = {}): void {
	const state = hub();
	for (const listener of state.hear) listener(change);
	if (state.channel) state.channel.publish();
	else signal();
}

/** Signals every open page, merging signals that land within MERGE_MS of the last one sent. */
export function signal(): void {
	const state = hub();
	if (state.timer) return;
	const wait = Math.max(state.signalled + MERGE_MS - Date.now(), 0);
	const send = () => {
		state.timer = undefined;
		state.signalled = Date.now();
		state.at = mark();
		const spread = Math.min(state.connections * SPREAD_PER_CONNECTION_MS, SPREAD_MAX_MS);
		for (const listener of state.listeners) listener(state.at, spread);
	};
	if (wait === 0) send();
	else state.timer = setTimeout(send, wait);
}

/** Listens for every change this process hears; the call it returns stops listening. */
export function hearChanges(listener: (change: ChangeReport) => void): () => void {
	const { hear } = hub();
	hear.add(listener);
	return () => hear.delete(listener);
}

/** The event stream a page holds to hear that something changed: the current mark on connect, then one per signal. */
export function openChanges(signal: AbortSignal): Response {
	const state = hub();
	const encoder = new TextEncoder();
	let keepAlive: ReturnType<typeof setInterval> | undefined;
	let listener: ((at: string, spread: number) => void) | undefined;
	const close = () => {
		clearInterval(keepAlive);
		if (!listener) return;
		state.listeners.delete(listener);
		state.connections--;
		listener = undefined;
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
			listener = (at, spread) => send(`data: ${JSON.stringify({ at, spread })}\n\n`);
			state.listeners.add(listener);
			state.connections++;
			send(`retry: 1000\ndata: ${JSON.stringify({ at: state.at, spread: 0 })}\n\n`);
			keepAlive = setInterval(() => send(': keep-alive\n\n'), KEEP_ALIVE_MS);
			signal.addEventListener('abort', () => {
				close();
				try {
					controller.close();
				} catch {}
			});
		},
		cancel: close,
	});
	return new Response(body, {
		headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' },
	});
}

/** A short digest of one loaded value's served answer, from its id and its payload text. */
export function answerDigest(id: string, snapshot: unknown): string {
	const text = `${id}\u0000${JSON.stringify(snapshot)}`;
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
