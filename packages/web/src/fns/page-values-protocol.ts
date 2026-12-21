/** The request header a page sends with a GET of its own address to receive only the named loaded values, never HTML. */
export const PAGE_VALUES_HEADER = 'x-markless-values';

/** The answer to that request: each named value that settled, as the page's payload carries it. */
export type PageValues = {
	readonly values: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly snapshot: { readonly status: 'fulfilled' | 'rejected'; readonly value?: unknown; readonly error?: unknown };
	}>;
};
