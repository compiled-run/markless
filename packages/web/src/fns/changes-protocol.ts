/** The address a page that shows loaded values opens to hear that something changed; it carries no data. */
export const CHANGES_PATH = '/_markless/changes';
/**
 * Added to a page's own address, the query parameter a page asks again for its loaded values with: `<version>.<held>`.
 * The ask is a request for the page itself, so the browser sends it every cookie the page's own request carried, and
 * route rules and middleware see the page's path. The version it heard and the digests it holds are in the address, so
 * every viewer who cannot differ asks for the same address, and a shared cache can answer them all from one run.
 */
export const ANSWERS_PARAM = '_markless_answers';
/** Stands in the answers parameter for a version or a set of digests the page does not have. */
export const ANSWERS_NONE = '-';
/** The header a page's own save names its changes connection with, so it is not signalled about its own save. */
export const CHANGES_VIEWER_HEADER = 'x-markless-viewer';
/** The head tag carrying the change version the page was produced at and the digest of each loaded value it shows. */
export const CHANGES_META_NAME = 'markless-changes';

/**
 * What the changes meta tag and each answers response carry: the version the values were produced at, a digest per
 * value, and, when the server knows everything the page read, an opaque token per piece of data it read (`t`) under the
 * key `k`. The stamp a document ends with, for values that settled after its head, also names the page address.
 */
export type ChangesStamp = {
	readonly v?: string;
	readonly page?: string;
	readonly held: Readonly<Record<string, string>>;
	readonly k?: string;
	readonly t?: readonly string[];
};

/**
 * One signal. `v` is a version: whole seconds in base 36, no earlier than the newest write it covers, so versions from
 * any instance compare, and a page produced at a version no older than `v` already shows it. `w` is how many
 * milliseconds the open pages' asks are spread over. When every write since version `p` said what it touched, `t` holds
 * the tokens it touched under key `k`, each hashed with the signal's salt `s`; a page that holds none of them and is at
 * `p` or later need not ask.
 */
export type ChangesSignal = {
	readonly v: string;
	readonly w?: number;
	readonly p?: string;
	readonly k?: string;
	readonly s?: string;
	readonly t?: readonly string[];
};

/** A version as a number of seconds; a missing or unreadable one is older than every other. */
export function versionSeconds(version: string | undefined): number {
	const seconds = version ? parseInt(version, 36) : Number.NaN;
	return Number.isFinite(seconds) ? seconds : Number.NEGATIVE_INFINITY;
}

/** Whether a page whose values were produced at `held` must ask again on hearing version `heard`. */
export function asksAgain(held: string | undefined, heard: string | undefined): boolean {
	return versionSeconds(heard) > versionSeconds(held);
}

/** The window property the opener puts its taker of a document's closing stamp on. */
export const CHANGES_LATE_PROPERTY = '__mChangesLate';

/** What the page's inline opener shares with the runtime once it wakes: its viewer, and the answers that arrived. */
export type ChangesHandoff = {
	readonly viewer: string;
	readonly queue: Array<{ readonly data: string; readonly mark?: unknown }>;
	/**
	 * Set by the runtime once it applies answers itself; the opener then hands each answer straight to it, with the mark
	 * `asking` returned when the ask went out.
	 */
	deliver?: (data: string, mark?: unknown) => void;
	/** Set by the runtime: called as an ask goes out, so an answer never replaces a load the page started after it. */
	asking?: () => unknown;
	/** Set by the opener: the runtime kept its own newer load of this value, so the page no longer holds the answer's digest. */
	forget?: (graphNodeId: string) => void;
	/** A request for the page no longer answers with these values, so the page stopped following them. */
	ended?: true;
};

/** The container property the handoff sits on. */
export const CHANGES_HANDOFF_PROPERTY = '__mChanges';
