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
	/** The pages whose server code can reach the host's request context, and so read any part of the request. */
	readonly requestContext?: readonly string[];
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
