/** The address a page that shows loaded values opens to hear that something changed; it carries no data and no identity. */
export const CHANGES_PATH = '/_markless/changes';
/** A page's loaded values, asked for as an ordinary request of the page itself: this prefix, then the page's own path and query. */
export const LOADS_PATH_PREFIX = '/_markless/loads';
/** The query parameter a loads request names the answers it already holds in, as their digests joined by `.`. */
export const LOADS_HELD_PARAM = 'markless-held';
/** The query parameter a loads request names the signal it answers in, so identical requests after one signal share a cache entry. */
export const LOADS_SIGNAL_PARAM = 'markless-at';
/** The head tag carrying the signal a page's answers were produced at and the digests of the answers it was served. */
export const CHANGES_META_NAME = 'markless-changes';

/** One signal: an opaque mark that changes when anything is written, and how long to spread the page's fetch over. */
export type ChangesSignal = { readonly at: string; readonly spread: number };

/** One loaded value in a loads answer: its digest always, its value only when the page did not hold that digest. */
export type LoadsAnswer = { readonly id: string; readonly digest: string; readonly value?: unknown; readonly failed?: true };

/** What the inline opener hands the runtime: answers that arrived before it woke, and where to send later ones. */
export type ChangesHandoff = {
	readonly queue: LoadsAnswer[][];
	deliver?: (answers: LoadsAnswer[]) => void;
};

/** The container property the handoff sits on. */
export const CHANGES_HANDOFF_PROPERTY = '__mChanges';
