/** The request header a page sends with a GET of its own address to receive only the named loaded values, never HTML. */
export const PAGE_VALUES_HEADER = 'x-markless-values';

/**
 * The answer to that request: the path and query of the page rendered, and each named value that settled, as the page's
 * payload carries it. A render that redirects names its location in `IN_PLACE_LOCATION_HEADER` instead, with no values.
 */
export type PageValues = {
	readonly address: string;
	readonly values: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly snapshot: { readonly status: 'fulfilled' | 'rejected'; readonly value?: unknown; readonly error?: unknown };
	}>;
};
