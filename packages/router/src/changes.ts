import { CHANGES_META_NAME, CHANGES_PATH, CHANGES_VIEWER_HEADER } from '@markless/web/fns/changes-protocol';

export { CHANGES_META_NAME, CHANGES_PATH, CHANGES_VIEWER_HEADER };

// Api files and the page server entry are separate bundles in one process, so the hub lives on globalThis.
const CHANGES_HUB = Symbol.for('@markless/router/changes');

// Changes heard within this long of a check's start wait and merge into one more check: four a second at most per load.
const MERGE_MS = 250;
const KEEP_ALIVE_MS = 15_000;
// A connection a hidden page closed keeps what it held this long, so the page is compared, not resent, when shown.
const PARKED_MS = 5 * 60_000;
const PARKED_MAX = 10_000;

/** A loaded value's answer in payload form, as the page render produces it. */
export type CheckedAnswer = {
	readonly graphNodeId: string;
	readonly snapshot: { readonly status: string };
};

/**
 * A write the framework ran to completion; `viewer` names the page whose own save it was. `touched` names the data it
 * wrote when the build knows every data module the write reaches reports; without it every load is checked.
 */
export type ChangeReport = { readonly viewer?: string; readonly touched?: ReadonlySet<string> };

type Recording = { readonly names: Set<string>; unnamed: boolean };
type ContextStorage = { run<Result>(store: Recording, work: () => Result): Result; getStore(): Recording | undefined };

type Held = Map<string, string>;

type Viewer = {
	readonly id: string;
	readonly send: (event: string) => void;
	/** What the page shows, by value, as the text of its payload answer; undefined when unknown. */
	held: Held | undefined;
	at: number;
};

type Load = {
	readonly key: string;
	readonly check: (needed?: ReadonlySet<string>) => Promise<ReadonlyArray<CheckedAnswer>>;
	readonly viewers: Set<Viewer>;
	running: boolean;
	again: boolean;
	startedAt: number;
	timer?: ReturnType<typeof setTimeout>;
	/** The viewers whose writes are among the changes since the last check began. */
	readonly own: Set<string>;
	/** Whether a change since the last check began came from no viewer's own write. */
	others: boolean;
	dirty: boolean;
	answers?: { readonly at: number; readonly held: Held };
	/** Whether the build knows every data module this page's loads reach reports what it reads. */
	readonly described: boolean;
	/** What the last check read, when the page is described and the check named everything it read. */
	reads?: ReadonlySet<string>;
};

type Hub = {
	readonly process: string;
	count: number;
	readonly loads: Map<string, Load>;
	/** What page renders served, by distinct load and the count they were produced at. */
	readonly served: Map<string, Held>;
	readonly parked: Map<string, { readonly load: string; readonly held: Held | undefined; readonly at: number; readonly until: number }>;
	readonly hear: Set<(change: ChangeReport) => void>;
	/** The async context a check or a write records its names in; null on a host without one. */
	recordings?: ContextStorage | null;
};

function recordings(): ContextStorage | undefined {
	const state = hub();
	if (state.recordings === undefined) {
		const host = (globalThis as { process?: { getBuiltinModule?: (name: string) => unknown } }).process;
		const hooks = host?.getBuiltinModule?.('node:async_hooks') as { AsyncLocalStorage: new () => ContextStorage } | undefined;
		state.recordings = hooks ? new hooks.AsyncLocalStorage() : null;
	}
	return state.recordings ?? undefined;
}

/** What the build wraps around a data module's exports calls: the names this call reads or writes, or 'unknown'. */
export function reportTouched(names: Iterable<string> | 'unknown'): void {
	const into = hub().recordings?.getStore();
	if (!into) return;
	if (names === 'unknown') into.unnamed = true;
	else for (const name of names) into.names.add(name);
}

async function recorded<Result>(work: () => Result | Promise<Result>): Promise<{ result: Result; names?: ReadonlySet<string> }> {
	const storage = hub().loads.size > 0 ? recordings() : undefined;
	if (!storage) return { result: await work() };
	const recording: Recording = { names: new Set(), unnamed: false };
	const result = await storage.run(recording, work);
	return { result, ...(!recording.unnamed && { names: recording.names }) };
}

/** Runs a write, recording the names it touched; they count only when the build says the write is `described`. */
export async function recordWrite<Result>(
	work: () => Result | Promise<Result>,
	described: boolean,
): Promise<{ result: Result; touched?: ReadonlySet<string> }> {
	if (!described) return { result: await work() };
	const { result, names } = await recorded(work);
	return { result, ...(names && { touched: names }) };
}

