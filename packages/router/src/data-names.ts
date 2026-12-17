import { PROTOCOL_PROPS_NODE_ID } from '../../serializer/src/protocol-constants.ts';

/**
 * Names for the data a request read or a write touched, as any data tool reports them while the request runs. The
 * framework never reads a name: it only asks whether a write's names and a page's names share one. A tool that keys
 * a name by a row says so in the names it reports on both sides (see `DataReport`).
 */
export const DATA_CHANNEL = Symbol.for('markless.data');

/**
 * What a data tool reports for one call, through `globalThis[Symbol.for('markless.data')]`: the names the call read and
 * the names it wrote, or 'unknown' when it cannot say. A page is asked again after a write only when a name it read is a
 * name the write wrote, so a tool keying by row reports, for a read of rows where `col = v`, both `t|col=v` and `t|~col`,
 * and for a write, `t`, every `t|col=v` it narrows to, and `t|~other` for each other column it keys reads by.
 */
export type DataReport = {
	readonly reads?: Iterable<string> | 'unknown';
	readonly writes?: Iterable<string> | 'unknown';
};

/**
 * What the build proved of each page, api route and task file: listed when every data source its server code reaches
 * reports what it reads and writes, with the names of the in-process state it can reach; absent when anything it reaches
 * could not say.
 */
export type DataFacts = {
	readonly pages: Readonly<Record<string, readonly string[]>>;
	readonly writes: Readonly<Record<string, readonly string[]>>;
};

/** What one request or task recorded: the names its calls reported, and whether any call could not say. */
export type DataRecording = {
	readonly reads: Set<string>;
	readonly writes: Set<string>;
	readsUnknown: boolean;
	writesUnknown: boolean;
};

type ContextStorage = {
	run<Result>(store: DataRecording, work: () => Result): Result;
	getStore(): DataRecording | undefined;
};

type DataState = {
	storage?: ContextStorage | null;
	readonly byRequest: WeakMap<object, DataRecording | null>;
	key?: Promise<{ readonly key: CryptoKey; readonly id: string }>;
	secret?: string;
	readonly tokens: Map<string, string>;
};

// Api files and the page server entry are separate bundles in one process, so the state lives on globalThis.
const DATA_STATE = Symbol.for('@markless/router/data-names');
const TOKENS_KEPT = 10_000;

function state(): DataState {
	const scope = globalThis as {
		[DATA_STATE]?: DataState;
		[DATA_CHANNEL]?: (report: DataReport) => void;
	};
	scope[DATA_CHANNEL] ??= report;
	return (scope[DATA_STATE] ??= { byRequest: new WeakMap(), tokens: new Map() });
}

function storage(): ContextStorage | undefined {
	const data = state();
	if (data.storage === undefined) {
		const host = (globalThis as { process?: { getBuiltinModule?: (name: string) => unknown } })
			.process;
		const hooks = host?.getBuiltinModule?.('node:async_hooks') as
			| { AsyncLocalStorage?: new () => ContextStorage }
			| undefined;
		data.storage = hooks?.AsyncLocalStorage ? new hooks.AsyncLocalStorage() : null;
	}
	return data.storage ?? undefined;
}

function report(names: DataReport): void {
	const into = state().storage?.getStore();
	if (!into) return;
	if (names.reads === 'unknown') into.readsUnknown = true;
	else if (names.reads) for (const name of names.reads) into.reads.add(String(name));
	if (names.writes === 'unknown') into.writesUnknown = true;
	else if (names.writes) for (const name of names.writes) into.writes.add(String(name));
}

/** A fresh recording; on a host with no async context nothing can be recorded, so it starts as unknown. */
export function newRecording(): DataRecording {
	const known = storage() !== undefined;
	return { reads: new Set(), writes: new Set(), readsUnknown: !known, writesUnknown: !known };
}

/**
 * One recording per request, shared by its middleware and its page or api route. The first of them decides: a request
 * whose first handler ran unrecorded stays unrecorded, so no later handler can claim to know all it read.
 */
