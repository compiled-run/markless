import type { LoadedAnswer } from '../../../../web/src/render-loaded-answers.ts';
import { ANSWERS_NONE, ANSWERS_PARAM, answerDigest, changesVersion, type TouchedTokens } from '../../changes.ts';

/** A page's ask for its loaded values: the page it names, the version it heard and the digest of each value it holds. */
export type AnswersAsk = {
	readonly page: URL;
	readonly version: string;
	readonly held: Readonly<Record<string, string>>;
};

/**
 * The ask a request for a page makes when its query ends in the answers parameter, `<version>.<held>`, or undefined for
 * any other request. The page keeps the rest of its query exactly as it was sent.
 */
export function answersAsk(requestUrl: URL): AnswersAsk | undefined {
	if (!requestUrl.searchParams.has(ANSWERS_PARAM)) return undefined;
	const value = requestUrl.searchParams.get(ANSWERS_PARAM) ?? '';
	const kept = requestUrl.search
		.slice(1)
		.split('&')
		.filter((part) => part !== ANSWERS_PARAM && !part.startsWith(`${ANSWERS_PARAM}=`));
	const page = new URL(requestUrl.href);
	page.search = kept.length > 0 ? `?${kept.join('&')}` : '';
	const dot = value.indexOf('.');
	const version = dot < 0 ? value : value.slice(0, dot);
	return {
		page,
		version: version === ANSWERS_NONE ? '' : version,
		held: dot < 0 ? {} : heldDigests(value.slice(dot + 1)),
	};
}

function heldDigests(segment: string): Record<string, string> {
	const held: Record<string, string> = {};
	if (segment === ANSWERS_NONE) return held;
	try {
		const pairs = JSON.parse(atob(segment.replace(/-/g, '+').replace(/_/g, '/'))) as unknown;
		if (Array.isArray(pairs))
			for (const pair of pairs)
				if (Array.isArray(pair) && typeof pair[0] === 'string' && typeof pair[1] === 'string') held[pair[0]] = pair[1];
	} catch {}
	return held;
}

/** A loaded value's answer with its digest, computed once however many viewers it is compared for. */
export type DigestedAnswer = LoadedAnswer & { readonly digest: string };

export function digestAnswers(answers: readonly LoadedAnswer[]): DigestedAnswer[] {
	return answers.map((answer) => ({ ...answer, digest: answerDigest(answer.snapshot) }));
}

/**
 * The answers whose digest differs from what the asking page holds, with their new digests; undefined when none differ.
 * A page told the tokens of what it read is always answered with them, as what it read may change while what it shows
 * does not.
 */
export function differingAnswers(
	answers: readonly DigestedAnswer[],
	held: Readonly<Record<string, string>>,
	tokens?: TouchedTokens,
): string | undefined {
	const digests: Record<string, string> = {};
	const values: Array<{ readonly graphNodeId: string; readonly value: unknown }> = [];
	const load: string[] = [];
	for (const answer of answers) {
		if (held[answer.graphNodeId] === answer.digest) continue;
		digests[answer.graphNodeId] = answer.digest;
		// A value whose answer failed is loaded again by the page itself, which reaches @catch as an ordinary error.
		if (answer.snapshot.status === 'fulfilled')
			values.push({ graphNodeId: answer.graphNodeId, value: (answer.snapshot as { readonly value?: unknown }).value });
		else load.push(answer.graphNodeId);
	}
	if (values.length === 0 && load.length === 0 && !tokens) return undefined;
	return JSON.stringify({ held: digests, ...(values.length > 0 && { values }), ...(load.length > 0 && { load }), ...tokens });
}

/**
 * What one run for an address at a version settled: answers every viewer who cannot differ may be given, with the
 * headers the page itself set; or `own`, when the run showed this address answers each viewer as itself.
 */
export type SharedRun =
	| {
			readonly kind: 'shared';
			readonly answers: readonly DigestedAnswer[];
			readonly pageHeaders: Headers;
			readonly keepMs: number;
			/** The request headers the page says its answer varies on, as the run's own request carried them. */
			readonly varied: ReadonlyArray<readonly [string, string | null]>;
			readonly tokens?: TouchedTokens;
	  }
	| { readonly kind: 'own' };

// A shared cache keys on these already, or never shares an answer a request carrying them was given.
const KEYED_HEADERS = new Set(['accept-encoding', 'cookie', 'authorization']);

/**
 * The request headers beyond the address an answer varies on by the page's own `vary`, with the values `request`
 * carries; undefined for `vary: *`, which no other request can match.
 */
export function variedHeaders(pageHeaders: Headers, request: Headers): Array<readonly [string, string | null]> | undefined {
	const names = (pageHeaders.get('vary') ?? '')
		.split(',')
		.map((name) => name.trim().toLowerCase())
		.filter((name) => name && !KEYED_HEADERS.has(name));
	if (names.includes('*')) return undefined;
	return [...new Set(names)].sort().map((name) => [name, request.get(name)] as const);
}

/** Whether `request` carries the same value as the shared run's request for every header the page varies on. */
export function matchesVaried(varied: ReadonlyArray<readonly [string, string | null]>, request: Headers): boolean {
	return varied.every(([name, value]) => request.get(name) === value);
}

type Entry = { readonly version: string; until: number; readonly run: Promise<SharedRun> };

// Enough distinct pages and queries for a large site's open pages at one version; past it the oldest is dropped.
const SHARED_RUNS_MAX = 1000;

/**
 * One run per address and version for every viewer whose ask carries no cookie and no authorization: asks that arrive
 * while it runs wait for it, and later ones take its answers for as long as the page says a shared cache may keep it.
 * An entry made before this process last signalled a change is never used.
 */
export function createSharedRuns() {
	const entries = new Map<string, Entry>();
	return {
		/** The run for `key`, started by `start` when none is running or kept; `mine` says whether this call started it. */
		take(key: string, start: () => Promise<SharedRun>): { readonly run: Promise<SharedRun>; readonly mine: boolean } {
			const version = changesVersion();
			const kept = entries.get(key);
			if (kept && kept.version === version && Date.now() < kept.until) return { run: kept.run, mine: false };
			if (kept) entries.delete(key);
			if (entries.size >= SHARED_RUNS_MAX) entries.delete(entries.keys().next().value!);
			const entry: Entry = {
				version,
				until: Number.POSITIVE_INFINITY,
				run: start().then(
					(run) => {
						if (run.kind === 'shared') entry.until = Date.now() + run.keepMs;
						if (run.kind === 'shared' && run.keepMs <= 0 && entries.get(key) === entry) entries.delete(key);
						return run;
					},
					(error: unknown) => {
						if (entries.get(key) === entry) entries.delete(key);
						throw error;
					},
				),
			};
			entries.set(key, entry);
			return { run: entry.run, mine: true };
		},
	};
}

/**
 * How long a shared cache may keep the page by its own `cache-control`, in milliseconds, or undefined when the page
 * does not say `public`, says `private` or `no-store`, or sets a cookie.
 */
export function sharedKeepMs(pageHeaders: Headers): number | undefined {
	if (pageHeaders.has('set-cookie')) return undefined;
	const control = (pageHeaders.get('cache-control') ?? '').toLowerCase();
	const directives = new Map(
		control
			.split(',')
			.map((part) => part.trim().split('='))
			.filter(([name]) => name)
			.map(([name, value]) => [name!.trim(), value?.trim()] as const),
	);
	if (!directives.has('public') || directives.has('private') || directives.has('no-store')) return undefined;
	const seconds = Number(directives.get('s-maxage') ?? directives.get('max-age') ?? 0);
	return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 0;
}
