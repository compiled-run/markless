/** Where a figure was read: a line quoted from a file of markless-migrate at one commit, under a dated heading. */
export type ShowcaseSource = {
	readonly file: string;
	readonly commit: string;
	readonly heading: string;
	readonly quote: string;
};

/** One recorded result: the number first (`786 of 1026`), then what it counts, with the day it was measured. */
export type ShowcaseFigure = {
	readonly figure: string;
	readonly label: string;
	readonly on: string;
	readonly source: ShowcaseSource;
};

/** One short plain sentence, with the day it was written. */
export type ShowcaseNote = {
	readonly text: string;
	readonly on: string;
	readonly source: ShowcaseSource;
};

export type ShowcaseApp = {
	readonly slug: string;
	readonly name: string;
	readonly builtWith: string;
	/** The old site's pages and how many the port has; `null` for a one-page app or when the log has no count. */
	readonly pages: {
		readonly moved: number;
		readonly total: number;
		readonly on: string;
		readonly source: ShowcaseSource;
	} | null;
	/** The latest check results the log records, newest first; the first is the one the card shows. */
	readonly checks: readonly ShowcaseFigure[];
	/** JavaScript run while one page loads, old site then Markless; `null` when the log has no like-for-like pair. */
	readonly javascript: {
		readonly before: string;
		readonly after: string;
		readonly page: string;
		readonly on: string;
		readonly source: ShowcaseSource;
	} | null;
	/** What is still open, in one plain sentence; `null` when the figures already say it. */
	readonly left: ShowcaseNote | null;
	readonly links: {
		/** The deployment people are sent to try; `null` until one is chosen. */
		readonly preview: string | null;
		readonly port: string;
		/** The migration log at the commit the figures were read from. */
		readonly log: string;
		readonly original: string | null;
		readonly originalRepo: string | null;
		readonly licence: string | null;
	};
	readonly shot: string;
};
