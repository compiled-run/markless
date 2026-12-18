/** The address a page that shows loaded values opens to hear that something changed; it carries no data. */
export const CHANGES_PATH = '/_markless/changes';
/**
 * Prefixed to a page's own path, the address a page asks again for its loaded values, as an ordinary request of its own:
 * `<prefix>/<version>/<held><page path and query>`. The version it heard and the digests it holds are in the address, so
 * every viewer who cannot differ asks for the same address, and a shared cache can answer them all from one run.
 */
export const ANSWERS_PATH_PREFIX = '/_markless/answers';
/** Stands in the answers address for a version or a set of digests the page does not have. */
export const ANSWERS_NONE = '-';
/** The header a page's own save names its changes connection with, so it is not signalled about its own save. */
export const CHANGES_VIEWER_HEADER = 'x-markless-viewer';
/** The head tag carrying the change version the page was produced at and the digest of each loaded value it shows. */
export const CHANGES_META_NAME = 'markless-changes';

/**
 * What the changes meta tag and each answers response carry. The stamp a document ends with, for values that settled
 * after its head, also names the page address it belongs to.
 */
/** `t`: when the server began the render, so a page whose hub signalled nothing since need not ask again on connect. */
export type ChangesStamp = {
	readonly v?: string;
	readonly t?: number;
	readonly page?: string;
	readonly held: Readonly<Record<string, string>>;
};

/** The window property the opener puts its taker of a document's closing stamp on. */
export const CHANGES_LATE_PROPERTY = '__mChangesLate';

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
