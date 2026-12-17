/** The address a page that shows loaded values opens to hear that something changed; it carries no data. */
export const CHANGES_PATH = '/_markless/changes';
/** Prefixed to a page's own path, the address a page asks again for its loaded values, as an ordinary request of its own. */
export const ANSWERS_PATH_PREFIX = '/_markless/answers';
/** The header a page's ask carries: a digest of each loaded value it shows, so only values whose answer differs come back. */
export const HELD_HEADER = 'x-markless-held';
/** The header a page's own save names its changes connection with, so it is not signalled about its own save. */
export const CHANGES_VIEWER_HEADER = 'x-markless-viewer';
/** The head tag carrying the change version the page was produced at and the digest of each loaded value it shows. */
export const CHANGES_META_NAME = 'markless-changes';

/** What the changes meta tag and each answers response carry. */
export type ChangesStamp = { readonly v?: string; readonly held: Readonly<Record<string, string>> };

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
