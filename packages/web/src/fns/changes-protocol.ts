/** The address a page that shows loaded values opens to hear that something changed; it carries no data. */
export const CHANGES_PATH = '/_markless/changes';
/** Prefixed to a page's own path, the address a page asks again for its loaded values, as an ordinary request of its own. */
export const ANSWERS_PATH_PREFIX = '/_markless/answers';
/** The header a page's ask carries: a digest of each loaded value it shows, so only values whose answer differs come back. */
export const HELD_HEADER = 'x-markless-held';
/** Set on an ask for only the values its held header names: the rest of the page read nothing the write touched. */
export const ONLY_HEADER = 'x-markless-only';
/**
 * Set on an ask for every value that checks the page's narrowing: the version the page is at, then the signals some value
 * slept through. A value whose answer differs anyway was changed by a write that did not name what it read.
 */
export const CHECK_HEADER = 'x-markless-check';
/** The header a page's own save names its changes connection with, so it is not signalled about its own save. */
export const CHANGES_VIEWER_HEADER = 'x-markless-viewer';
/** The head tag carrying the change version the page was produced at and the digest of each loaded value it shows. */
export const CHANGES_META_NAME = 'markless-changes';

/**
 * What the changes meta tag and each answers response carry: the version, a digest per value, and, when the server knows
 * what the page read, an opaque token per piece of data it read (`t`) under the key `k`, with the positions in `t` the
 * whole page depends on (`g`) and those each value depends on (`n`, by value). A value `n` leaves out is asked for at
 * every signal.
 */
export type ChangesStamp = {
	readonly v?: string;
	readonly held: Readonly<Record<string, string>>;
	readonly k?: string;
	readonly t?: readonly string[];
	readonly g?: readonly number[];
	readonly n?: Readonly<Record<string, readonly number[]>>;
	/** The share of signals a value sleeps through after which the page checks every value anyway (see CHECK_HEADER). */
	readonly c?: number;
};

/**
 * One signal: the new version, and, when every write since `p` said what it touched, the tokens it touched under key `k`,
 * each hashed with the signal's salt `s`. A page that holds none of them and is at `p` need not ask.
 */
export type ChangesSignal = {
	readonly v: string;
	readonly p?: string;
	readonly k?: string;
	readonly s?: string;
	readonly t?: readonly string[];
};

/** What the page's inline opener shares with the runtime once it wakes: its viewer, and the answers that arrived. */
export type ChangesHandoff = {
	readonly viewer: string;
	readonly queue: string[];
	/** Set by the runtime once it applies answers itself; the opener then hands each answer straight to it. */
	deliver?: (data: string) => void;
	/** A request for the page no longer answers with these values, so the page stopped following them. */
	ended?: true;
};

/** The container property the handoff sits on. */
export const CHANGES_HANDOFF_PROPERTY = '__mChanges';
