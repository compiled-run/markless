/** Where a page asks for its own loaded values, so no cache holds them under the page's address: this path, the names, the page's path. */
export const PAGE_VALUES_PATH_PREFIX = '/_markless/values';
/** Sent with that request. No link, form, address bar or other site can send it, so without it the visitor gets the page. */
export const PAGE_VALUES_HEADER = 'x-markless-values';

/** On a page's route record: the build whose wiring reads the values the page asks for. */
export const PAGE_BUILD_ATTRIBUTE = 'data-markless-build';

/**
 * The answer to that request: the path and query of the page rendered, and each named value that settled, as the page's
 * payload carries it. A render that redirects names its location in `IN_PLACE_LOCATION_HEADER` instead, with no values.
 */
export type PageValues = {
	readonly address: string;
	/** The route's build, as `PAGE_BUILD_ATTRIBUTE` names it on a page of the same build. */
	readonly build?: string;
	readonly values: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly snapshot: { readonly status: 'fulfilled' | 'rejected'; readonly value?: unknown; readonly error?: unknown };
	}>;
};

/** The path that asks the page at `pathname`, in the site's folder `folder`, for the named values. `~` stands for `%`, which some proxies decode in a path. */
export function pageValuesPath(graphNodeIds: Iterable<string>, pathname: string, folder = ''): string {
	const names = [...graphNodeIds].map((id) => encodeURIComponent(id).replace(/~/g, '%7E').replace(/%/g, '~'));
	return `${folder}${PAGE_VALUES_PATH_PREFIX}/${names.join(',')}${pathname}`;
}