export function recordingFor(request: object, start: boolean): DataRecording | undefined {
	const { byRequest } = state();
	if (byRequest.has(request)) return byRequest.get(request) ?? undefined;
	const recording = start ? newRecording() : null;
	byRequest.set(request, recording);
	return recording ?? undefined;
}

/** Runs `work` so that what data tools report while it runs lands in `recording`. */
export function recordInto<Result>(recording: DataRecording, work: () => Result): Result {
	const context = storage();
	return context ? context.run(recording, work) : work();
}

/**
 * The deployment's secret, from `process.env.MARKLESS_DATA_SECRET`, so every instance mints the same token for a name.
 * Without one each process has its own key, and a page another instance answered asks at every signal from this one.
 * The build never holds it, so two builds of one tree stay byte-identical and a reader of the source cannot mint tokens.
 */
function deploymentSecret(): string | undefined {
	return (globalThis as { process?: { env?: { MARKLESS_DATA_SECRET?: string } } }).process?.env
		?.MARKLESS_DATA_SECRET;
}

/** Sets the secret tokens are signed with; undefined goes back to the deployment's own, or one per process. */
export function useDataSecret(secret: string | undefined): void {
	const data = state();
	data.secret = secret;
	data.key = undefined;
	data.tokens.clear();
}

const encoder = new TextEncoder();

