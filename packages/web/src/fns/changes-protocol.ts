/** The address a page that shows loaded values opens to hear their new answers. */
export const CHANGES_PATH = '/_markless/changes';
/** The header a page's own save names its changes connection with, so it is sent no copy of what its save reload fetches. */
export const CHANGES_VIEWER_HEADER = 'x-markless-viewer';
/** The head tag carrying the change count a page's answers were produced at. */
export const CHANGES_META_NAME = 'markless-changes';

/** What the page's inline opener hands the runtime once it wakes: the open connection, its viewer, and what arrived before. */
export type ChangesHandoff = {
	source?: EventSource;
	readonly viewer: string;
	at: string;
	readonly queue: string[];
	taken?: true;
};

/** The container property the handoff sits on. */
export const CHANGES_HANDOFF_PROPERTY = '__mChanges';