function meets(touched: ReadonlySet<string>, reads: ReadonlySet<string>): boolean {
	for (const name of touched) if (reads.has(name)) return true;
	return false;
}

function hub(): Hub {
	const scope = globalThis as { [CHANGES_HUB]?: Hub };
	return (scope[CHANGES_HUB] ??= {
		process: Math.random().toString(36).slice(2, 8),
		count: 0,
		loads: new Map(),
		served: new Map(),
		parked: new Map(),
		hear: new Set(),
	});
}

/** The change count answers produced now include, as `<process>.<count>`. */
export function changesAt(): string {
	const { process, count } = hub();
	return `${process}.${count}`;
}

const SERVED_MAX = 10_000;

/** Records what a page render served, so a page connecting at that count is compared with it and needs no check first. */
export function recordServed(load: string, at: string, answers: ReadonlyArray<CheckedAnswer>): void {
	const { served } = hub();
	if (served.size >= SERVED_MAX) served.delete(served.keys().next().value!);
	const held: Held = new Map(answers.map((answer) => [answer.graphNodeId, JSON.stringify(answer.snapshot)]));
	served.set(`${at} ${load}`, held);
	// A page that connected before its own render's answers had all settled takes them now.
	const count = countFrom(at);
	for (const viewer of hub().loads.get(load)?.viewers ?? []) if (!viewer.held && viewer.at === count) viewer.held = held;
}

function countFrom(at: string | null | undefined): number | undefined {
	const [process, count] = (at ?? '').split('.');
	return process === hub().process && count !== undefined && /^\d+$/.test(count) ? Number(count) : undefined;
}

/** Counts a finished write and checks every load on screen. */
export function heard(change: ChangeReport): void {
	const state = hub();
	state.count++;
	for (const listener of state.hear) listener(change);
	for (const load of state.loads.values()) {
		// Only a load and a write that both named everything they used can be told apart; anything else is checked.
		if (!load.dirty && change.touched && load.reads && !meets(change.touched, load.reads)) continue;
		if (change.viewer) load.own.add(change.viewer);
		else load.others = true;
		load.dirty = true;
		schedule(load);
	}
}

function schedule(load: Load): void {
	if (load.running) {
		load.again = true;
		return;
	}
	if (load.timer) return;
	const wait = Math.max(load.startedAt + MERGE_MS - Date.now(), 0);
	load.timer = setTimeout(() => ((load.timer = undefined), void run(load)), wait);
}

async function run(load: Load): Promise<void> {
	const state = hub();
	load.running = true;
	load.again = false;
	load.startedAt = Date.now();
	const at = state.count;
	const ownOnly = load.others ? undefined : new Set(load.own);
	load.own.clear();
	load.others = false;
	load.dirty = false;
	let answers: ReadonlyArray<CheckedAnswer> | undefined;
	// The values every viewer already holds an answer for; a viewer that holds none needs the whole page.
	let needed: Set<string> | undefined = new Set();
	for (const viewer of load.viewers)
		if (!viewer.held) needed = undefined;
		else if (needed) for (const graphNodeId of viewer.held.keys()) needed.add(graphNodeId);
	try {
		const checked = await recorded(() => load.check(needed));
		answers = checked.result;
		load.reads = load.described ? checked.names : undefined;
	} catch {
		answers = undefined;
		load.reads = undefined;
	}
	load.running = false;
	const stamp = `${state.process}.${at}`;
	if (!answers) {
		for (const viewer of load.viewers) {
			viewer.held = undefined;
			viewer.send(message(stamp, { load: 'all' }));
		}
	} else {
		const now: Held = new Map(answers.map((answer) => [answer.graphNodeId, JSON.stringify(answer.snapshot)]));
		load.answers = { at, held: now };
		const failed = answers.filter((answer) => answer.snapshot.status !== 'fulfilled').map((answer) => answer.graphNodeId);
		for (const viewer of load.viewers) {
			// A page produced at this check's count holds what it found, unless a change landed while it ran.
			if (!viewer.held && viewer.at === at) {
				if (state.count === at) viewer.held = now;
				continue;
			}
			const own = ownOnly?.has(viewer.id) === true && ownOnly.size === 1;
			const differing = answers.filter(
				(answer) =>
					answer.snapshot.status === 'fulfilled' && viewer.held?.get(answer.graphNodeId) !== now.get(answer.graphNodeId),
			);
			viewer.held = now;
			viewer.at = at;
			// A page's own save reloads what it shows itself, so it is sent no copy of the same answers.
			if (own) continue;
			if (differing.length > 0 || failed.length > 0)
				viewer.send(
					message(stamp, {
						...(differing.length > 0 && {
							values: differing.map((answer) => ({
								graphNodeId: answer.graphNodeId,
								value: (answer.snapshot as { readonly value?: unknown }).value,
							})),
						}),
						...(failed.length > 0 && { load: failed }),
					}),
				);
		}
	}
	if (load.again || load.dirty) schedule(load);
}

