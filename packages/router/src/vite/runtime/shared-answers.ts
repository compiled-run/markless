import type { LoadedAnswer } from '../../../../web/src/render-loaded-answers.ts';
import { ANSWERS_NONE, ANSWERS_PATH_PREFIX, answerDigest, changesVersion } from '../../changes.ts';

/** A page's ask for its loaded values: the page it names, the version it heard and the digest of each value it holds. */
export type AnswersAsk = {
	readonly page: URL;
	readonly version: string;
	readonly held: Readonly<Record<string, string>>;
};

/** The ask an answers address makes: `<prefix>/<version>/<held><page path and query>`, or undefined for any other address. */
export function answersAsk(requestUrl: URL): AnswersAsk | undefined {
	const { pathname } = requestUrl;
	if (!pathname.startsWith(`${ANSWERS_PATH_PREFIX}/`)) return undefined;
	const versionEnd = pathname.indexOf('/', ANSWERS_PATH_PREFIX.length + 1);
	const heldEnd = versionEnd < 0 ? -1 : pathname.indexOf('/', versionEnd + 1);
	if (heldEnd < 0) return undefined;
	const page = new URL(requestUrl.href);
	page.pathname = pathname.slice(heldEnd);
	const version = pathname.slice(ANSWERS_PATH_PREFIX.length + 1, versionEnd);
	return { page, version: version === ANSWERS_NONE ? '' : version, held: heldDigests(pathname.slice(versionEnd + 1, heldEnd)) };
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

/** The answers whose digest differs from what the asking page holds, with their new digests; undefined when none differ. */
export function differingAnswers(answers: readonly DigestedAnswer[], held: Readonly<Record<string, string>>): string | undefined {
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
	if (values.length === 0 && load.length === 0) return undefined;
	return JSON.stringify({ held: digests, ...(values.length > 0 && { values }), ...(load.length > 0 && { load }) });
}

/**
 * What one run for an address at a version settled: answers every viewer who cannot differ may be given, with the
 * headers the page itself set; or `own`, when the run showed this address answers each viewer as itself.
 */
export type SharedRun =
	| { readonly kind: 'shared'; readonly answers: readonly DigestedAnswer[]; readonly pageHeaders: Headers; readonly keepMs: number }
	| { readonly kind: 'own' };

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
 * does not say `public`, says `private` or `no-store`, sets a cookie, or varies on anything but its encoding.
 */
export function sharedKeepMs(pageHeaders: Headers): number | undefined {
	if (pageHeaders.has('set-cookie')) return undefined;
	const vary = (pageHeaders.get('vary') ?? '').split(',').map((name) => name.trim().toLowerCase());
	if (vary.some((name) => name !== '' && name !== 'accept-encoding')) return undefined;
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