function base64url(bytes: Uint8Array): string {
	let text = '';
	for (const byte of bytes) text += String.fromCharCode(byte);
	return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function signingKey(): Promise<{ readonly key: CryptoKey; readonly id: string }> {
	const data = state();
	return (data.key ??= (async () => {
		const secret = data.secret ?? deploymentSecret();
		const raw = secret ? encoder.encode(secret) : crypto.getRandomValues(new Uint8Array(32));
		const key = await crypto.subtle.importKey(
			'raw',
			raw,
			{ name: 'HMAC', hash: 'SHA-256' },
			false,
			['sign'],
		);
		const id = base64url(
			new Uint8Array(
				await crypto.subtle.sign('HMAC', key, encoder.encode('markless.data.key')),
			).subarray(0, 6),
		);
		return { key, id };
	})());
}

/**
 * The opaque token of each name, under this deployment's key, and the key's id. A token names nothing to whoever holds
 * it: only the server, which holds the key, can tell which name it stands for, or make the token of another name.
 */
export async function dataTokens(
	names: Iterable<string>,
): Promise<{ readonly k: string; readonly t: string[] }> {
	const { key, id } = await signingKey();
	const { tokens } = state();
	const minted: string[] = [];
	for (const name of names) {
		let token = tokens.get(name);
		if (token === undefined) {
			token = base64url(
				new Uint8Array(
					await crypto.subtle.sign('HMAC', key, encoder.encode(name)),
				).subarray(0, 9),
			);
			if (tokens.size >= TOKENS_KEPT) tokens.clear();
			tokens.set(name, token);
		}
		minted.push(token);
	}
	return { k: id, t: [...new Set(minted)].sort() };
}

/** Records each value's load into a recording of its own, so what one load reads is told apart from the rest of the page. */
export function recordEachValue(into: Map<string, DataRecording>) {
	return {
		run<Result>(value: { readonly key: string }, work: () => Promise<Result>) {
			const recording = newRecording();
			into.set(value.key, recording);
			return recordInto(recording, work);
		},
	};
}

/** A computed as the page's composed graph holds it: what it reads, with each component's props traced to their source. */
export type GraphComputed = {
	readonly graphNodeId: string;
	readonly async?: boolean;
	readonly dependencies?: ReadonlyArray<{ readonly graphNodeId: string; readonly path?: ReadonlyArray<string> }>;
};

/**
 * What a page read, split by what each shown value depends on: `whole` is what the whole page depends on (its middleware,
 * its own body, the state the build saw it reach), `named` each value's. A value's names are its load's own and those of
 * every loaded value it reads through the page's graph, across components. A value that reads anything else but the
 * page's own props (state or storage the browser can change, or a prop the graph cannot trace) is left out of `named`,
 * as is one whose load could not say what it read: the page asks for it at every signal. With no names at all, neither
 * could the page say. `same` holds the named values that read nothing of the visitor through the page's props, so every
 * viewer of the address is answered the same.
 */
export function pageNames(
	facts: Iterable<string>,
	page: DataRecording,
	loads: ReadonlyMap<string, DataRecording>,
	graph: readonly GraphComputed[],
	shown: Iterable<string>,
	readsVisitor: (path: ReadonlyArray<string> | undefined) => boolean,
):
	| { readonly whole: string[]; readonly named: Map<string, Set<string>>; readonly same: Set<string> }
	| undefined {
	if (page.readsUnknown) return undefined;
	const computed = new Map(graph.map((node) => [node.graphNodeId, node]));
	type Read = { readonly names: Set<string>; readonly visitor: boolean };
	const closed = new Map<string, Read>();
	const reads = (id: string, seen: Set<string>): Read | null => {
		const done = closed.get(id);
		if (done) return done;
		const node = computed.get(id);
		if (!node || seen.has(id)) return null;
		seen.add(id);
		const load = loads.get(id);
		if (node.async && (!load || load.readsUnknown)) return null;
		const names = new Set(node.async ? load!.reads : []);
		let visitor = false;
		for (const dependency of node.dependencies ?? []) {
			if (dependency.graphNodeId === PROTOCOL_PROPS_NODE_ID) {
				visitor ||= readsVisitor(dependency.path);
				continue;
			}
			const more = reads(dependency.graphNodeId, seen);
			if (!more) return null;
			for (const name of more.names) names.add(name);
			visitor ||= more.visitor;
		}
		const read = { names, visitor };
		closed.set(id, read);
		return read;
	};
	const named = new Map<string, Set<string>>();
	const same = new Set<string>();
	for (const id of shown) {
		const read = reads(id, new Set());
		if (!read) continue;
		named.set(id, read.names);
		if (!read.visitor) same.add(id);
	}
	return { whole: [...new Set([...facts, ...page.reads])], named, same };
}

/**
 * The tokens of what a page read (see `pageNames`): `t` lists every token, `g` the positions the whole page depends on,
 * `n` each value's and `c` the share of narrowed signals after which the page checks every value anyway. A value missing
 * from `n` is asked for at every signal; with no stamp at all, the page is. An answer for some values only carries no
 * `g`: the page asked because nothing the whole page read was touched, so it keeps its own.
 */
export async function pageTokens(
	read: { readonly whole?: readonly string[]; readonly named: ReadonlyMap<string, ReadonlySet<string>> } | undefined,
): Promise<
	| { readonly k: string; readonly t: string[]; readonly g?: number[]; readonly n: Record<string, number[]>; readonly c: number }
	| undefined
> {
	if (!read) return undefined;
	const { whole, named } = read;
	const { k, t } = await dataTokens([...(whole ?? []), ...[...named.values()].flatMap((names) => [...names])]);
	const index = new Map(t.map((token, at) => [token, at]));
	const at = async (names: Iterable<string>) =>
		[...new Set((await dataTokens(names)).t.map((token) => index.get(token)!))].sort((a, b) => a - b);
	const n: Record<string, number[]> = {};
	for (const [key, names] of named) n[key] = await at(names);
	return { k, t, ...(whole && { g: await at(whole) }), n, c: checksEverySleep() ? 1 : CHECK_SHARE };
}

// In production one narrowed signal in 64 is checked: about 1.6% of the asks narrowing saves.
const CHECK_SHARE = 1 / 64;

/** Outside production a page checks after every signal it narrows, and a missed change fails the page loudly. */
export function checksEverySleep(): boolean {
	return (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process?.env?.NODE_ENV !== 'production';
}

/**
 * A token as one signal carries it: hashed with that signal's own salt, so a token a page does not hold cannot be told
 * apart from random, nor recognised again in a later signal. The page hashes the tokens it holds the same way.
 */
export async function blindToken(salt: string, token: string): Promise<string> {
	return base64url(
		new Uint8Array(
			await crypto.subtle.digest('SHA-256', encoder.encode(`${salt}.${token}`)),
		).subarray(0, 9),
	);
}