function message(at: string, body: object): string {
	return `id: ${at}\ndata: ${JSON.stringify({ at, ...body })}\n\n`;
}

/** What a changes connection asks for: its distinct load, how to check it, and who is asking. */
export type ChangesConnection = {
	readonly load: string;
	readonly check: (needed?: ReadonlySet<string>) => Promise<ReadonlyArray<CheckedAnswer>>;
	readonly viewer: string;
	readonly at: string | null;
	readonly signal: AbortSignal;
	/** Whether the connection request accepts a gzip body. */
	readonly gzip?: boolean;
	/** Whether the build knows every data module the page's loads reach reports what it reads. */
	readonly described?: boolean;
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

// The answers repeat their record shapes, so gzip folds them as it folds a page's payload; a host without zlib sends them plain.
function hostZlib(): Zlib | undefined {
	const host = (globalThis as { process?: { getBuiltinModule?: (name: string) => unknown } }).process;
	return host?.getBuiltinModule?.('node:zlib') as Zlib | undefined;
}

/** The event stream a page holds to hear its loaded values' new answers. */
export function openChanges(connection: ChangesConnection): Response {
	const state = hub();
	const encoder = new TextEncoder();
	const zlib = connection.gzip ? hostZlib() : undefined;
	let keepAlive: ReturnType<typeof setInterval> | undefined;
	let viewer: Viewer | undefined;
	let load: Load | undefined;
	const close = () => {
		clearInterval(keepAlive);
		if (!viewer || !load) return;
		load.viewers.delete(viewer);
		park(viewer, load.key);
		if (load.viewers.size === 0 && !load.running) {
			clearTimeout(load.timer);
			state.loads.delete(load.key);
		}
		viewer = undefined;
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
			load = state.loads.get(connection.load);
			if (!load) {
				load = {
					key: connection.load,
					check: connection.check,
					described: connection.described === true,
					viewers: new Set(),
					running: false,
					again: false,
					startedAt: 0,
					own: new Set(),
					others: false,
					dirty: false,
				};
				state.loads.set(connection.load, load);
			}
			const pageAt = countFrom(connection.at);
			const parked = takeParked(connection.viewer, connection.load);
			const known = parked ?? (pageAt === undefined ? undefined : { held: undefined, at: pageAt });
			viewer = {
				id: connection.viewer,
				send,
				held: known?.held ?? (pageAt === undefined ? undefined : state.served.get(`${connection.at} ${connection.load}`)),
				at: known?.at ?? -1,
			};
			// The page's answers are current: the last check made at this count is what it holds.
			if (!viewer.held && viewer.at === state.count && load.answers?.at === state.count) viewer.held = load.answers.held;
			load.viewers.add(viewer);
			send(`retry: 1000\n${message(changesAt(), {}).replace(/^id: [^\n]*\n/, '')}`);
			// A page from before a change, or from another process or render, is checked now; a current page waits for
			// what its render served, or for the next change.
			if (viewer.at < state.count) {
				load.others = true;
				load.dirty = true;
				schedule(load);
			}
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

function park(viewer: Viewer, load: string): void {
	const { parked } = hub();
	if (parked.size >= PARKED_MAX) parked.delete(parked.keys().next().value!);
	parked.set(viewer.id, { load, held: viewer.held, at: viewer.at, until: Date.now() + PARKED_MS });
}

function takeParked(id: string, load: string): { held: Held | undefined; at: number } | undefined {
	const { parked } = hub();
	const kept = parked.get(id);
	if (!kept) return undefined;
	parked.delete(id);
	return kept.load === load && kept.until > Date.now() ? kept : undefined;
}

/** Listens for every change this process hears; the call it returns stops listening. */
export function hearChanges(listener: (change: ChangeReport) => void): () => void {
	const { hear } = hub();
	hear.add(listener);
	return () => hear.delete(listener);
}
